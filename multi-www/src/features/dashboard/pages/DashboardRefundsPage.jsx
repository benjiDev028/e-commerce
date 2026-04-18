import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle, AlertTriangle, Info } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Commandes livrées éligibles (mock) ──────────────────────────────────────

const ELIGIBLE_ORDERS = {
  "ord-9a0e38c1": { id: "ord-9a0e38c1", total: 345.00, currency: "CAD", date: "2026-04-14" },
  "ord-c4a7b290": { id: "ord-c4a7b290", total: 128.00, currency: "CAD", date: "2026-04-12" },
};

const REFUND_REASONS = [
  { value: "defective",  label: "Produit défectueux" },
  { value: "wrong_item", label: "Erreur de commande" },
  { value: "not_received", label: "Produit non reçu" },
  { value: "other",      label: "Autre" },
];

// ─── Validation ───────────────────────────────────────────────────────────────

const schema = z.object({
  order_id: z.string().min(1, "Requis"),
  amount: z.coerce
    .number({ invalid_type_error: "Montant invalide" })
    .positive("Doit être > 0"),
  reason: z.enum(["defective", "wrong_item", "not_received", "other"], {
    errorMap: () => ({ message: "Veuillez sélectionner un motif" }),
  }),
  note: z
    .string()
    .max(300, "300 caractères max")
    .optional()
    .or(z.literal("")),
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

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardRefundsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [submitted, setSubmitted] = useState(false);

  const prefilledOrderId = searchParams.get("order_id") ?? "";

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { order_id: prefilledOrderId },
  });

  const selectedOrderId = watch("order_id");
  const selectedOrder   = ELIGIBLE_ORDERS[selectedOrderId];
  const noteValue       = watch("note") ?? "";

  const onSubmit = async (data) => {
    // Sera wired à POST /refunds quand le service sera prêt
    await new Promise((r) => setTimeout(r, 800));
    toast.success("Demande de remboursement envoyée");
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="max-w-lg">
        <div className="bg-white border border-stone-100 p-10 text-center">
          <CheckCircle size={44} strokeWidth={1.5} className="text-green-500 mx-auto mb-5" />
          <h2 className="text-xl font-light text-stone-900 mb-3">Demande envoyée</h2>
          <p className="text-sm text-stone-500 leading-relaxed mb-7">
            Votre demande de remboursement a été transmise à l'équipe d'administration.
            Vous serez notifié de la décision par notification.
          </p>
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-100 px-4 py-3 text-left mb-7">
            <AlertTriangle size={13} className="text-amber-500 shrink-0" strokeWidth={1.5} />
            <p className="text-xs text-amber-800">
              Vous ne pouvez pas approuver votre propre remboursement.
              La validation passe toujours par un administrateur.
            </p>
          </div>
          <button
            onClick={() => navigate(ROUTES.DASHBOARD_FINANCES)}
            className="text-xs text-stone-500 hover:text-stone-900 transition-colors"
          >
            ← Retour aux finances
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-lg">

      {/* Titre */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(ROUTES.DASHBOARD_FINANCES)}
          className="text-stone-400 hover:text-stone-900 transition-colors"
        >
          <ArrowLeft size={18} strokeWidth={1.5} />
        </button>
        <div>
          <h1 className="text-2xl font-light text-stone-900 tracking-wide">Remboursement</h1>
          <p className="text-sm text-stone-400 mt-1">Initiez une demande pour une commande livrée.</p>
        </div>
      </div>

      {/* Conditions */}
      <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 px-5 py-4">
        <Info size={14} className="text-blue-500 mt-0.5 shrink-0" strokeWidth={1.5} />
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-blue-800">Conditions d'éligibilité</p>
          <ul className="text-xs text-blue-700 list-disc list-inside space-y-0.5">
            <li>La commande doit être en statut <strong>Livrée</strong></li>
            <li>Le délai de remboursement ne doit pas être dépassé (30 jours)</li>
            <li>La validation est effectuée par un administrateur</li>
          </ul>
        </div>
      </div>

      {/* Formulaire */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Détails du remboursement</h2>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="px-6 py-6 flex flex-col gap-5">

          {/* Sélection de la commande */}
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

          {/* Montant — max = total de la commande */}
          <Field
            label="Montant à rembourser"
            id="amount"
            error={errors.amount?.message}
            hint={
              selectedOrder
                ? `Maximum : ${formatPrice(selectedOrder.total, selectedOrder.currency)}`
                : "Sélectionnez d'abord une commande"
            }
            required
          >
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0.01"
              max={selectedOrder?.total}
              placeholder="0.00"
              disabled={!selectedOrder}
              className={cn(
                "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors disabled:bg-stone-50 disabled:text-stone-400",
                errors.amount ? "border-red-400" : "border-stone-200"
              )}
              {...register("amount")}
            />
          </Field>

          {/* Motif */}
          <Field label="Motif" id="reason" error={errors.reason?.message} required>
            <select
              id="reason"
              defaultValue=""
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

          {/* Note */}
          <Field
            label="Note"
            id="note"
            error={errors.note?.message}
            hint="Optionnel — max 300 caractères"
          >
            <div className="relative">
              <textarea
                id="note"
                rows={3}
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

          {/* Avertissement admin */}
          <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-100 px-4 py-3">
            <AlertTriangle size={13} className="text-amber-500 mt-0.5 shrink-0" strokeWidth={1.5} />
            <p className="text-xs text-amber-800">
              Votre demande sera examinée par un administrateur avant tout traitement.
            </p>
          </div>

          {/* Séparateur + actions */}
          <div className="border-t border-stone-100 pt-3 flex items-center gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="bg-stone-900 text-white px-6 py-2.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {isSubmitting && (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              Soumettre la demande
            </button>
            <button
              type="button"
              onClick={() => navigate(ROUTES.DASHBOARD_FINANCES)}
              className="px-4 py-2.5 text-xs text-stone-500 hover:text-stone-900 transition-colors"
            >
              Annuler
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
