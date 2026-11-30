#!/bin/sh
# Annule les « paiements en espèces » créés à tort par l'ancien règlement.
#
# Il n'y a pas d'espèces : le client paie toujours avec son lien (Mobile Money ou
# carte). L'ancien règlement passait PAYÉ (espèces) toute commande « à la
# livraison » livrée sans paiement en ligne, et prenait la commission à la boutique.
# Ce script, pour chacun de ces paiements :
#   - rend la commission à la boutique (dette restante d'abord, sinon disponible) ;
#   - supprime la transaction « cash » ;
#   - repasse le paiement NON PAYÉ (le lien redevient utilisable) ;
#   - repasse la commande NON PAYÉE côté order.
#
# Usage (sur le VPS) :
#   sh fix_cash_payments.sh multi_qa_        # QA, simulation (rien n'est écrit)
#   APPLY=1 sh fix_cash_payments.sh multi_qa_ # QA, pour de vrai
#   APPLY=1 sh fix_cash_payments.sh multi_    # prod
set -eu

PREFIX="${1:?préfixe des conteneurs requis : multi_ (prod) ou multi_qa_ (QA)}"
END="ROLLBACK"
[ "${APPLY:-0}" = "1" ] && END="COMMIT"
echo "== ${PREFIX} — fin de transaction : ${END}"

ORDER_IDS=$(docker exec -i "${PREFIX}postgres_payment" psql -U multi -d multi_payment -v ON_ERROR_STOP=1 -At <<SQL
BEGIN;
CREATE TEMP TABLE fix ON COMMIT DROP AS
  SELECT p.id AS pid, p.order_id, p.tenant_id, t.id AS txid, COALESCE(t.platform_fee_amount, 0) AS fee
  FROM payments p
  LEFT JOIN platform_transactions t ON t.payment_id = p.id AND t.collection = 'cash'
  WHERE p.metadata_->>'collected' = 'cash';

UPDATE tenant_balances b
SET commission_due   = b.commission_due - LEAST(b.commission_due, f.fee),
    available_amount = b.available_amount + (f.fee - LEAST(b.commission_due, f.fee)),
    updated_at       = now()
FROM (SELECT tenant_id, SUM(fee) AS fee FROM fix GROUP BY tenant_id) f
WHERE b.tenant_id = f.tenant_id;

DELETE FROM platform_transactions WHERE id IN (SELECT txid FROM fix WHERE txid IS NOT NULL);

UPDATE payments
SET status = 'UNPAID', paid_at = NULL, updated_at = now(),
    metadata_ = metadata_ - 'collected' - 'order_synced' - 'order_sync_attempts'
WHERE id IN (SELECT pid FROM fix);

INSERT INTO payment_events (id, payment_id, event_type, metadata_, created_at)
SELECT gen_random_uuid()::text, pid, 'payment.cash_reverted', jsonb_build_object('fee_returned', fee), now() FROM fix;

SELECT order_id FROM fix;
${END};
SQL
)
ORDER_IDS=$(echo "$ORDER_IDS" | grep -E '^[0-9a-f-]{36}$' || true)
echo "Paiements corrigés : $(echo "$ORDER_IDS" | grep -c . || true)"
[ -z "$ORDER_IDS" ] && exit 0

IN_LIST=$(echo "$ORDER_IDS" | sed "s/.*/'&'/" | paste -sd, -)
docker exec -i "${PREFIX}postgres_order" psql -U multi -d multi_order -v ON_ERROR_STOP=1 <<SQL
BEGIN;
UPDATE orders SET payment_status = 'UNPAID', updated_at = now()
WHERE id IN (${IN_LIST}) AND payment_status = 'PAID';
${END};
SQL
