import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { apiErrorMessage } from "../../../utils/apiErrors";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { refundApi } from "../../../lib/api/refund.api";
import RefundPhotos from "../../orders/components/RefundPhotos";

const FILTERS = [
  { value: "ALL",       label: "Toutes" },
  { value: "PENDING",   label: "En attente" },
  { value: "APPROVED",  label: "Accordées" },
  { value: "COMPLETED", label: "Remboursées" },
  { value: "REJECTED",  label: "Refusées" },
];

const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "");

function RefundCard({ r }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState(r.seller_comment ?? "");

  const { mutate: save, isPending } = useMutation({
    mutationFn: () => refundApi.comment(r.id, comment.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenant-refunds"] });
      toast.success("Votre réponse a été transmise à Zariha");
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Envoi impossible.")),
  });

  const amount = Number(r.amount_approved ?? r.order_total);

  return (
    <div className="bg-white border border-stone-100">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-stone-50"
      >
        <div>
          <p className="text-sm font-medium text-stone-900">
            Commande #{r.order_code ?? r.order_id.slice(-8).toUpperCase()}
          </p>
          <p className="text-xs text-stone-500 mt-0.5">{r.reason_label} · {fmt(r.created_at)}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-stone-900">{formatPrice(amount, r.currency)}</span>
          <StatusBadge type="refund" status={r.status} />
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4 border-t border-stone-50 pt-4">
          {r.message && (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-stone-400 mb-1">
                {r.source === "system" ? "Motif d'annulation" : "Message du client"}
              </p>
              <p className="text-sm text-stone-700 whitespace-pre-line">{r.message}</p>
            </div>
          )}
          {r.source === "customer" && <RefundPhotos refundId={r.id} count={r.photo_count} />}

          {r.status === "PENDING" && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 px-3 py-2">
              Les fonds de cette commande restent bloqués jusqu'à la décision de Zariha.
            </p>
          )}
          {(r.status === "APPROVED" || r.status === "COMPLETED") && (
            <p className="text-xs text-stone-700 bg-stone-50 border border-stone-100 px-3 py-2">
              {r.payment_mode === "cash"
                ? `Payée en espèces : remboursez ${formatPrice(amount, r.currency)} au client, Zariha le note ensuite.`
                : `Remboursement de ${formatPrice(amount, r.currency)} : votre part sur cette commande est réduite d'autant, en proportion.`}
            </p>
          )}
          {r.admin_note && <p className="text-xs text-stone-600">Décision de Zariha : {r.admin_note}</p>}

          {r.status === "PENDING" ? (
            <div>
              <label htmlFor={`comment-${r.id}`} className="block text-xs font-medium text-stone-700 mb-1">
                Votre version (transmise à Zariha, pas au client)
              </label>
              <textarea
                id={`comment-${r.id}`}
                rows={3}
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400 resize-none"
              />
              <button
                onClick={() => save()}
                disabled={!comment.trim() || isPending}
                className="mt-2 text-xs text-white bg-stone-900 px-4 py-2 hover:bg-stone-800 disabled:opacity-40"
              >
                {isPending ? "Envoi…" : "Envoyer"}
              </button>
            </div>
          ) : r.seller_comment ? (
            <p className="text-xs text-stone-500">Votre réponse : {r.seller_comment}</p>
          ) : null}

          <Link to={ROUTES.DASHBOARD_ORDER_DETAIL(r.order_id)} className="inline-block text-xs text-stone-500 underline underline-offset-2 hover:text-stone-900">
            Voir la commande
          </Link>
        </div>
      )}
    </div>
  );
}

export default function DashboardRefundsPage() {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const params = { status: statusFilter !== "ALL" ? statusFilter : undefined, limit: 50 };

  const { data, isLoading, isError } = useQuery({
    queryKey: ["tenant-refunds", params],
    queryFn: () => refundApi.listForTenant(params),
  });
  const refunds = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Remboursements</h1>
        <p className="text-xs text-stone-500 mt-0.5 max-w-2xl leading-relaxed">
          Vos clients peuvent signaler un problème pendant 7 jours après la livraison. Zariha décide
          après avoir lu votre version ; vos fonds sur la commande restent bloqués en attendant.
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setStatusFilter(f.value)}
            className={cn(
              "text-xs px-3.5 py-1.5 border transition-colors",
              statusFilter === f.value
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-stone-400">Chargement…</p>
      ) : isError ? (
        <p className="text-sm text-red-600">Impossible de charger les réclamations.</p>
      ) : refunds.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center bg-white border border-stone-100">
          <RefreshCw size={36} strokeWidth={1} className="text-stone-200 mb-4" />
          <p className="text-sm font-medium text-stone-900 mb-1">Aucune réclamation</p>
          <p className="text-xs text-stone-400">Tant mieux !</p>
        </div>
      ) : (
        <div className="space-y-3">
          {refunds.map((r) => <RefundCard key={r.id} r={r} />)}
        </div>
      )}
    </div>
  );
}
