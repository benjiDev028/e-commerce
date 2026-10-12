import { useEffect, useRef, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";
import { cn } from "../../utils/cn";

// ─── Chargement Google Maps (singleton) ──────────────────────────────────────

let _mapsReady = false;
let _mapsPromise = null;
let _pacStyleInjected = false;

function injectPacStyle() {
  if (_pacStyleInjected) return;
  _pacStyleInjected = true;
  const style = document.createElement("style");
  style.textContent = ".pac-container { z-index: 9999 !important; font-family: inherit; }";
  document.head.appendChild(style);
}

function loadGoogleMaps() {
  if (_mapsReady) return Promise.resolve();
  if (_mapsPromise) return _mapsPromise;

  const apiKey = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return Promise.reject(new Error("REACT_APP_GOOGLE_MAPS_API_KEY non défini"));
  }

  _mapsPromise = new Promise((resolve, reject) => {
    if (window.google?.maps?.places) {
      _mapsReady = true;
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&language=fr`;
    script.async = true;
    script.defer = true;
    script.onload  = () => { _mapsReady = true; resolve(); };
    script.onerror = () => reject(new Error("Échec du chargement Google Maps"));
    document.head.appendChild(script);
  });

  return _mapsPromise;
}

// ─── Parsing des composants d'adresse Google ──────────────────────────────────

export function parseGooglePlace(place) {
  const get = (...types) => {
    for (const type of types) {
      const comp = place.address_components?.find((c) => c.types.includes(type));
      if (comp) return comp.long_name;
    }
    return "";
  };
  const countryComp = place.address_components?.find((c) => c.types.includes("country"));
  const city = get("locality", "sublocality_level_1", "sublocality", "administrative_area_level_2");
  // Commune : sous-localité (Gombe, Limete…) quand Google la connaît et qu'elle n'est pas la ville
  const rawSub = get("sublocality_level_1", "sublocality");
  // Google renvoie parfois la commune en majuscules (« DIULU ») → « Diulu »
  const sub = rawSub === rawSub.toUpperCase()
    ? rawSub.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase())
    : rawSub;

  return {
    number:       get("street_number"),
    street:       get("route"),
    // En RDC, la localité peut être dans locality, sublocality ou admin_area_level_2
    city,
    commune:      sub && sub !== city ? sub : "",
    province:     get("administrative_area_level_1"),
    postal_code:  get("postal_code"),
    country_code: countryComp?.short_name ?? "CD",
  };
}

// ─── Composant ────────────────────────────────────────────────────────────────

/**
 * Champ de saisie avec autocomplétion Google Places restreinte à la RDC.
 *
 * Props :
 *   value         string                    valeur affichée dans le champ
 *   onChange      (val: string) => void     appelé à chaque frappe
 *   onPlaceSelect (parsed) => void          appelé quand l'utilisateur sélectionne une suggestion
 *                                           parsed = { number, street, city, province, postal_code, country_code }
 *   placeholder   string
 *   id            string
 *   className     string   classes CSS appliquées à l'<input>
 *   inputClassName string  alias de className
 */
export default function AddressAutocompleteInput({
  value,
  onChange,
  onPlaceSelect,
  placeholder = "123 Avenue de la Paix",
  id,
  className,
  inputClassName,
}) {
  const inputRef   = useRef(null);
  const acRef      = useRef(null);
  const listenerRef = useRef(null);
  // Le listener Google est posé une seule fois : il lit les callbacks via ces
  // refs pour toujours appeler les versions du dernier rendu (sinon il garde
  // celles du montage, avec un formulaire encore vide).
  const callbacksRef = useRef({ onChange, onPlaceSelect, value });
  callbacksRef.current = { onChange, onPlaceSelect, value };

  const [loading,     setLoading]     = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    injectPacStyle();
    let cancelled = false;

    setLoading(true);
    loadGoogleMaps()
      .then(() => {
        if (cancelled || !inputRef.current) return;
        setLoading(false);

        acRef.current = new window.google.maps.places.Autocomplete(inputRef.current, {
          componentRestrictions: { country: "cd" },
          types: ["geocode"],
          fields: ["address_components", "formatted_address"],
        });

        listenerRef.current = acRef.current.addListener("place_changed", () => {
          const place = acRef.current.getPlace();
          if (!place?.address_components) return;

          const parsed = parseGooglePlace(place);
          const latest = callbacksRef.current;
          latest.onChange(place.formatted_address ?? latest.value);
          latest.onPlaceSelect?.(parsed);
        });
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
        setUnavailable(true);
      });

    return () => {
      cancelled = true;
      if (listenerRef.current) {
        window.google?.maps?.event?.removeListener(listenerRef.current);
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const inputCls = inputClassName ?? className;

  return (
    <div className="relative">
      <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10">
        {loading
          ? <Loader2  size={14} strokeWidth={1.5} className="text-stone-300 animate-spin" />
          : <MapPin   size={14} strokeWidth={1.5} className="text-stone-300" />
        }
      </div>
      <input
        ref={inputRef}
        id={id}
        type="text"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn("pl-9", inputCls)}
      />
      {unavailable && (
        <p className="text-[11px] text-amber-600 mt-1">
          Autocomplétion non disponible — saisissez l'adresse manuellement.
        </p>
      )}
    </div>
  );
}
