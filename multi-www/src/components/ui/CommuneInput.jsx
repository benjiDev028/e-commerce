import { useId } from "react";
import { communesFor, isCommuneRequired } from "../../constants/drcCommunes";

/**
 * Champ « Commune » : suggestions selon la ville (liste des communes connues),
 * saisie libre acceptée partout (territoire, secteur, quartier…).
 * Obligatoire à Kinshasa.
 */
export default function CommuneInput({ city, value, onChange, className, labelClassName, label = "Commune", id }) {
  const autoId = useId();
  const inputId = id ?? `commune-${autoId}`;
  const listId = `${inputId}-list`;
  const suggestions = communesFor(city);
  const required = isCommuneRequired(city);

  return (
    <div>
      <label htmlFor={inputId} className={labelClassName}>
        {label} {required ? <span className="text-red-400">*</span> : <span className="text-stone-400 font-normal">(si connue)</span>}
      </label>
      <input
        id={inputId}
        list={suggestions.length ? listId : undefined}
        required={required}
        autoComplete="off"
        className={className}
        placeholder={suggestions[0] ? `ex. ${suggestions.slice(0, 2).join(", ")}` : "ex. Gombe"}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map((c) => <option key={c} value={c} />)}
        </datalist>
      )}
    </div>
  );
}
