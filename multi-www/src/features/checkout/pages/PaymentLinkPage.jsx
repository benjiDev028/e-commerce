import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { paymentApi } from "../../../lib/api/payment.api";

function translateError(err) {
  const status = err?.response?.status;
  const detail = err?.response?.data?.detail;
  if (status === 404) return "Ce lien de paiement est invalide ou introuvable.";
  if (status === 410) return "Ce lien de paiement a expiré.";
  if (status === 409) return detail || "Ce lien de paiement est déjà utilisé.";
  return "Une erreur est survenue. Veuillez réessayer plus tard.";
}

/**
 * Page du lien de paiement à la livraison — public, sans auth.
 * Arrive depuis l'email `{FRONTEND_URL}/paiement/{token}`.
 *
 * - Mobile Money : bouton « Payer » → v2 (push USSD) → écran « Confirmez sur
 *   votre téléphone » + polling du statut toutes les 5s.
 * - Carte : lien réutilisable `paymentPage` (v3) → redirection dans le
 *   navigateur ; le statut se confirme via callback GET + Transaction Lookup.
 */
export default function PaymentLinkPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [initiating, setInitiating] = useState(false);
  const [, bump] = useState(0); // force refresh pour relancer le polling
  const intervalRef = useRef(null);

  const refresh = useCallback(
    () => paymentApi.getPaiement(token).then(setData),
    [token],
  );

  useEffect(() => {
    refresh().catch((err) => setError(translateError(err)));
  }, [refresh]);

  // Polling : dès que le statut est PENDING (mobile v2 après initiate, ou carte
  // v3 en attente de confirmation), on interroge toutes les 5s jusqu'au terminal.
  useEffect(() => {
    if (data?.status !== "PENDING") return undefined;
    clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      paymentApi
        .getPaiementStatus(token)
        .then(setData)
        .catch(() => {}); // erreur transitoire — on continue de poller
    }, 5000);
    return () => clearInterval(intervalRef.current);
  }, [data?.status, token, bump]);

  useEffect(() => () => clearInterval(intervalRef.current), []);

  async function handlePay() {
    setInitiating(true);
    try {
      // Success: status PENDING (push USSD) ou PAID (déjà validé) — on rafraîchit
      // depuis le serveur plutôt que de se fier au retour local.
      await paymentApi.initiatePaiement(token);
      await refresh();
    } catch (err) {
      setError(translateError(err));
    } finally {
      setInitiating(false);
      bump((n) => n + 1);
    }
  }

  const isMobileMoney = data?.payment_method === "MOBILE_MONEY";
  const isPending  = data?.status === "PENDING";
  const isPaid     = data?.status === "PAID";

  return (
    <div style={styles.page}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      <div style={styles.card}>
        {!data && !error && (
          <>
            <div style={styles.spinner} />
            <h1 style={styles.title}>Chargement…</h1>
          </>
        )}

        {error && !data && (
          <>
            <div style={{ fontSize: 36, marginBottom: 16 }}>⚠️</div>
            <h1 style={styles.title}>Lien invalide</h1>
            <p style={{ ...styles.sub, marginTop: 8 }}>{error}</p>
          </>
        )}

        {data && (
          <>
            <p style={styles.sub}>Commande #{data.order_ref}</p>
            <div style={styles.amount}>
              {data.amount} {data.currency}
            </div>

            {/* Déjà payé */}
            {isPaid && (
              <>
                <div style={{ fontSize: 36, marginBottom: 8 }}>✅</div>
                <h1 style={styles.title}>Paiement déjà effectué</h1>
                <p style={{ ...styles.sub, marginTop: 8 }}>
                  Cette commande a bien été réglée. Merci !
                </p>
              </>
            )}

            {/* Attente de confirmation (mobile v2 / carte v3) */}
            {isPending && (
              <>
                <div style={styles.spinner} />
                <h1 style={styles.title}>
                  {isMobileMoney
                    ? "Demande envoyée sur votre téléphone"
                    : "Paiement en cours de confirmation"}
                </h1>
                {isMobileMoney ? (
                  <p style={styles.sub}>
                    Une notification a été envoyée sur votre téléphone. Saisissez
                    votre code PIN pour valider le paiement.
                  </p>
                ) : (
                  <p style={styles.sub}>
                    Nous vérifions le statut de la transaction…
                  </p>
                )}
                <p style={styles.hint}>{data.status} · vérification automatique</p>
              </>
            )}

            {/* Action requise */}
            {!isPending && !isPaid && data.status !== "FAILED" && (
              <PaymentAction
                data={data}
                isMobileMoney={isMobileMoney}
                initiating={initiating}
                onPay={handlePay}
              />
            )}

            {data.status === "FAILED" && (
              <>
                <div style={{ fontSize: 36, marginBottom: 8 }}>✖️</div>
                <h1 style={styles.title}>Paiement échoué</h1>
                <p style={{ ...styles.sub, marginTop: 8 }}>
                  Le paiement n'a pas abouti. Vous pouvez tenter un autre moyen
                  de paiement ou contacter le support depuis votre espace.
                </p>
                {isMobileMoney && (
                  <button type="button" onClick={handlePay} style={styles.btn}>
                    Retenter le paiement
                  </button>
                )}
              </>
            )}

            <p style={styles.hint}>Lien sécurisé</p>
          </>
        )}
      </div>
    </div>
  );
}

