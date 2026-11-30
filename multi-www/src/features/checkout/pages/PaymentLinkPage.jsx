import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle, CreditCard, Loader2, Shield, Smartphone, XCircle } from "lucide-react";
import { paymentApi } from "../../../lib/api/payment.api";
import { apiErrorMessage } from "../../../utils/apiErrors";
import { cn } from "../../../utils/cn";
import { drcOperator, formatDrcMobile, isValidDrcMobile, normalizeDrcMobile, OPERATOR_LABELS } from "../../../utils/identity";
import {
  AmexLogo, MaishaPayBadge, MastercardLogo, OPERATORS_MAP, OperatorLogo, VisaLogo,
} from "../components/PaymentBrands";

const LINK_ERRORS = {
  404: "Ce lien de paiement est invalide ou introuvable.",
  410: "Ce lien de paiement a expiré. Contactez la boutique pour en recevoir un nouveau.",
};

const CARDS = [
  { id: "visa", Logo: VisaLogo },
  { id: "mastercard", Logo: MastercardLogo },
  { id: "amex", Logo: AmexLogo },
];

/**
 * Lien de paiement « à la livraison » — public, sans connexion.
 * Le client choisit ici, au moment de payer : Mobile Money (opérateur + numéro,
 * push à valider avec son code PIN) ou carte (réseau, puis page sécurisée MaishaPay).
 */
