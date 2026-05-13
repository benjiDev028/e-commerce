import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowLeft, CheckCircle, AlertTriangle, Info, Plus, X, RefreshCw,
} from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Mock — liste des remboursements de l'owner ───────────────────────────────

const MOCK_MY_REFUNDS = [
  {
    id: "ref-004",
    order_id: "ord-e1f9d53b",
    customer_name: "Alexandre Tremblay",
    customer_email: "alexandre.tremblay@gmail.com",
    amount: 89.00,
    currency: "CAD",
    reason: "Produit défectueux",
    status: "APPROVED",
    date: "2026-04-12T10:00:00Z",
    admin_note: "Remboursement validé après vérification des photos transmises.",
  },
  {
    id: "ref-005",
    order_id: "ord-2c8e04df",
    customer_name: "Jean Leclerc",
    customer_email: "jean.leclerc@outlook.com",
    amount: 30.00,
    currency: "CAD",
    reason: "Erreur de commande",
    status: "COMPLETED",
    date: "2026-04-10T08:00:00Z",
    admin_note: null,
  },
  {
    id: "ref-006",
    order_id: "ord-7f3a91bc",
    customer_name: "Marie Tremblay",
    customer_email: "marie.tremblay@gmail.com",
    amount: 187.50,
    currency: "CAD",
    reason: "Autre",
    status: "REJECTED",
    date: "2026-04-08T16:00:00Z",
    admin_note: "Délai de 30 jours dépassé.",
  },
];

// ─── Commandes livrées éligibles (mock) ──────────────────────────────────────

const ELIGIBLE_ORDERS = {
  "ord-9a0e38c1": { id: "ord-9a0e38c1", total: 345.00, currency: "CAD", date: "2026-04-14" },
  "ord-c4a7b290": { id: "ord-c4a7b290", total: 128.00, currency: "CAD", date: "2026-04-12" },
};

const REFUND_REASONS = [
  { value: "defective",    label: "Produit défectueux" },
  { value: "wrong_item",  label: "Erreur de commande" },
  { value: "not_received", label: "Produit non reçu" },
  { value: "other",       label: "Autre" },
];

// ─── Palette statuts ──────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  PENDING:   { label: "En attente",  bg: "bg-amber-50",  text: "text-amber-700"  },
  APPROVED:  { label: "Approuvé",    bg: "bg-blue-50",   text: "text-blue-700"   },
  REJECTED:  { label: "Refusé",      bg: "bg-red-50",    text: "text-red-700"    },
  COMPLETED: { label: "Complété",    bg: "bg-green-50",  text: "text-green-700"  },
};

function StatusPill({ status }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, bg: "bg-stone-50", text: "text-stone-500" };
  return (
    <span className={cn("text-xs px-2.5 py-1 font-medium", cfg.bg, cfg.text)}>
      {cfg.label}
    </span>
  );
}

