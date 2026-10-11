import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../utils/cn";
import { PHONE_COUNTRIES, countryOfPhone } from "../../utils/identity";

const DRC = "243";
const OTHER = "other";

// Chiffres nationaux RDC tapés (9 max) : « 0812… », « +243 81… » ou un collage complet
function drcDigits(raw) {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00243")) d = d.slice(5);
  else if (d.startsWith("243") && d.length > 9) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 9);
}

// « 812345678 » → « 81 234 5678 », au fil de la saisie
function drcDisplay(d) {
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5)].filter(Boolean).join(" ");
}

function countryFromValue(value) {
  if (!value || !value.startsWith("+") || value.startsWith(`+${DRC}`)) return DRC;
  return countryOfPhone(value)?.code ?? OTHER;
}

/**
 * Téléphone du compte : indicatif pays (RDC par défaut) + numéro.
 * value / onChange : numéro complet « +243812345678 », « +33612345678 »… ("" si vide).
 * En RDC la saisie est mise en forme « 81 234 5678 » ; « Autre pays » = numéro complet avec +.
 *
 * variant « box » : un seul cadre (formulaires du site) ;
 * « auth » : deux champs aux classes auth-field (inscription).
 */
export default function PhoneInput({ id, value, onChange, onBlur, invalid, disabled, variant = "box", className, inputClassName }) {
  const [country, setCountry] = useState(() => countryFromValue(value));

  // Valeur chargée après coup (profil reçu de l'API) : le pays suit
  useEffect(() => {
    if (value && value.startsWith("+") && country !== OTHER && !value.startsWith(`+${country}`)) {
      setCountry(countryFromValue(value));
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const national =
    country === DRC ? drcDisplay(drcDigits(value))
    : country === OTHER ? value ?? ""
    : (value ?? "").startsWith(`+${country}`) ? value.slice(country.length + 1) : "";

  const encode = (raw, code = country) => {
    if (code === DRC) {
      const d = drcDigits(raw);
      return d ? `+${DRC}${d}` : "";
    }
    if (code === OTHER) {
      const d = (raw ?? "").replace(/\D/g, "").slice(0, 15);
      return d ? `+${d}` : "";             // le « + » est ajouté d'office
    }
    const d = (raw ?? "").replace(/\D/g, "").replace(/^0+/, "").slice(0, 14);
    return d ? `+${code}${d}` : "";
  };

  const changeCountry = (code) => {
    // On garde les chiffres déjà tapés, sous le nouvel indicatif
    const digits = country === OTHER ? "" : national;
    setCountry(code);
    onChange(code === OTHER ? "" : encode(digits, code));
  };

  const current = PHONE_COUNTRIES.find((c) => c.code === country);
  const auth = variant === "auth";

  const select = (
    <label
      className={cn(
        "relative flex items-center gap-1 shrink-0 select-none",
        auth
          ? cn("auth-field__input w-auto px-3", invalid && "auth-field__input--error")
          : "px-3 text-sm text-stone-600 bg-stone-50 border-r border-stone-200",
        disabled && "opacity-60"
      )}
    >
      <span aria-hidden>{current ? `${current.flag} +${current.code}` : "🌐 +"}</span>
      <ChevronDown size={12} strokeWidth={1.5} className="text-stone-400" aria-hidden />
      <select
        aria-label="Indicatif pays"
        value={country}
        disabled={disabled}
        onChange={(e) => changeCountry(e.target.value)}
        className="absolute inset-0 opacity-0 cursor-pointer"
      >
        {PHONE_COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>{`${c.flag} ${c.name} (+${c.code})`}</option>
        ))}
        <option value={OTHER}>🌐 Autre pays (numéro complet avec +)</option>
      </select>
    </label>
  );

  const input = (
    <input
      id={id}
      type="tel"
      inputMode="tel"
      autoComplete={country === OTHER ? "tel" : "tel-national"}
      placeholder={country === DRC ? "81 234 5678" : country === OTHER ? "+44 7700 900123" : "Numéro"}
      value={national}
      disabled={disabled}
      onChange={(e) => onChange(encode(e.target.value))}
      onBlur={onBlur}
      className={cn(
        auth
          ? cn("auth-field__input flex-1 min-w-0", invalid && "auth-field__input--error")
          : "flex-1 min-w-0 px-3 py-2.5 text-sm text-stone-900 placeholder-stone-300 focus:outline-none bg-transparent",
        inputClassName
      )}
    />
  );

  if (auth) return <div className={cn("flex gap-2 w-full", className)}>{select}{input}</div>;

  return (
    <div className={className}>
      <div className={cn("flex items-stretch border bg-white transition-colors focus-within:border-stone-500",
        invalid ? "border-red-400" : "border-stone-200")}>
        {select}
        {input}
      </div>
    </div>
  );
}