export default function PaymentLinkPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [payError, setPayError] = useState(null);
  const [initiating, setInitiating] = useState(false);
  const [choosing, setChoosing] = useState(false); // « Payer autrement » pendant une attente
  const [method, setMethod] = useState("MOBILE_MONEY");
  const [operator, setOperator] = useState(null);
  const [phone, setPhone] = useState("");
  const [cardType, setCardType] = useState("visa");
  const pollRef = useRef(null);

  const refresh = useCallback(() => paymentApi.getPaiement(token).then((d) => {
    setData(d);
    return d;
  }), [token]);

  useEffect(() => {
    refresh()
      .then((d) => {
        if (!d.mobile_money_allowed && d.card_allowed) setMethod("CARD");
        if (d.phone_number) setPhone(d.phone_number);
        if (d.operator) setOperator(d.operator);
      })
      .catch((err) => setLoadError(LINK_ERRORS[err?.response?.status] ?? apiErrorMessage(err)));
  }, [refresh]);

  // Attente de confirmation : statut relu toutes les 5 s, 5 minutes au plus
  // (ensuite la confirmation continue côté serveur, le client reçoit un email).
  useEffect(() => {
    if (data?.status !== "PENDING") return undefined;
    const startedAt = Date.now();
    pollRef.current = setInterval(() => {
      if (Date.now() - startedAt > 5 * 60 * 1000) {
        clearInterval(pollRef.current);
        return;
      }
      refresh().catch(() => {});
    }, 5000);
    return () => clearInterval(pollRef.current);
  }, [data?.status, refresh]);

  const phoneValid = isValidDrcMobile(phone);
  const detectedOp = phoneValid ? drcOperator(phone) : null;
  const mismatch = phoneValid && operator && detectedOp && detectedOp !== operator;
  const canPay = method === "CARD" ? !!cardType : !!(operator && phoneValid && !mismatch);

  async function pay() {
    setInitiating(true);
    setPayError(null);
    try {
      const res = await paymentApi.initiatePaiement(token, method === "CARD"
        ? { payment_method: "CARD", card_type: cardType }
        : { payment_method: "MOBILE_MONEY", operator, phone_number: normalizeDrcMobile(phone) });
      if (res.payment_page_url) {
        window.location.href = res.payment_page_url;
        return;
      }
      setChoosing(false);
      await refresh();
    } catch (err) {
      setPayError(apiErrorMessage(err, "Le paiement n'a pas pu être lancé. Réessayez dans un instant."));
    } finally {
      setInitiating(false);
    }
  }

  const isPaid = data?.status === "PAID";
  const isPending = data?.status === "PENDING" && !choosing;
  const isFailed = data?.status === "FAILED";

  return (
    <div className="min-h-screen bg-stone-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-stone-100 p-6 sm:p-8">
        {!data && !loadError && (
          <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-stone-400" size={24} /></div>
        )}

        {loadError && !data && (
          <div className="text-center py-6">
            <XCircle size={36} strokeWidth={1.2} className="text-red-500 mx-auto mb-4" />
            <h1 className="text-xl font-serif font-light text-stone-900 mb-2">Lien indisponible</h1>
            <p className="text-sm text-stone-500">{loadError}</p>
          </div>
        )}

        {data && (
          <>
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-1">Commande #{data.order_ref}</p>
            <p className="text-3xl font-serif font-light text-stone-900 mb-6">{data.amount} {data.currency}</p>

            {isPaid && (
              <div className="text-center py-4">
                <CheckCircle size={36} strokeWidth={1.2} className="text-green-600 mx-auto mb-3" />
                <h1 className="text-lg font-medium text-stone-900">Paiement effectué</h1>
                <p className="text-sm text-stone-500 mt-1">Cette commande est réglée. Merci !</p>
              </div>
            )}

            {isPending && (
              <div className="text-center py-4">
                <Loader2 size={28} className="animate-spin text-accent-500 mx-auto mb-4" />
                <h1 className="text-lg font-medium text-stone-900">
                  {data.payment_method === "CARD" ? "Paiement par carte en cours" : "Validez sur votre téléphone"}
                </h1>
                <p className="text-sm text-stone-500 mt-2 leading-relaxed">
                  {data.payment_method === "CARD"
                    ? "Terminez la saisie de votre carte sur la page sécurisée MaishaPay. Cette page se met à jour toute seule."
                    : "Une demande de paiement a été envoyée sur votre téléphone : saisissez votre code PIN pour valider."}
                </p>
                {data.payment_method === "CARD" && data.payment_page_url && (
                  <a href={data.payment_page_url} className="inline-block mt-5 bg-accent-500 text-white px-6 py-3 text-xs font-medium tracking-[0.15em] uppercase hover:bg-accent-600">
                    Ouvrir la page de paiement
                  </a>
                )}
                <button type="button" onClick={() => setChoosing(true)} className="block mx-auto mt-5 text-xs text-stone-500 underline hover:text-stone-900">
                  Payer autrement
                </button>
                {/* Une seule demande à la fois : MaishaPay n'annule pas la précédente. */}
                <p className="text-[11px] text-stone-400 mt-3 leading-relaxed">
                  {`Pour changer de numéro ou de moyen, ${data.payment_method === "CARD"
                    ? "abandonnez d'abord la page de paiement"
                    : "refusez d'abord la demande sur votre téléphone"}${data.open_until
                    ? ` (ou attendez ${new Date(data.open_until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })})`
                    : ""}, pour ne pas être débité deux fois.`}
                </p>
              </div>
            )}

            {!isPaid && !isPending && (
              <div className="space-y-5">
                {isFailed && (
                  <p className="text-sm bg-red-50 border border-red-100 text-red-700 px-3 py-2.5">
                    Le paiement précédent n'a pas abouti. Vous pouvez réessayer ou choisir un autre moyen.
                  </p>
                )}
                <p className="text-sm font-medium text-stone-900">Comment souhaitez-vous payer ?</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "MOBILE_MONEY", label: "Mobile Money", Icon: Smartphone, allowed: data.mobile_money_allowed },
                    { id: "CARD", label: "Carte bancaire", Icon: CreditCard, allowed: data.card_allowed },
                  ].map(({ id, label, Icon, allowed }) => (
                    <button
                      key={id}
                      type="button"
                      disabled={!allowed}
                      onClick={() => setMethod(id)}
                      className={cn(
                        "flex items-center justify-center gap-2 border-2 py-3.5 text-xs font-medium transition-all",
                        !allowed ? "border-stone-100 text-stone-300 cursor-not-allowed"
                          : method === id ? "border-accent-500 bg-accent-50 text-accent-700"
                          : "border-stone-200 text-stone-500 hover:border-stone-300"
                      )}
                    >
                      <Icon size={14} strokeWidth={1.5} /> {label}
                    </button>
                  ))}
                </div>
                {!data.card_allowed && (
                  <p className="text-[11px] text-stone-400">La carte n'accepte que les commandes en USD ou EUR.</p>
                )}

                {method === "MOBILE_MONEY" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {Object.values(OPERATORS_MAP).map((op) => (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => setOperator(op.id)}
                          className={cn(
                            "border-2 p-3 flex flex-col items-center gap-2 transition-all",
                            operator === op.id ? "border-accent-500 bg-accent-50/50" : "border-stone-100 hover:border-stone-300"
                          )}
                        >
                          <OperatorLogo op={op} />
                          <span className="text-[10px] font-semibold text-stone-900">{op.name}</span>
                        </button>
                      ))}
                    </div>
                    <div>
                      <label htmlFor="link-phone" className="block text-xs text-stone-500 mb-1.5">Numéro Mobile Money</label>
                      <input
                        id="link-phone"
                        type="tel"
                        inputMode="tel"
                        placeholder="0812345678"
                        value={phone.startsWith("+243") ? formatDrcMobile(phone) : phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-900"
                      />
                      {phone.replace(/\D/g, "").length >= 9 && !phoneValid && (
                        <p className="text-xs text-red-600 mt-1.5">Numéro invalide : mobile RDC attendu, ex. 0812345678.</p>
                      )}
                      {mismatch && (
                        <p className="text-xs text-amber-700 mt-1.5">
                          Ce numéro est un numéro {OPERATOR_LABELS[detectedOp] ?? detectedOp}.{" "}
                          {OPERATORS_MAP[detectedOp] && (
                            <button type="button" className="underline font-medium" onClick={() => setOperator(detectedOp)}>
                              Choisir {OPERATORS_MAP[detectedOp].name}
                            </button>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-stone-500">Votre carte</p>
                    <div className="flex items-center gap-3">
                      {CARDS.map(({ id, Logo }) => (
                        <button
                          key={id}
                          type="button"
                          aria-label={id}
                          aria-pressed={cardType === id}
                          onClick={() => setCardType(id)}
                          className={cn("rounded transition-all", cardType === id ? "ring-2 ring-accent-500 ring-offset-2" : "opacity-50 hover:opacity-80")}
                        >
                          <Logo />
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-stone-400 leading-relaxed">
                      Vous saisirez votre carte sur la page sécurisée MaishaPay : ses informations ne transitent jamais par Zariha.
                    </p>
                  </div>
                )}

                {payError && <p className="text-sm text-red-600">{payError}</p>}

                <button
                  type="button"
                  onClick={pay}
                  disabled={!canPay || initiating}
                  className="w-full flex items-center justify-center gap-2 bg-accent-500 text-white py-3.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-accent-600 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {initiating && <Loader2 size={14} className="animate-spin" />}
                  {method === "CARD" ? "Continuer vers le paiement" : "Payer maintenant"}
                </button>
                {choosing && (
                  <button type="button" onClick={() => setChoosing(false)} className="block mx-auto text-xs text-stone-500 underline">
                    Retour
                  </button>
                )}
              </div>
            )}

            <div className="mt-8 pt-5 border-t border-stone-100 flex items-center justify-between text-[10px] text-stone-400">
              <span className="flex items-center gap-1.5"><Shield size={10} /> Lien sécurisé</span>
              <MaishaPayBadge />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
