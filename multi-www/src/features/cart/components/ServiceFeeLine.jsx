import { Info } from "lucide-react";
import { formatPrice } from "../../../utils/formatPrice";

const pct = (v) => `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

/**
 * « dont frais de service X » sous un total : les frais sont déjà dans les prix
 * affichés, cette ligne les rend visibles (pas de montant ajouté).
 */
export default function ServiceFeeLine({ amount, fees, currency = "USD", className = "" }) {
  if (!amount || Number(amount) <= 0) return null;
  const detail = fees
    ? `Paiement sécurisé MaishaPay ${pct(fees.maishapay_pct)}`
      + (Number(fees.zariha_pct) > 0 ? ` + service Zariha ${pct(fees.zariha_pct)}` : "")
      + ". Déjà inclus dans les prix affichés : rien n'est ajouté au paiement."
    : "Déjà inclus dans les prix affichés : rien n'est ajouté au paiement.";
  return (
    <div className={`flex items-center justify-between text-[11px] text-stone-400 ${className}`}>
      <span className="inline-flex items-center gap-1" title={detail}>
        dont frais de service
        <Info size={11} strokeWidth={1.5} aria-label={detail} />
      </span>
      <span>{formatPrice(Number(amount), currency)}</span>
    </div>
  );
}