function PaymentAction({ data, isMobileMoney, initiating, onPay }) {
  // Carte : lien réutilisable généré à la commande (v3) — on redirige le client.
  if (!isMobileMoney) {
    if (data.payment_page_failed) {
      return (
        <div>
          <h1 style={styles.title}>Lien de paiement indisponible</h1>
          <p style={{ ...styles.sub, marginTop: 8 }}>
            La page de paiement n'a pas pu être générée. Merci de contacter le
            support de votre boutique.
          </p>
        </div>
      );
    }
    if (data.payment_page_url) {
      return (
        <div>
          <h1 style={styles.title}>Paiement par carte</h1>
          <p style={{ ...styles.sub, marginTop: 8 }}>
            Vous allez être redirigé vers la page sécurisée MaishaPay.
          </p>
          <a href={data.payment_page_url} style={{ textDecoration: "none" }}>
            <button type="button" style={styles.btn}>
              Procéder au paiement
            </button>
          </a>
        </div>
      );
    }
    return null;
  }

  // Mobile Money : le paiement se déclenche au clic (v2, idempotent).
  return (
    <div>
      <h1 style={styles.title}>Régler la commande</h1>
      <p style={{ ...styles.sub, marginTop: 8 }}>
        Un paiement Mobile Money sera déclenché sur votre numéro.
      </p>
      <button
        type="button"
        onClick={onPay}
        disabled={initiating}
        style={{ ...styles.btn, opacity: initiating ? 0.6 : 1 }}
      >
        {initiating ? "Envoi en cours…" : "Payer maintenant"}
      </button>
    </div>
  );
}

const styles = {
  page: {
    margin: 0,
    fontFamily: "Arial, Helvetica, sans-serif",
    background: "#f6f7f9",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "100vh",
  },
  card: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 10,
    padding: "40px 32px",
    maxWidth: 400,
    width: "94%",
    textAlign: "center",
  },
  spinner: {
    width: 40,
    height: 40,
    border: "3px solid #e5e7eb",
    borderTopColor: "#111827",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    margin: "0 auto 20px",
  },
  title: { fontSize: 18, color: "#111827", margin: "0 0 8px" },
  sub:   { fontSize: 13, color: "#6b7280", margin: "0 0 14px" },
  amount: { fontSize: 22, fontWeight: 700, color: "#111827", margin: "16px 0" },
  btn: {
    marginTop: 16,
    background: "#111827",
    color: "#fff",
    border: "none",
    padding: "12px 28px",
    fontSize: 13,
    cursor: "pointer",
    borderRadius: 4,
  },
  hint: { fontSize: 12, color: "#9ca3af", fontFamily: "monospace", marginTop: 16 },
};