function relativeDate(iso) {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (h < 1)  return "Il y a moins d'1h";
  if (h < 24) return `Il y a ${Math.floor(h)}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}

// ─── Validation formulaire ───────────────────────────────────────────────────

const schema = z.object({
  order_id: z.string().min(1, "Requis"),
  amount: z.coerce
    .number({ invalid_type_error: "Montant invalide" })
    .positive("Doit être > 0"),
  reason: z.enum(["defective", "wrong_item", "not_received", "other"], {
    errorMap: () => ({ message: "Veuillez sélectionner un motif" }),
  }),
  note: z.string().max(300, "300 caractères max").optional().or(z.literal("")),
});

function Field({ label, id, error, hint, required, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-stone-700">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-stone-400">{hint}</p>}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

// ─── Formulaire nouvelle demande ─────────────────────────────────────────────

function NewRefundForm({ onSuccess, onCancel, prefilledOrderId }) {
  const {
    register, handleSubmit, watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { order_id: prefilledOrderId },
  });

  const selectedOrderId = watch("order_id");
  const selectedOrder   = ELIGIBLE_ORDERS[selectedOrderId];
  const noteValue       = watch("note") ?? "";

  const onSubmit = async () => {
    await new Promise((r) => setTimeout(r, 800));
    toast.success("Demande de remboursement envoyée");
    onSuccess();
  };

  return (
    <div className="bg-white border border-stone-100">
      <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
        <h2 className="text-sm font-medium text-stone-900">Nouvelle demande</h2>
        <button onClick={onCancel} className="text-stone-400 hover:text-stone-700 transition-colors">
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="px-6 py-6 flex flex-col gap-5">
        <Field label="Commande" id="order_id" error={errors.order_id?.message} required>
          <select
            id="order_id"
            defaultValue={prefilledOrderId}
            className={cn(
              "w-full border px-4 py-3 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-500 transition-colors appearance-none",
              errors.order_id ? "border-red-400" : "border-stone-200"
            )}
            {...register("order_id")}
          >
            <option value="">Sélectionner une commande…</option>
            {Object.values(ELIGIBLE_ORDERS).map((o) => (
              <option key={o.id} value={o.id}>
                #{o.id.slice(-8).toUpperCase()} — {formatPrice(o.total, o.currency)} ({o.date})
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Montant à rembourser" id="amount" error={errors.amount?.message} required
          hint={selectedOrder ? `Maximum : ${formatPrice(selectedOrder.total, selectedOrder.currency)}` : "Sélectionnez d'abord une commande"}
        >
          <input
            id="amount" type="number" step="0.01" min="0.01" max={selectedOrder?.total}
            placeholder="0.00" disabled={!selectedOrder}
            className={cn(
              "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors disabled:bg-stone-50 disabled:text-stone-400",
              errors.amount ? "border-red-400" : "border-stone-200"
            )}
            {...register("amount")}
          />
        </Field>

        <Field label="Motif" id="reason" error={errors.reason?.message} required>
          <select
            id="reason" defaultValue=""
            className={cn(
              "w-full border px-4 py-3 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-500 transition-colors appearance-none",
              errors.reason ? "border-red-400" : "border-stone-200"
            )}
            {...register("reason")}
          >
            <option value="" disabled>Sélectionner un motif…</option>
            {REFUND_REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </Field>

        <Field label="Note" id="note" error={errors.note?.message} hint="Optionnel — max 300 caractères">
          <div className="relative">
            <textarea
              id="note" rows={3}
              placeholder="Informations supplémentaires pour l'administrateur…"
              className={cn(
                "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none",
                errors.note ? "border-red-400" : "border-stone-200"
              )}
              {...register("note")}
            />
            <span className="absolute bottom-2 right-3 text-xs text-stone-300 pointer-events-none">
              {noteValue.length}/300
            </span>
          </div>
        </Field>

        <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-100 px-4 py-3">
          <AlertTriangle size={13} className="text-amber-500 mt-0.5 shrink-0" strokeWidth={1.5} />
          <p className="text-xs text-amber-800">
            Votre demande sera examinée par un administrateur avant tout traitement.
          </p>
        </div>

        <div className="border-t border-stone-100 pt-3 flex items-center gap-3">
          <button
            type="submit" disabled={isSubmitting}
            className="bg-stone-900 text-white px-6 py-2.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {isSubmitting && (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            Soumettre la demande
          </button>
          <button type="button" onClick={onCancel}
            className="px-4 py-2.5 text-xs text-stone-500 hover:text-stone-900 transition-colors">
            Annuler
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardRefundsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefilledOrderId = searchParams.get("order_id") ?? "";
  const [showForm, setShowForm] = useState(!!prefilledOrderId);
  const [refunds, setRefunds]   = useState(MOCK_MY_REFUNDS);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filtered = statusFilter === "ALL"
    ? refunds
    : refunds.filter((r) => r.status === statusFilter);

  const handleNewSuccess = () => {
    setShowForm(false);
    toast.success("Demande envoyée — vous serez notifié de la décision.");
  };

  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {/* Titre */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(ROUTES.DASHBOARD_FINANCES)}
          className="text-stone-400 hover:text-stone-900 transition-colors"
        >
          <ArrowLeft size={18} strokeWidth={1.5} />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-light text-stone-900 tracking-wide">Remboursements</h1>
          <p className="text-sm text-stone-400 mt-1">Gérez les demandes de remboursement de vos clients.</p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-1.5 bg-stone-900 text-white text-xs px-4 py-2.5 hover:bg-stone-700 transition-colors"
          >
            <Plus size={13} strokeWidth={1.5} />
            Nouvelle demande
          </button>
        )}
      </div>

      {/* Formulaire (conditionnel) */}
      {showForm && (
        <NewRefundForm
          prefilledOrderId={prefilledOrderId}
          onSuccess={handleNewSuccess}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Infos éligibilité */}
      {!showForm && (
        <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 px-5 py-4">
          <Info size={14} className="text-blue-500 mt-0.5 shrink-0" strokeWidth={1.5} />
          <div>
            <p className="text-xs font-medium text-blue-800 mb-1">Conditions d'éligibilité</p>
            <ul className="text-xs text-blue-700 list-disc list-inside space-y-0.5">
              <li>La commande doit être en statut <strong>Livrée</strong></li>
              <li>Le délai de remboursement ne doit pas être dépassé (30 jours)</li>
              <li>La validation est effectuée par un administrateur</li>
            </ul>
          </div>
        </div>
      )}

      {/* Filtres statut */}
      <div className="flex items-center gap-2 flex-wrap">
        {["ALL", "PENDING", "APPROVED", "REJECTED", "COMPLETED"].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              "text-xs px-3.5 py-1.5 border transition-colors",
              statusFilter === s
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}
          >
            {s === "ALL" ? "Toutes" : STATUS_CONFIG[s]?.label}
          </button>
        ))}
      </div>

      {/* Liste des demandes */}
      <div className="bg-white border border-stone-100">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <RefreshCw size={36} strokeWidth={1} className="text-stone-200 mb-4" />
            <p className="text-sm font-medium text-stone-900 mb-1">Aucune demande</p>
            <p className="text-xs text-stone-400">Cliquez sur "Nouvelle demande" pour en créer une.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {["ID", "Commande", "Client", "Montant", "Motif", "Statut", "Date"].map((h) => (
                  <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50 transition-colors">
                  <td className="px-5 py-3.5">
                    <span className="text-xs font-mono text-stone-600">#{r.id.slice(-6).toUpperCase()}</span>
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      to={ROUTES.DASHBOARD_ORDER_DETAIL(r.order_id)}
                      className="text-xs font-mono text-stone-600 hover:text-stone-900 hover:underline transition-colors"
                    >
                      #{r.order_id.slice(-8).toUpperCase()}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-medium text-stone-800">{r.customer_name}</span>
                      <span className="text-[11px] text-stone-400">{r.customer_email}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium text-stone-900">
                    {formatPrice(r.amount, r.currency)}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-stone-500 max-w-[120px] truncate" title={r.reason}>
                    {r.reason}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusPill status={r.status} />
                  </td>
                  <td className="px-5 py-3.5 text-xs text-stone-400" title={new Date(r.date).toLocaleString("fr-FR")}>
                    {relativeDate(r.date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Note admin si refus */}
      {filtered.some((r) => r.status === "REJECTED" && r.admin_note) && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-100 px-4 py-3">
          <AlertTriangle size={13} className="text-red-500 mt-0.5 shrink-0" strokeWidth={1.5} />
          <p className="text-xs text-red-800 leading-relaxed">
            Certaines demandes ont été refusées. Consultez la note admin en contactant le support.
          </p>
        </div>
      )}
    </div>
  );
}
