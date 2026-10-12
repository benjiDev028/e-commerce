import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle, Clock, XCircle, CreditCard, ArrowRight } from "lucide-react";
import { paymentApi } from "../../../lib/api/payment.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { clearPendingCardPayments, loadPendingCardPayments, savePendingCardPayments } from "../pendingCardPayments";
import { apiErrorMessage } from "../../../utils/apiErrors";

const POLL_MS = 4000;
const MAX_WAIT_MS = 90_000;

/**
 * Retour de MaishaPay après la saisie de la carte. Le statut est relu côté
 * serveur (Transaction Lookup) : l'URL de retour ne prouve rien à elle seule.
 */
export default function PaymentReturnPage() {
  const { paymentId } = useParams();
  const token = useAuthStore((s) => s.token);
  const [startedAt] = useState(() => Date.now());
  const [others] = useState(() =>
    loadPendingCardPayments().filter((p) => p.payment_id !== paymentId)
  );

  const { data, isError } = useQuery({
    queryKey: ["payment-return", paymentId],
    queryFn: () => paymentApi.getReturnStatus(paymentId),
    retry: 1,
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      const waiting = !st || st === "PENDING" || st === "UNPAID";
      return waiting && Date.now() - startedAt < MAX_WAIT_MS ? POLL_MS : false;
    },
    meta: { silentError: true },
  });

  const { mutate: retry, isPending: retrying } = useMutation({
    mutationFn: () => paymentApi.retry(paymentId),
    onSuccess: (res) => {
      if (res.payment_page_url) window.location.href = res.payment_page_url;
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Nouvelle tentative impossible")),
  });

  const status = data?.status;
  const isPaid = status === "PAID";
  const isFailed = status === "FAILED" || status === "EXPIRED";
  const timedOut = !isPaid && !isFailed && Date.now() - startedAt >= MAX_WAIT_MS;

  // Plus de commande à payer : on oublie la liste.
  useEffect(() => {
    if (isPaid && others.length === 0) clearPendingCardPayments();
  }, [isPaid, others.length]);

  const ordersLink = token
    ? ROUTES.ACCOUNT_ORDERS
    : `${ROUTES.GUEST_ORDER_TRACKING}${data?.order_code ? `?code=${data.order_code}` : ""}`;

  let icon, title, text;
  if (isError) {
    icon = <XCircle size={48} strokeWidth={1.5} className="text-red-500" />;
    title = "Paiement introuvable";
    text = "Ce lien de retour n'est pas valide. Retrouvez vos commandes depuis votre compte ou le suivi de commande.";
  } else if (isPaid) {
    icon = <CheckCircle size={48} strokeWidth={1.5} className="text-green-500" />;
    title = "Paiement confirmé";
    text = "Votre commande est payée. Vous recevrez un email de confirmation.";
  } else if (isFailed) {
    icon = <XCircle size={48} strokeWidth={1.5} className="text-red-500" />;
    title = "Paiement refusé";
    text = "Le paiement n'a pas abouti et rien n'a été débité. Vous pouvez réessayer ; sans paiement, la commande est annulée au bout d'une heure.";
  } else if (timedOut) {
    icon = <Clock size={48} strokeWidth={1.5} className="text-amber-500" />;
    title = "Confirmation en cours";
    text = "MaishaPay n'a pas encore confirmé le paiement. Vous recevrez un email dès qu'il sera validé ; le statut est aussi visible dans vos commandes.";
  } else {
    icon = <div className="w-10 h-10 border-2 border-stone-200 border-t-stone-700 rounded-full animate-spin" />;
    title = "Vérification du paiement…";
    text = "Nous confirmons votre paiement auprès de MaishaPay. Cela prend quelques secondes.";
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white border border-stone-100 p-8 sm:p-10 text-center">
        <div className="flex items-center justify-center mb-6 h-12">{icon}</div>
        <h1 className="text-2xl font-light text-stone-900 mb-2">{title}</h1>
        <p className="text-sm text-stone-500 leading-relaxed">{text}</p>

        {data && (
          <div className="mt-6 border border-stone-100 divide-y divide-stone-50 text-left">
            {data.order_code && (
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-stone-400">Commande</span>
                <span className="font-mono text-stone-900">{data.order_code}</span>
              </div>
            )}
            <div className="flex justify-between px-4 py-3 text-sm">
              <span className="text-stone-400">Montant</span>
              <span className="text-stone-900">{formatPrice(Number(data.amount), data.currency)}</span>
            </div>
          </div>
        )}

        {/* Autres commandes du même panier (une page MaishaPay par boutique) */}
        {isPaid && others.length > 0 && (
          <div className="mt-6 text-left border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-medium text-amber-800 mb-3">
              Votre panier contenait des articles de plusieurs boutiques : {others.length} paiement
              {others.length > 1 ? "s restent" : " reste"} à effectuer.
            </p>
            <div className="flex flex-col gap-2">
              {others.map((p) => (
                <a
                  key={p.payment_id}
                  href={p.url}
                  onClick={() => savePendingWithout(paymentId)}
                  className="flex items-center justify-between bg-white border border-amber-200 px-3 py-2 text-xs text-stone-800 hover:border-amber-400"
                >
                  <span className="flex items-center gap-2">
                    <CreditCard size={13} strokeWidth={1.5} className="text-stone-400" />
                    Payer la commande <span className="font-mono">{p.order_code}</span>
                  </span>
                  <ArrowRight size={12} strokeWidth={1.5} />
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 mt-8">
          {isFailed && (
            <button
              onClick={() => retry()}
              disabled={retrying}
              className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50"
            >
              {retrying ? "Ouverture…" : "Réessayer le paiement"}
            </button>
          )}
          {!isFailed && (
            <Link
              to={ordersLink}
              className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors"
            >
              {token ? "Voir mes commandes" : "Suivre ma commande"}
            </Link>
          )}
          <Link to={ROUTES.HOME} className="text-xs text-stone-500 hover:text-stone-900">
            Retour à l'accueil
          </Link>
        </div>
      </div>
    </div>
  );
}

// La commande qu'on vient de payer sort de la liste avant de partir vers la suivante.
function savePendingWithout(paidPaymentId) {
  savePendingCardPayments(loadPendingCardPayments().filter((p) => p.payment_id !== paidPaymentId));
}
