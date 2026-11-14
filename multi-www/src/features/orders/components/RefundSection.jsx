import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { refundApi, REFUND_REASONS } from "../../../lib/api/refund.api";
import { apiErrorMessage } from "../../../utils/apiErrors";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

const MAX_PHOTOS = 3;
const MAX_SIZE = 5 * 1024 * 1024;

const STEP_TEXT = {
  PENDING:   { title: "Réclamation en cours d'examen", cls: "bg-amber-50 border-amber-200 text-amber-800",
               text: "Nous étudions votre demande avec la boutique. Vous recevrez notre réponse par e-mail." },
  APPROVED:  { title: "Remboursement accordé", cls: "bg-blue-50 border-blue-200 text-blue-800",
               text: "Le remboursement est en cours. Vous recevrez un e-mail dès qu'il est effectué." },
  REJECTED:  { title: "Réclamation non acceptée", cls: "bg-stone-50 border-stone-200 text-stone-700", text: null },
  COMPLETED: { title: "Remboursement effectué", cls: "bg-green-50 border-green-200 text-green-800",
               text: "L'argent peut mettre quelques jours à apparaître sur votre compte." },
};

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";

/**
 * Réclamation d'une commande (« Signaler un problème ») et suivi du remboursement.
 *
 * Props :
 *   orderId      commande d'un client connecté
 *   guest        { order_code, email } pour un client sans compte
 *   orderStatus  statut de la commande (rien n'est affiché avant la livraison, sauf annulation)
 */
export default function RefundSection({ orderId, guest, orderStatus, className }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const enabled = orderStatus === "DELIVERED" || orderStatus === "CANCELLED";
  const queryKey = ["refund", orderId ?? `${guest?.order_code}-${guest?.email}`];

  const { data } = useQuery({
    queryKey,
    queryFn: () => (orderId ? refundApi.getForOrder(orderId) : refundApi.getForGuest(guest)),
    enabled: enabled && !!(orderId || guest?.order_code),
    staleTime: 30_000,
  });

  const { mutate: submit, isPending } = useMutation({
    mutationFn: (form) => (orderId ? refundApi.create(orderId, form) : refundApi.createForGuest(guest, form)),
    onSuccess: (res) => {
      queryClient.setQueryData(queryKey, res);
      setOpen(false);
      toast.success("Réclamation envoyée. Nous vous répondons par e-mail.");
    },
    onError: (err) => toast.error(apiErrorMessage(err, "La réclamation n'a pas pu être envoyée.")),
  });

  if (!enabled || !data) return null;
  const request = data.request;

  if (request) {
    const step = STEP_TEXT[request.status] ?? STEP_TEXT.PENDING;
    const amount = request.amount_approved ?? request.order_total;
    return (
      <div className={cn("border px-4 py-3", step.cls, className)}>
        <p className="text-xs font-medium mb-1">{step.title}</p>
        {request.source === "customer" && (
          <p className="text-[11px] opacity-80 mb-1">Motif : {request.reason_label}</p>
        )}
        {(request.status === "APPROVED" || request.status === "COMPLETED") && (
          <p className="text-[11px] mb-1">
            Montant remboursé : <strong>{formatPrice(Number(amount), request.currency)}</strong>
            {request.payment_mode === "cash" && " — la boutique vous rembourse directement."}
          </p>
        )}
        {request.admin_note && <p className="text-[11px] mb-1">Message de Zariha : {request.admin_note}</p>}
        {request.refund_reference && request.status === "COMPLETED" && (
          <p className="text-[11px] mb-1">Référence : {request.refund_reference}</p>
        )}
        {step.text && <p className="text-[11px] opacity-80">{step.text}</p>}
      </div>
    );
  }

  if (!data.can_request) return null;

  return (
    <div className={className}>
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-stone-200 bg-white px-4 py-3">
          <p className="text-xs text-stone-600">
            Un problème avec cette commande ? Signalez-le avant le {fmtDate(data.deadline)}.
          </p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-900 border border-stone-900 px-4 py-2 hover:bg-stone-900 hover:text-white transition-colors"
          >
            <AlertTriangle size={13} strokeWidth={1.5} />
            Signaler un problème
          </button>
        </div>
      ) : (
        <ClaimForm onCancel={() => setOpen(false)} onSubmit={submit} isPending={isPending} deadline={data.deadline} />
      )}
    </div>
  );
}

function ClaimForm({ onCancel, onSubmit, isPending, deadline }) {
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [photos, setPhotos] = useState([]);

  const addPhotos = (files) => {
    const list = Array.from(files ?? []);
    const tooBig = list.find((f) => f.size > MAX_SIZE);
    if (tooBig) toast.error(`« ${tooBig.name} » est trop lourde (5 Mo maximum).`);
    const ok = list.filter((f) => f.size <= MAX_SIZE && /^image\/(jpeg|png|webp)$/.test(f.type));
    setPhotos((prev) => [...prev, ...ok].slice(0, MAX_PHOTOS));
  };

  const canSubmit = reason && message.trim().length >= 10 && !isPending;

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSubmit) onSubmit({ reason, message: message.trim(), photos }); }}
      className="border border-stone-200 bg-white p-5 space-y-4"
    >
      <div>
        <p className="text-sm font-medium text-stone-900">Signaler un problème</p>
        <p className="text-[11px] text-stone-500 mt-0.5">
          Possible jusqu'au {fmtDate(deadline)}. Nous étudions chaque demande avec la boutique.
        </p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-stone-700 mb-1">Que s'est-il passé ?</legend>
        {REFUND_REASONS.map((r) => (
          <label key={r.value} className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input
              type="radio"
              name="refund-reason"
              value={r.value}
              checked={reason === r.value}
              onChange={() => setReason(r.value)}
              className="accent-stone-900"
            />
            {r.label}
          </label>
        ))}
      </fieldset>

      <div>
        <label htmlFor="refund-message" className="block text-xs font-medium text-stone-700 mb-1">
          Décrivez le problème
        </label>
        <textarea
          id="refund-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Ex. : le vase est arrivé cassé, le carton était abîmé."
          className="w-full border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 resize-none"
        />
        {message.trim().length > 0 && message.trim().length < 10 && (
          <p className="text-[11px] text-stone-400 mt-1">Quelques mots de plus, s'il vous plaît.</p>
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-stone-700 mb-1">Photos (facultatif, {MAX_PHOTOS} maximum)</p>
        <div className="flex flex-wrap gap-2">
          {photos.map((file, i) => (
            <div key={`${file.name}-${i}`} className="relative w-16 h-16 bg-stone-100 overflow-hidden">
              <img src={URL.createObjectURL(file)} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                aria-label="Retirer la photo"
                className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center bg-white/90 text-stone-700"
              >
                <X size={11} />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="w-16 h-16 flex items-center justify-center border border-dashed border-stone-300 text-stone-400 hover:text-stone-700 cursor-pointer">
              <ImagePlus size={18} strokeWidth={1.5} />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }}
              />
            </label>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!canSubmit}
          className="text-xs text-white bg-stone-900 px-5 py-2.5 hover:bg-stone-800 transition-colors disabled:opacity-40"
        >
          {isPending ? "Envoi…" : "Envoyer la réclamation"}
        </button>
        <button type="button" onClick={onCancel} className="text-xs text-stone-500 hover:text-stone-900">
          Annuler
        </button>
      </div>
    </form>
  );
}
