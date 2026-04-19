import { useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Copy, Check, FileText, Wallet } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_REFUNDS = {
  "ref-001": {
    id: "ref-001",
    order_id: "ord-9a0e38c1",
    order_total: 345.00,
    order_status: "DELIVERED",
    order_date: "2026-04-15T08:50:00Z",
    tenant_id: 5,
    tenant_name: "Épicerie Sauvage",
    customer_id: "user-003",
    customer_email: "sophie.gagnon@outlook.com",
    customer_name: "Sophie Gagnon",
    amount: 345.00,
    currency: "CAD",
    reason: "Produit défectueux",
    note: "Le panier garni avait plusieurs produits avariés à la livraison. Photos disponibles sur demande.",
    status: "PENDING",
    date: "2026-04-17T11:00:00Z",
    type: "total",
    wallet_balance: 324.30,
    settlement_done: true,
    admin_note: null,
  },
  "ref-002": {
    id: "ref-002",
    order_id: "ord-5b1d72aa",
    order_total: 210.75,
    order_status: "DELIVERED",
    order_date: "2026-04-15T11:05:00Z",
    tenant_id: 4,
    tenant_name: "UrbanWear MTL",
    customer_id: "user-004",
    customer_email: "jean.leclerc@gmail.com",
    customer_name: "Jean Leclerc",
    amount: 60.00,
    currency: "CAD",
    reason: "Erreur de commande",
    note: "La mauvaise taille a été expédiée (XL au lieu de M).",
    status: "PENDING",
    date: "2026-04-16T09:30:00Z",
    type: "partiel",
    wallet_balance: 198.10,
    settlement_done: true,
    admin_note: null,
  },
  "ref-004": {
    id: "ref-004",
    order_id: "ord-e1f9d53b",
    order_total: 89.00,
    order_status: "DELIVERED",
    order_date: "2026-04-11T13:45:00Z",
    tenant_id: 4,
    tenant_name: "UrbanWear MTL",
    customer_id: "user-001",
    customer_email: "alexandre.tremblay@gmail.com",
    customer_name: "Alexandre Tremblay",
    amount: 89.00,
    currency: "CAD",
    reason: "Produit défectueux",
    note: "Couture défectueuse sur la veste, non conforme à la description.",
    status: "APPROVED",
    date: "2026-04-12T10:00:00Z",
    type: "total",
    wallet_balance: 81.88,
    settlement_done: true,
    admin_note: "Remboursement validé après vérification des photos transmises.",
  },
};

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  PENDING:   { label: "En attente",  bg: "#FAEEDA", color: "#633806" },
  APPROVED:  { label: "Approuvé",    bg: "#E6F1FB", color: "#0C447C" },
  REJECTED:  { label: "Refusé",      bg: "#FCEBEB", color: "#791F1F" },
  COMPLETED: { label: "Complété",    bg: "#EAF3DE", color: "#27500A" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFullDate(iso) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function StatusPill({ status }) {
  const cfg = STATUS_CONFIG[status];
  if (!cfg) return null;
  return (
    <span className="text-[10px] font-medium px-2 py-0.5" style={{ backgroundColor: cfg.bg, color: cfg.color }}>
      {cfg.label}
    </span>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminRefundDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [refund, setRefund]   = useState(MOCK_REFUNDS[id]);
  const [copied, setCopied]   = useState(false);
  const [decision, setDecision] = useState("APPROVED");
  const [adminNote, setAdminNote] = useState("");

  // Mock mutation — câbler sur PATCH /admin/refunds/:id/decision quand prêt
  const mutation = useMutation({
    mutationFn: async (vars) => {
      await new Promise((r) => setTimeout(r, 700));
      return vars;
    },
    onSuccess: (vars) => {
      setRefund((prev) => ({ ...prev, status: vars.decision, admin_note: vars.note }));
      toast.success(vars.decision === "APPROVED" ? "Remboursement approuvé" : "Remboursement refusé");
    },
    onError: () => toast.error("Échec de l'opération"),
  });

  if (!refund) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <p className="text-sm font-medium text-stone-900 mb-1">Remboursement introuvable</p>
        <button
          onClick={() => navigate(ROUTES.ADMIN_REFUNDS)}
          className="text-xs text-stone-400 hover:text-stone-900 mt-2 transition-colors"
        >
          ← Retour aux remboursements
        </button>
      </div>
    );
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(refund.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = () => {
    if (decision === "REJECTED" && !adminNote.trim()) return;
    mutation.mutate({ id: refund.id, decision, note: adminNote });
  };

  const walletAfter = refund.wallet_balance - refund.amount;
  const walletInsufficient = refund.settlement_done && walletAfter < 0;

  return (
    <div className="flex flex-col gap-6 max-w-2xl">

      {/* Header */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => navigate(ROUTES.ADMIN_REFUNDS)}
          className="text-stone-400 hover:text-stone-900 transition-colors mt-1"
        >
          <ArrowLeft size={18} strokeWidth={1.5} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-light text-stone-900 font-mono tracking-wider">
              #{refund.id.slice(-8).toUpperCase()}
            </h1>
            <button onClick={handleCopy} className="text-stone-400 hover:text-stone-900 transition-colors">
              {copied ? <Check size={14} strokeWidth={2} className="text-green-500" /> : <Copy size={14} strokeWidth={1.5} />}
            </button>
            <StatusPill status={refund.status} />
          </div>
          <p className="text-xs text-stone-400 mt-1.5">Demandé le {formatFullDate(refund.date)}</p>
        </div>
      </div>

      {/* Infos de la demande */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
          <FileText size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Informations de la demande</h2>
        </div>
        <div className="px-6 py-5 grid grid-cols-2 gap-x-8 gap-y-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Commande</span>
            <Link to={ROUTES.ADMIN_ORDER_DETAIL(refund.order_id)} className="text-sm font-mono text-stone-700 hover:underline">
              #{refund.order_id.slice(-8).toUpperCase()}
            </Link>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Montant total commande</span>
            <span className="text-sm text-stone-900">{formatPrice(refund.order_total, refund.currency)}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Boutique</span>
            <Link to={ROUTES.ADMIN_TENANT_DETAIL(refund.tenant_id)} className="text-sm text-stone-700 hover:underline">
              {refund.tenant_name}
            </Link>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Customer</span>
            <Link to={ROUTES.ADMIN_USER_DETAIL(refund.customer_id)} className="text-sm text-stone-700 hover:underline">
              {refund.customer_name}
            </Link>
            <span className="text-xs text-stone-400">{refund.customer_email}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Montant demandé</span>
            <span className="text-lg font-medium text-stone-900">{formatPrice(refund.amount, refund.currency)}</span>
            <span className="text-xs text-stone-400">Remboursement {refund.type}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Motif</span>
            <span className="text-sm text-stone-900">{refund.reason}</span>
          </div>
          <div className="flex flex-col gap-0.5 col-span-2">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Note</span>
            <p className="text-sm text-stone-700 leading-relaxed">{refund.note}</p>
          </div>
        </div>
      </div>

      {/* État du wallet tenant */}
      {refund.settlement_done && (
        <div className={cn(
          "bg-white border p-5 flex flex-col gap-3",
          walletInsufficient ? "border-amber-200" : "border-stone-100"
        )}>
          <div className="flex items-center gap-2">
            <Wallet size={14} strokeWidth={1.5} className="text-stone-400" />
            <h2 className="text-sm font-medium text-stone-900">Wallet de la boutique</h2>
          </div>
          <div className="grid grid-cols-3 gap-4 text-xs">
            <div>
              <p className="text-stone-400 mb-0.5">Solde actuel</p>
              <p className="font-medium text-stone-900">{formatPrice(refund.wallet_balance, refund.currency)}</p>
            </div>
            <div>
              <p className="text-stone-400 mb-0.5">Montant remboursement</p>
              <p className="font-medium text-red-600">−{formatPrice(refund.amount, refund.currency)}</p>
            </div>
            <div>
              <p className="text-stone-400 mb-0.5">Solde après</p>
              <p className={cn("font-medium", walletAfter < 0 ? "text-amber-700" : "text-stone-900")}>
                {formatPrice(walletAfter, refund.currency)}
              </p>
            </div>
          </div>
          {walletInsufficient && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 px-3 py-2">
              ⚠ Solde insuffisant — une dette de {formatPrice(Math.abs(walletAfter), refund.currency)} sera déduite du prochain versement.
            </p>
          )}
        </div>
      )}

      {/* Note admin (si déjà traité) */}
      {refund.admin_note && refund.status !== "PENDING" && (
        <div className="bg-stone-50 border border-stone-100 px-5 py-4">
          <p className="text-[10px] text-stone-400 uppercase tracking-wide mb-1">Note admin</p>
          <p className="text-sm text-stone-700">{refund.admin_note}</p>
        </div>
      )}

      {/* Formulaire de décision */}
      {refund.status === "PENDING" && (
        <div className="bg-white border border-stone-100">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-medium text-stone-900">Décision</h2>
          </div>
          <div className="px-6 py-5 flex flex-col gap-5">
            {/* Radio décision */}
            <div className="flex gap-4">
              {[
                { value: "APPROVED", label: "Approuver",  cls: "border-green-300 text-green-700 bg-green-50" },
                { value: "REJECTED", label: "Refuser",    cls: "border-red-300 text-red-600 bg-red-50" },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={cn(
                    "flex items-center gap-2 border px-4 py-2.5 cursor-pointer transition-colors text-xs font-medium",
                    decision === opt.value ? opt.cls : "border-stone-200 text-stone-500 bg-white hover:bg-stone-50"
                  )}
                >
                  <input
                    type="radio"
                    name="decision"
                    value={opt.value}
                    checked={decision === opt.value}
                    onChange={() => setDecision(opt.value)}
                    className="sr-only"
                  />
                  {opt.label}
                </label>
              ))}
            </div>

            {/* Note admin */}
            <div>
              <label className="text-xs font-medium text-stone-600 mb-1.5 block">
                Note admin{" "}
                <span className="text-stone-400 font-normal">
                  {decision === "REJECTED" ? "(obligatoire)" : "(optionnel)"}
                </span>
              </label>
              <textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder={
                  decision === "REJECTED"
                    ? "Expliquer le motif du refus au customer…"
                    : "Ajouter une note interne (optionnel)…"
                }
                className="w-full border border-stone-200 px-3 py-2.5 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 resize-none"
              />
              <p className="text-[10px] text-stone-400 mt-1 text-right">{adminNote.length}/500</p>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={handleSubmit}
                disabled={mutation.isPending || (decision === "REJECTED" && !adminNote.trim())}
                className={cn(
                  "text-xs px-5 py-2.5 font-medium transition-colors disabled:opacity-40",
                  decision === "REJECTED"
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-stone-900 text-white hover:bg-stone-800"
                )}
              >
                {mutation.isPending ? "En cours…" : decision === "REJECTED" ? "Refuser le remboursement" : "Approuver le remboursement"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
