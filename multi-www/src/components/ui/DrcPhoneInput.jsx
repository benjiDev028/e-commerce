import { cn } from "../../utils/cn";
import { OPERATOR_LABELS, drcOperator } from "../../utils/identity";

// Chiffres nationaux tapés (9 max) : « 0812… », « +243 81… » ou un collage complet
function nationalDigits(raw) {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00243")) d = d.slice(5);
  else if (d.startsWith("243") && d.length > 9) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 9);
}

// « 812345678 » → « 81 234 5678 », au fil de la saisie
function display(d) {
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5)].filter(Boolean).join(" ");
}

/**
 * Téléphone mobile RDC : préfixe +243 fixe, saisie mise en forme « 81 234 5678 ».
 * value / onChange : « +243812345678 » (ou "" si vide). Un ancien numéro hors RDC
 * est affiché tel quel jusqu'à ce que l'utilisateur le remplace.
 */
export default function DrcPhoneInput({ id, value, onChange, invalid, showOperator = false, className, inputClassName, ...rest }) {
  const isDrc = !value || value.startsWith("+243");
  const shown = isDrc ? display(nationalDigits(value)) : value;
  const operator = showOperator ? drcOperator(value) : null;

  return (
    <div className={className}>
      <div className={cn("flex items-stretch border bg-white transition-colors focus-within:border-stone-500",
        invalid ? "border-red-400" : "border-stone-200")}>
        <span className="flex items-center gap-1.5 px-3 text-sm text-stone-600 bg-stone-50 border-r border-stone-200 select-none">
          <span aria-hidden>🇨🇩</span>+243
        </span>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="81 234 5678"
          value={shown}
          onChange={(e) => {
            const d = nationalDigits(e.target.value);
            onChange(d ? `+243${d}` : "");
          }}
          className={cn("flex-1 min-w-0 px-3 py-2.5 text-sm text-stone-900 placeholder-stone-300 focus:outline-none bg-transparent", inputClassName)}
          {...rest}
        />
      </div>
      {operator && <p className="text-[11px] text-stone-400 mt-1">Opérateur : {OPERATOR_LABELS[operator]}</p>}
    </div>
  );
}
