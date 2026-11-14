import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { apiErrorMessage } from "../../../utils/apiErrors";
import StatusBadge from "../../../components/ui/StatusBadge";
import { refundApi } from "../../../lib/api/refund.api";
import RefundPhotos from "../../orders/components/RefundPhotos";

const fmt = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "—");

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-stone-50 last:border-0">
      <span className="text-xs text-stone-500">{label}</span>
      <span className="text-xs text-stone-900 text-right">{children}</span>
    </div>
  );
}

const inputCls = "w-full border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400";

export default function AdminRefundDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const queryKey = ["admin-refund", id];

  const { data: r, isLoading, isError } = useQuery({ queryKey, queryFn: () => refundApi.getAdmin(id) });

  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");

  const onDone = (msg) => (updated) => {
    queryClient.setQueryData(queryKey, updated);
    queryClient.invalidateQueries({ queryKey: ["admin-refunds"] });
    setNote("");
    toast.success(msg);
  };
  const onFail = (err) => toast.error(apiErrorMessage(err, "Action impossible."));

  const decide = useMutation({
    mutationFn: (body) => refundApi.decide(id, body),
    onSuccess: (updated) => onDone(updated.status === "APPROVED" ? "Remboursement accordé" : "Demande refusée")(updated),
    onError: onFail,
  });
  const complete = useMutation({
    mutationFn: () => refundApi.complete(id, { reference: reference.trim(), note: note.trim() || null }),
    onSuccess: onDone("Remboursement enregistré, le client est prévenu"),
    onError: onFail,
  });

  if (isLoading) return <div className="py-20 text-center text-sm text-stone-400">Chargement…</div>;
  if (isError || !r) return <div className="py-20 text-center text-sm text-red-600">Demande introuvable.</div>;

  const total = Number(r.order_total);
  const amountValue = amount === "" ? total : Number(amount);
  const amountValid = amountValue > 0 && amountValue <= total;
  const isCash = r.payment_mode === "cash";

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-start gap-4">
        <button onClick={() => navigate(-1)} className="text-stone-400 hover:text-stone-900 mt-1" aria-label="Retour">
          <ArrowLeft size={18} strokeWidth={1.5} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-lg font-semibold text-stone-900">
              Réclamation — commande #{r.order_code ?? r.order_id.slice(-8).toUpperCase()}
            </h1>
            <StatusBadge type="refund" status={r.status} />
          </div>
          <p className="text-xs text-stone-400 mt-1">Ouverte le {fmt(r.created_at)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-stone-100 p-5">
          <h2 className="text-sm font-medium text-stone-900 mb-2">Commande</h2>
          <Row label="Commande">
            <Link to={ROUTES.ADMIN_ORDER_DETAIL(r.order_id)} className="font-mono hover:underline">
              #{r.order_code ?? r.order_id.slice(-8).toUpperCase()}
            </Link>
          </Row>
          <Row label="Boutique">{r.tenant_name ?? `#${r.tenant_id}`}</Row>
          <Row label="Client">{r.customer_name ?? "—"}{r.customer_email ? ` · ${r.customer_email}` : ""}</Row>
          <Row label="Total payé">{formatPrice(total, r.currency)}</Row>
          <Row label="Paiement">{isCash ? "Espèces au livreur" : "En ligne (MaishaPay)"}</Row>
          <Row label="Statut commande">{r.order_status ? <StatusBadge type="order" status={r.order_status} /> : "—"}</Row>
        </div>

        <div className="bg-white border border-stone-100 p-5">
          <h2 className="text-sm font-medium text-stone-900 mb-2">Demande</h2>
          <Row label="Origine">{r.source === "system" ? "Automatique (payée puis annulée)" : "Client"}</Row>
          <Row label="Motif">{r.reason_label}</Row>
          {r.amount_approved != null && <Row label="Montant accordé">{formatPrice(Number(r.amount_approved), r.currency)}</Row>}
          {r.decided_at && <Row label="Décision">{fmt(r.decided_at)}</Row>}
          {r.refund_reference && <Row label="Référence">{r.refund_reference}</Row>}
          {r.completed_at && <Row label="Remboursé le">{fmt(r.completed_at)}</Row>}
          {r.admin_note && <Row label="Note au client">{r.admin_note}</Row>}
        </div>
      </div>

      {r.message && (
        <div className="bg-white border border-stone-100 p-5">
          <h2 className="text-sm font-medium text-stone-900 mb-2">
            {r.source === "system" ? "Motif d'annulation" : "Message du client"}
          </h2>
          <p className="text-sm text-stone-700 whitespace-pre-line">{r.message}</p>
        </div>
      )}

      {r.source === "customer" && (
        <div className="bg-white border border-stone-100 p-5">
          <h2 className="text-sm font-medium text-stone-900 mb-3">Photos</h2>
          <RefundPhotos refundId={r.id} count={r.photo_count} />
        </div>
      )}

      <div className="bg-white border border-stone-100 p-5">
        <h2 className="text-sm font-medium text-stone-900 mb-2">Avis de la boutique</h2>
        <p className="text-sm text-stone-700 whitespace-pre-line">
          {r.seller_comment || <span className="text-stone-400">La boutique n'a pas encore répondu.</span>}
        </p>
      </div>

      {r.status === "PENDING" && (
        <div className="bg-white border border-stone-200 p-5 space-y-4">
          <h2 className="text-sm font-medium text-stone-900">Décision</h2>
          <div>
            <label htmlFor="refund-amount" className="block text-xs font-medium text-stone-700 mb-1">
              Montant à rembourser ({r.currency}) — total par défaut
            </label>
            <input
              id="refund-amount"
              type="number"
              min="0.01"
              step="0.01"
              max={total}
              value={amount}
              placeholder={String(total)}
              onChange={(e) => setAmount(e.target.value)}
              className={`${inputCls} max-w-[180px]`}
            />
            {!amountValid && <p className="text-[11px] text-red-600 mt-1">Entre 0 et {total} {r.currency}.</p>}
          </div>
          <div>
            <label htmlFor="refund-note" className="block text-xs font-medium text-stone-700 mb-1">
              Message au client (obligatoire en cas de refus)
            </label>
            <textarea id="refund-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} resize-none`} />
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={() => decide.mutate({ decision: "APPROVE", amount: amount === "" ? null : amountValue, note: note.trim() || null })}
              disabled={!amountValid || decide.isPending}
              className="text-xs text-white bg-stone-900 px-4 py-2 hover:bg-stone-800 disabled:opacity-40"
            >
              Accorder {formatPrice(amountValue || 0, r.currency)}
            </button>
            <button
              onClick={() => decide.mutate({ decision: "REJECT", note: note.trim() })}
              disabled={!note.trim() || decide.isPending}
              className="text-xs text-red-600 border border-red-200 px-4 py-2 hover:bg-red-50 disabled:opacity-40"
            >
              Refuser
            </button>
          </div>
          <p className="text-[11px] text-stone-400">
            Accorder retire à la boutique une part proportionnelle au montant remboursé.
            Refuser débloque ses fonds normalement.
          </p>
        </div>
      )}

      {r.status === "APPROVED" && (
        <div className="bg-white border border-blue-200 p-5 space-y-4">
          <h2 className="text-sm font-medium text-stone-900">Rembourser le client</h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            {isCash
              ? `Payée en espèces : la boutique rembourse ${formatPrice(Number(r.amount_approved), r.currency)} au client. Notez ici comment c'est fait (ex. « remboursé en espèces par la boutique le 20/11 »).`
              : `Envoyez ${formatPrice(Number(r.amount_approved), r.currency)} au client depuis votre espace MaishaPay (ou par Mobile Money), puis notez la référence de l'opération.`}
          </p>
          <div>
            <label htmlFor="refund-ref" className="block text-xs font-medium text-stone-700 mb-1">Référence du remboursement</label>
            <input id="refund-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={255} className={inputCls} />
          </div>
          <div>
            <label htmlFor="refund-note2" className="block text-xs font-medium text-stone-700 mb-1">Message au client (facultatif)</label>
            <textarea id="refund-note2" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} resize-none`} />
          </div>
          <button
            onClick={() => complete.mutate()}
            disabled={!reference.trim() || complete.isPending}
            className="text-xs text-white bg-stone-900 px-4 py-2 hover:bg-stone-800 disabled:opacity-40"
          >
            Marquer remboursé
          </button>
        </div>
      )}
    </div>
  );
}
