import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Package, CheckCircle, ShoppingBag,
  CreditCard, Smartphone, Shield, Clock, XCircle, Mail,
  ArrowRight, Zap, Truck,
} from "lucide-react";
import Stepper from "../../../components/ui/Stepper";
import AddressAutocompleteInput from "../../../components/ui/AddressAutocompleteInput";
import { useCartQuery } from "../../../hooks/useCart";
import { useAuthStore } from "../../../store/authStore";
import { userApi } from "../../../lib/api/user.api";
import { cartApi } from "../../../lib/api/cart.api";
import { paymentApi } from "../../../lib/api/payment.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { cn } from "../../../utils/cn";
import logoMpesa  from "../../../assets/logo/m-pesa.png";
import logoAirtel from "../../../assets/logo/airtel-money.png";
import logoOrange from "../../../assets/logo/orange-money.png";

const STEPS = ["Adresse", "Paiement", "Confirmation", "Terminé"];

// ─── Validateurs carte ────────────────────────────────────────────────────────

function isValidLuhn(number) {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let isEven = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if (isEven) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    isEven = !isEven;
  }
  return sum % 10 === 0;
}

function isValidExpiry(expiry) {
  const match = expiry.match(/^(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const month = parseInt(match[1], 10);
  const year  = parseInt(match[2], 10) + 2000;
  if (month < 1 || month > 12) return false;
  const expiryDate = new Date(year, month, 1);
  return expiryDate > new Date();
}

// ─── Données pays & opérateurs ───────────────────────────────────────────────

const COUNTRIES = [
  {
    code: "CD",
    flag: "🇨🇩",
    name: "Congo-Kinshasa",
    prefix: "+243",
    available: true,
    operators: ["mpesa", "airtel", "orange"],
  },
  { code: "CG", flag: "🇨🇬", name: "Congo-Brazzaville", prefix: "+242", available: false, operators: [] },
  { code: "CM", flag: "🇨🇲", name: "Cameroun",           prefix: "+237", available: false, operators: [] },
  { code: "SN", flag: "🇸🇳", name: "Sénégal",            prefix: "+221", available: false, operators: [] },
  { code: "CI", flag: "🇨🇮", name: "Côte d'Ivoire",      prefix: "+225", available: false, operators: [] },
  { code: "KE", flag: "🇰🇪", name: "Kenya",              prefix: "+254", available: false, operators: [] },
  { code: "GH", flag: "\uD83C\uDDEC\uD83C\uDDED", name: "Ghana",   prefix: "+233", available: false, operators: [] },
  { code: "NG", flag: "🇳🇬", name: "Nigeria",            prefix: "+234", available: false, operators: [] },
];

const OPERATORS_MAP = {
  mpesa:  { id: "mpesa",  name: "M-Pesa",      logo: logoMpesa  },
  airtel: { id: "airtel", name: "Airtel Money", logo: logoAirtel },
  orange: { id: "orange", name: "Orange Money", logo: logoOrange },
};

// ─── Logo helpers ─────────────────────────────────────────────────────────────

function OperatorLogo({ op, size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-16 h-11";
  return (
    <div className={cn("rounded border border-stone-100 bg-white flex items-center justify-center shrink-0 overflow-hidden", cls)}>
      <img src={op.logo} alt={op.name} className="w-full h-full object-contain p-0.5" />
    </div>
  );
}

function MaishaPayBadge() {
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
      <Shield size={10} strokeWidth={1.5} />
      Propulsé par MaishaPay
    </div>
  );
}

function VisaLogo({ size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-14 h-9";
  return (
    <div
      className={cn("rounded border border-stone-200 flex items-center justify-center font-bold italic tracking-widest text-white", cls)}
      style={{ background: "#1A1F71", fontSize: size === "sm" ? "9px" : "14px" }}
    >
      VISA
    </div>
  );
}

function MastercardLogo({ size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-14 h-9";
  const svgW = size === "sm" ? 26 : 36;
  return (
    <div className={cn("rounded border border-stone-200 flex items-center justify-center bg-white", cls)}>
      <svg width={svgW} height={Math.round(svgW * 0.65)} viewBox="0 0 46 30">
        <circle cx="17" cy="15" r="11" fill="#EB001B" />
        <circle cx="29" cy="15" r="11" fill="#F79E1B" opacity="0.9" />
      </svg>
    </div>
  );
}

// ─── Overlay attente PIN MaishaPay ────────────────────────────────────────────

function PinWaitingOverlay({ phone, prefix, operatorId }) {
  const op = OPERATORS_MAP[operatorId];
  const [isLate, setIsLate] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const late   = setTimeout(() => setIsLate(true), 130_000);
    const ticker = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => { clearTimeout(late); clearInterval(ticker); };
  }, []);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <div className="absolute inset-0 bg-white/97 flex flex-col items-center justify-center z-20 p-8 backdrop-blur-sm">
      <div className="w-12 h-12 border-2 border-stone-100 border-t-stone-800 rounded-full animate-spin mb-6" />
      {op && (
        <div className="mb-4">
          <OperatorLogo op={op} />
        </div>
      )}
      <h3 className="text-sm font-semibold text-stone-900 mb-2 text-center">
        Notification envoyée sur votre téléphone
      </h3>
      <p className="text-xs text-stone-500 text-center mb-1">
        Entrez votre code PIN {op?.name ?? "Mobile Money"} pour valider le paiement
      </p>
      <p className="text-xs font-mono text-stone-700 mt-2 bg-stone-50 border border-stone-200 px-3 py-1.5">
        {prefix}{phone}
      </p>

      {/* Timer */}
      <div className="flex items-center gap-1.5 text-[11px] text-stone-400 mt-5 font-mono">
        <Clock size={11} strokeWidth={1.5} />
        <span className={elapsed >= 90 ? "text-amber-500" : ""}>{mm}:{ss}</span>
        <span className="text-stone-300">/ 2:00</span>
      </div>

      {isLate && (
        <div className="mt-4 bg-amber-50 border border-amber-200 px-4 py-2.5 max-w-xs text-center">
          <p className="text-[11px] text-amber-800 font-medium">La connexion prend du temps</p>
          <p className="text-[10px] text-amber-700 mt-0.5">
            Si vous avez saisi votre PIN, attendez encore quelques secondes.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Guest — Formulaire coordonnées ──────────────────────────────────────────

function GuestAddressForm({ info, onChange, onSubmit }) {
  const [touched, setTouched] = useState({});

  const touch = (key) => setTouched((t) => ({ ...t, [key]: true }));

  const errors = {
    first_name: !info.first_name.trim() ? "Prénom requis" : null,
    last_name:  !info.last_name.trim()  ? "Nom requis"    : null,
    email:      !info.email.includes("@") ? "Email invalide" : null,
    street:     !info.street.trim()     ? "Adresse requise" : null,
    city:       !info.city.trim()       ? "Ville requise"   : null,
  };

  const isValid = Object.values(errors).every((e) => e === null);

  const field = (key, label, placeholder, type = "text") => {
    const hasError = touched[key] && errors[key];
    return (
      <div>
        <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
          {label}
        </label>
        <input
          type={type}
          placeholder={placeholder}
          value={info[key]}
          onChange={(e) => onChange({ ...info, [key]: e.target.value })}
          onBlur={() => touch(key)}
          className={cn(
            "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300",
            hasError ? "border-red-400 focus:border-red-500" : "border-stone-200 focus:border-stone-400"
          )}
        />
        {hasError && (
          <p className="text-[11px] text-red-500 mt-1">{errors[key]}</p>
        )}
      </div>
    );
  };

  const handleSubmit = () => {
    setTouched({ first_name: true, last_name: true, email: true, street: true, city: true });
    if (isValid) onSubmit();
  };

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-medium text-stone-900">Vos coordonnées</h2>
      <div className="grid grid-cols-2 gap-3">
        {field("first_name", "Prénom *", "Jean")}
        {field("last_name", "Nom *", "Dupont")}
      </div>
      {field("email", "Email *", "jean@exemple.com", "email")}

      <div className="border-t border-stone-100 pt-4 space-y-3">
        <h2 className="text-sm font-medium text-stone-900">Adresse de livraison</h2>

        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
            Adresse *
          </label>
          <AddressAutocompleteInput
            value={info.street}
            onChange={(val) => onChange({ ...info, street: val })}
            onPlaceSelect={(parsed) => {
              onChange({
                ...info,
                street:      [parsed.number, parsed.street].filter(Boolean).join(" ") || info.street,
                city:        parsed.city        || info.city,
                province:    parsed.province    || info.province,
                postal_code: parsed.postal_code || info.postal_code,
              });
              touch("street");
              if (parsed.city) touch("city");
            }}
            placeholder="123 Avenue de la Paix"
            inputClassName={cn(
              "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300",
              touched.street && errors.street
                ? "border-red-400 focus:border-red-500"
                : "border-stone-200 focus:border-stone-400"
            )}
          />
          {touched.street && errors.street && (
            <p className="text-[11px] text-red-500 mt-1">{errors.street}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {field("city", "Ville *", "Kinshasa")}
          {field("postal_code", "Code postal", "00243")}
        </div>
        {field("province", "Province", "Kinshasa")}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={handleSubmit}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors flex items-center gap-1.5"
        >
          Continuer <ArrowRight size={12} strokeWidth={2.5} />
        </button>
        <Link to={ROUTES.CART} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Retour au panier
        </Link>
      </div>
    </div>
  );
}

// ─── Inline address form (utilisateur connecté sans adresse) ─────────────────

function InlineAddressForm({ onSelect, onNext }) {
  const [info, setInfo]     = useState({ street: "", city: "", postal_code: "", province: "" });
  const [touched, setTouched] = useState({});

  const errors = {
    street: !info.street.trim() ? "Adresse requise" : null,
    city:   !info.city.trim()   ? "Ville requise"   : null,
  };
  const isValid = !errors.street && !errors.city;

  const touch = (key) => setTouched((t) => ({ ...t, [key]: true }));

  const handleSubmit = () => {
    setTouched({ street: true, city: true });
    if (isValid) {
      onSelect({ street: info.street, city: info.city, postal_code: info.postal_code, province: info.province });
      onNext();
    }
  };

  return (
    <div className="space-y-3 pt-1">
      <div>
        <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
          Adresse *
        </label>
        <AddressAutocompleteInput
          value={info.street}
          onChange={(val) => setInfo((i) => ({ ...i, street: val }))}
          onPlaceSelect={(parsed) => {
            setInfo((i) => ({
              ...i,
              street:      [parsed.number, parsed.street].filter(Boolean).join(" ") || i.street,
              city:        parsed.city        || i.city,
              province:    parsed.province    || i.province,
              postal_code: parsed.postal_code || i.postal_code,
            }));
            touch("street");
            if (parsed.city) touch("city");
          }}
          placeholder="123 Avenue de la Paix"
          inputClassName={cn(
            "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300",
            touched.street && errors.street
              ? "border-red-400 focus:border-red-500"
              : "border-stone-200 focus:border-stone-400"
          )}
        />
        {touched.street && errors.street && (
          <p className="text-[11px] text-red-500 mt-1">{errors.street}</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">Ville *</label>
          <input
            type="text"
            placeholder="Kinshasa"
            value={info.city}
            onChange={(e) => setInfo((i) => ({ ...i, city: e.target.value }))}
            onBlur={() => touch("city")}
            className={cn(
              "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300",
              touched.city && errors.city ? "border-red-400" : "border-stone-200 focus:border-stone-400"
            )}
          />
          {touched.city && errors.city && (
            <p className="text-[11px] text-red-500 mt-1">{errors.city}</p>
          )}
        </div>
        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">Code postal</label>
          <input
            type="text"
            placeholder="00243"
            value={info.postal_code}
            onChange={(e) => setInfo((i) => ({ ...i, postal_code: e.target.value }))}
            className="w-full border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-400 placeholder-stone-300"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">Province</label>
        <input
          type="text"
          placeholder="Kinshasa"
          value={info.province}
          onChange={(e) => setInfo((i) => ({ ...i, province: e.target.value }))}
          className="w-full border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-400 placeholder-stone-300"
        />
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={handleSubmit}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors flex items-center gap-1.5"
        >
          Continuer <ArrowRight size={12} strokeWidth={2.5} />
        </button>
        <Link to={ROUTES.ACCOUNT_ADDRESSES} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          Gérer mes adresses
        </Link>
      </div>
    </div>
  );
}

// ─── Step 0 — Sélection d'adresse ────────────────────────────────────────────

function AddressStep({ userId, selected, onSelect, onNext, isGuest, guestInfo, onGuestInfoChange }) {
  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ["addresses", userId],
    queryFn: () => userApi.getAddresses(userId),
    enabled: !!userId && !isGuest,
  });

  if (isGuest) {
    return (
      <GuestAddressForm
        info={guestInfo}
        onChange={onGuestInfoChange}
        onSubmit={() => {
          onSelect({
            label: `${guestInfo.first_name} ${guestInfo.last_name}`,
            street: guestInfo.street,
            city: guestInfo.city,
            postal_code: guestInfo.postal_code,
            province: guestInfo.province || "",
          });
          onNext();
        }}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-3 animate-pulse">
        {[1, 2].map((k) => <div key={k} className="h-20 bg-stone-100" />)}
      </div>
    );
  }

  if (addresses.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="text-sm font-medium text-stone-900">Adresse de livraison</h2>
        <p className="text-[11px] text-stone-400">
          Aucune adresse enregistrée. Saisissez votre adresse ci-dessous.
        </p>
        <InlineAddressForm onSelect={onSelect} onNext={onNext} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-medium text-stone-900">Choisir une adresse de livraison</h2>
      <div className="space-y-3">
        {addresses.map((addr) => (
          <button
            key={addr.id}
            onClick={() => onSelect(addr)}
            className={cn(
              "w-full text-left border p-4 transition-colors",
              selected?.id === addr.id
                ? "border-accent-500 bg-accent-50"
                : "border-stone-200 hover:border-stone-400"
            )}
          >
            <div className="flex items-start justify-between">
              <div>
                {addr.label && (
                  <p className="text-xs font-medium text-stone-900 mb-1">{addr.label}</p>
                )}
                <p className="text-xs text-stone-600">{addr.number} {addr.street}</p>
                <p className="text-xs text-stone-500">{addr.postal_code} {addr.city}, {addr.province}</p>
              </div>
              {selected?.id === addr.id && (
                <CheckCircle size={16} strokeWidth={1.5} className="text-accent-500 shrink-0 mt-0.5" />
              )}
            </div>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={onNext}
          disabled={!selected}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          Continuer <ArrowRight size={12} strokeWidth={2.5} />
        </button>
        <Link to={ROUTES.CART} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Retour au panier
        </Link>
      </div>
    </div>
  );
}

// ─── Step 1 — Paiement ────────────────────────────────────────────────────────

function PaymentStep({ payment, onChange, onNext, onBack, customerEmail }) {
  const [tab, setTab] = useState(payment.type ?? "mobile_money");
  const [touched, setTouched] = useState({});
  const [showOtherCountries, setShowOtherCountries] = useState(false);

  const selectedCountry = COUNTRIES.find((c) => c.code === payment.country) ?? COUNTRIES[0];
  const selectedOp = OPERATORS_MAP[payment.operator];

  const handleTabChange = (type) => {
    setTab(type);
    setTouched({});
    onChange({ ...payment, type, operator: null, cardType: type === "card" ? "visa" : null });
  };

  const handleCountryChange = (country) => {
    if (!country.available) return;
    onChange({
      ...payment,
      country:  country.code,
      prefix:   country.prefix,
      operator: null,
      phone:    "",
    });
  };

  const formatCardNumber = (v) =>
    v.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");

  const formatExpiry = (v) => {
    const d = v.replace(/\D/g, "").slice(0, 4);
    return d.length >= 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
  };

  const cardErrors = {
    cardNumber: payment.cardNumber && !isValidLuhn(payment.cardNumber)
      ? "Numéro de carte invalide" : null,
    cardExpiry: payment.cardExpiry.length === 5 && !isValidExpiry(payment.cardExpiry)
      ? "Date expirée ou invalide" : null,
    cardCvv: payment.cardCvv.length > 0 && payment.cardCvv.length < 3
      ? "CVV invalide (3 chiffres minimum)" : null,
  };

  const cardValid =
    payment.cardHolder.trim().length > 0 &&
    isValidLuhn(payment.cardNumber) &&
    isValidExpiry(payment.cardExpiry) &&
    payment.cardCvv.length >= 3;

  const isPayOnDelivery = payment.payment_timing === "PAY_ON_DELIVERY";

  const canContinue = isPayOnDelivery || (
    tab === "mobile_money"
      ? !!(payment.operator && payment.phone.length >= 8)
      : cardValid
  );

  return (
    <div className="space-y-6">
      <h2 className="text-sm font-medium text-stone-900">Mode de paiement</h2>

      {/* ── Quand payer ? ── */}
      <div>
        <p className="text-[11px] font-medium text-stone-500 uppercase tracking-wider mb-2">
          Quand souhaitez-vous payer ?
        </p>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              id:   "PAY_NOW",
              Icon: Zap,
              label: "Maintenant",
              desc:  "Paiement immédiat par mobile money",
              // Paiement carte immédiat indisponible (F1) : on grise le toggle
              // si l'onglet carte est actif (résidu d'état — l'onglet est disabled),
              // et le guard handleConfirm bloque quoi qu'il arrive.
              disabled: tab === "card",
            },
            {
              id:   "PAY_ON_DELIVERY",
              Icon: Truck,
              label: "À la livraison",
              desc:  "Lien de paiement envoyé par email, valable 7 jours",
            },
          ].map(({ id, label, desc, Icon, disabled }) => (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...payment, payment_timing: id })}
              className={cn(
                "flex flex-col items-start gap-1.5 border-2 p-3.5 text-left transition-all",
                disabled
                  ? "border-stone-100 opacity-50 cursor-not-allowed"
                  : payment.payment_timing === id
                    ? "border-accent-500 bg-accent-50"
                    : "border-stone-200 hover:border-stone-300"
              )}
            >
              <div className="flex items-center gap-2">
                <Icon
                  size={13}
                  strokeWidth={1.5}
                  className={payment.payment_timing === id ? "text-accent-600" : "text-stone-400"}
                />
                <span className={cn(
                  "text-xs font-semibold",
                  payment.payment_timing === id ? "text-accent-700" : "text-stone-700"
                )}>
                  {label}
                </span>
              </div>
              <p className={cn(
                "text-[10px] leading-relaxed",
                payment.payment_timing === id ? "text-accent-600/80" : "text-stone-400"
              )}>
                {desc}
              </p>
            </button>
          ))}
        </div>

        {isPayOnDelivery && (
          <div className="mt-3 border border-blue-100 bg-blue-50 px-4 py-3 space-y-1.5">
            <div className="flex items-center gap-2">
              <Mail size={13} strokeWidth={1.5} className="text-blue-500 shrink-0" />
              <p className="text-[11px] font-medium text-blue-800">
                Lien de paiement envoyé par email
              </p>
            </div>
            <p className="text-[11px] text-blue-700 leading-relaxed pl-5">
              Après confirmation de votre commande, vous recevrez un lien MaishaPay pour payer en ligne
              (mobile money ou carte). Valable 7 jours.
            </p>
            {customerEmail && (
              <p className="text-[11px] text-blue-600 pl-5 font-mono mt-0.5">
                → {customerEmail}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── Onglets Mobile Money / Carte — masqués pour PAY_ON_DELIVERY ── */}
      {!isPayOnDelivery && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "mobile_money", label: "Mobile Money", Icon: Smartphone },
              {
                id: "card",
                label: "Carte bancaire",
                Icon: CreditCard,
                disabled: true,
              },
            ].map(({ id, label, Icon, disabled }) => (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => handleTabChange(id)}
                className={cn(
                  "flex items-center justify-center gap-2 border-2 py-3.5 text-xs font-medium transition-all",
                  disabled
                    ? "border-stone-100 text-stone-300 cursor-not-allowed"
                    : tab === id
                      ? "border-accent-500 bg-accent-50 text-accent-700"
                      : "border-stone-200 text-stone-500 hover:border-stone-300"
                )}
              >
                <Icon size={14} strokeWidth={1.5} />
                {label}
                {disabled && (
                  <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[9px] font-semibold text-stone-400">
                    Bientôt
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* ── Mobile Money ── */}
          {tab === "mobile_money" && (
            <div className="space-y-6">

              {/* Pays disponible mis en évidence */}
              <div>
                <p className="text-[11px] font-medium text-stone-500 uppercase tracking-wider mb-3">
                  Sélectionnez votre pays
                </p>
                <button
                  onClick={() => handleCountryChange(COUNTRIES[0])}
                  className={cn(
                    "w-full flex items-center gap-3 border-2 p-3.5 transition-all text-left",
                    payment.country === "CD"
                      ? "border-accent-500 bg-accent-50/50"
                      : "border-stone-200 hover:border-stone-300"
                  )}
                >
                  <span className="text-2xl leading-none">🇨🇩</span>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-stone-900">Congo-Kinshasa</p>
                    <p className="text-[10px] text-stone-400 mt-0.5">+243</p>
                  </div>
                  {payment.country === "CD" && (
                    <CheckCircle size={16} strokeWidth={1.5} className="text-accent-500 shrink-0" />
                  )}
                </button>

                {/* Autres pays — collapsable */}
                <button
                  onClick={() => setShowOtherCountries((v) => !v)}
                  className="mt-2 flex items-center gap-1.5 text-[10px] text-stone-400 hover:text-stone-600 transition-colors py-1 select-none"
                >
                  <span className={cn("inline-block transition-transform", showOtherCountries && "rotate-90")}>
                    ▶
                  </span>
                  Autres pays (bientôt disponibles)
                </button>
                {showOtherCountries && (
                  <div className="grid grid-cols-4 gap-1.5 mt-2 opacity-40 pointer-events-none select-none">
                    {COUNTRIES.slice(1).map((country) => (
                      <div
                        key={country.code}
                        className="border border-stone-100 p-2 flex flex-col items-center gap-1 text-center"
                      >
                        <span className="text-lg leading-none">{country.flag}</span>
                        <p className="text-[8px] text-stone-500 leading-tight">{country.name}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Opérateurs */}
              {selectedCountry.available && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                      Choisir votre opérateur
                    </p>
                    <MaishaPayBadge />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {selectedCountry.operators.map((opId) => {
                      const op = OPERATORS_MAP[opId];
                      if (!op) return null;
                      return (
                        <button
                          key={op.id}
                          onClick={() => onChange({ ...payment, type: "mobile_money", operator: op.id })}
                          className={cn(
                            "relative border-2 p-3 flex flex-col items-center gap-2 transition-all text-center",
                            payment.operator === op.id
                              ? "border-accent-500 bg-accent-50/50"
                              : "border-stone-100 hover:border-stone-300"
                          )}
                        >
                          <OperatorLogo op={op} />
                          <p className="text-[10px] font-semibold text-stone-900 leading-tight">{op.name}</p>
                          {payment.operator === op.id && (
                            <div className="absolute top-1.5 right-1.5">
                              <CheckCircle size={12} strokeWidth={1.5} className="text-accent-500" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Numéro de téléphone */}
              {payment.operator && (
                <div className="space-y-3 border-t border-stone-100 pt-5">
                  <p className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                    Numéro de téléphone
                  </p>
                  <div className="flex gap-2">
                    <div className="flex items-center border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs text-stone-700 shrink-0 gap-1.5">
                      <span>{selectedCountry.flag}</span>
                      <span className="font-mono">{selectedCountry.prefix}</span>
                    </div>
                    <input
                      type="tel"
                      placeholder="8XX XXX XXX"
                      value={payment.phone}
                      onChange={(e) =>
                        onChange({ ...payment, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
                      }
                      className="flex-1 border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-400 placeholder-stone-300"
                    />
                  </div>
                  {selectedOp && payment.phone.length > 0 && (
                    <div className="flex items-center gap-3 p-3 bg-stone-50 border border-stone-100">
                      <OperatorLogo op={selectedOp} size="sm" />
                      <div>
                        <p className="text-xs font-medium text-stone-900">{selectedOp.name}</p>
                        <p className="text-[10px] text-stone-400 mt-0.5">
                          Vous recevrez une notification push pour valider le paiement
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Carte bancaire ── */}
          {tab === "card" && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 flex-wrap">
                {[
                  { id: "visa",       Logo: VisaLogo },
                  { id: "mastercard", Logo: MastercardLogo },
                ].map(({ id, Logo }) => (
                  <button
                    key={id}
                    onClick={() => onChange({ ...payment, type: "card", cardType: id })}
                    className={cn(
                      "transition-all rounded",
                      payment.cardType === id
                        ? "ring-2 ring-accent-500 ring-offset-2"
                        : "opacity-50 hover:opacity-80"
                    )}
                  >
                    <Logo />
                  </button>
                ))}
                <span className="ml-auto flex items-center gap-1 text-[10px] text-stone-400">
                  <Shield size={10} strokeWidth={1.5} /> SSL sécurisé
                </span>
              </div>

              {/* Carte indisponible — pas de gateway, pas de faux débit */}
              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 px-3 py-2.5">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                <p className="text-[11px] text-amber-700">
                  Paiement par carte indisponible pour le moment — utilisez Mobile Money ou le
                  paiement à la livraison.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
                  Nom sur la carte
                </label>
                <input
                  type="text"
                  placeholder="JEAN DUPONT"
                  value={payment.cardHolder}
                  onChange={(e) => onChange({ ...payment, cardHolder: e.target.value.toUpperCase() })}
                  className="w-full border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-400 placeholder-stone-300 uppercase tracking-widest"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
                  Numéro de carte
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="1234 5678 9012 3456"
                    value={payment.cardNumber}
                    onChange={(e) =>
                      onChange({ ...payment, cardNumber: formatCardNumber(e.target.value) })
                    }
                    onBlur={() => setTouched((t) => ({ ...t, cardNumber: true }))}
                    className={cn(
                      "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300 pr-16 tracking-widest",
                      touched.cardNumber && cardErrors.cardNumber
                        ? "border-red-400 focus:border-red-500"
                        : "border-stone-200 focus:border-stone-400"
                    )}
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    {payment.cardType === "visa" ? <VisaLogo size="sm" /> : <MastercardLogo size="sm" />}
                  </div>
                </div>
                {touched.cardNumber && cardErrors.cardNumber && (
                  <p className="text-[11px] text-red-500 mt-1">{cardErrors.cardNumber}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
                    Expiration
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="MM/AA"
                    value={payment.cardExpiry}
                    onChange={(e) =>
                      onChange({ ...payment, cardExpiry: formatExpiry(e.target.value) })
                    }
                    onBlur={() => setTouched((t) => ({ ...t, cardExpiry: true }))}
                    className={cn(
                      "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300 tracking-widest",
                      touched.cardExpiry && cardErrors.cardExpiry
                        ? "border-red-400 focus:border-red-500"
                        : "border-stone-200 focus:border-stone-400"
                    )}
                  />
                  {touched.cardExpiry && cardErrors.cardExpiry && (
                    <p className="text-[11px] text-red-500 mt-1">{cardErrors.cardExpiry}</p>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
                    CVV
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="123"
                    value={payment.cardCvv}
                    onChange={(e) =>
                      onChange({ ...payment, cardCvv: e.target.value.replace(/\D/g, "").slice(0, 4) })
                    }
                    onBlur={() => setTouched((t) => ({ ...t, cardCvv: true }))}
                    className={cn(
                      "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300",
                      touched.cardCvv && cardErrors.cardCvv
                        ? "border-red-400 focus:border-red-500"
                        : "border-stone-200 focus:border-stone-400"
                    )}
                  />
                  {touched.cardCvv && cardErrors.cardCvv && (
                    <p className="text-[11px] text-red-500 mt-1">{cardErrors.cardCvv}</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <div className="flex items-center gap-3 pt-2 border-t border-stone-100">
        <button
          onClick={onNext}
          disabled={!canContinue}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          Continuer <ArrowRight size={12} strokeWidth={2.5} />
        </button>
        <button onClick={onBack} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Retour
        </button>
      </div>
    </div>
  );
}

// ─── Step 2 — Récap & confirmation ───────────────────────────────────────────

function ConfirmStep({ address, flatItems, total, currency, payment, onBack, onConfirm, isProcessing, hasOutOfStock }) {
  const op = OPERATORS_MAP[payment.operator];
  const maskedCard = payment.cardNumber
    ? `•••• •••• •••• ${payment.cardNumber.replace(/\s/g, "").slice(-4)}`
    : "••••";
  const isPayNowMobile = payment.payment_timing === "PAY_NOW" && payment.type === "mobile_money";

  return (
    <div className="space-y-6">
      {/* Articles */}
      <div>
        <h2 className="text-sm font-medium text-stone-900 mb-3">
          Récapitulatif ({flatItems.length} article{flatItems.length > 1 ? "s" : ""})
        </h2>
        <div className="border border-stone-100 divide-y divide-stone-50">
          {flatItems.map((item) => (
            <div key={item.id} className="flex items-center gap-4 px-4 py-3">
              <div className="w-10 h-10 bg-stone-100 shrink-0 overflow-hidden">
                {item.image_snapshot ? (
                  <img src={resolveImageUrl(item.image_snapshot)} alt={item.title_snapshot} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={14} strokeWidth={1} className="text-stone-300" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-stone-900 truncate">{item.title_snapshot}</p>
                <p className="text-xs text-stone-400">Qté : {item.qty}</p>
              </div>
              <p className="text-xs font-medium text-stone-900 shrink-0">
                {formatPrice(item.subtotal, item.currency ?? currency)}
              </p>
            </div>
          ))}
          <div className="flex justify-between items-center px-4 py-3 bg-stone-50">
            <span className="text-xs font-medium text-stone-700">Total</span>
            <span className="text-sm font-semibold text-stone-900">{formatPrice(total, currency)}</span>
          </div>
        </div>
      </div>

      {/* Mode de paiement */}
      <div>
        <h2 className="text-sm font-medium text-stone-900 mb-3">Mode de paiement</h2>
        <div className="border border-stone-100 p-4 space-y-3">
          {payment.payment_timing === "PAY_ON_DELIVERY" ? (
            <div className="flex items-start gap-3">
              <Mail size={16} strokeWidth={1.5} className="text-blue-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-stone-900">Lien de paiement MaishaPay</p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Envoyé par email après confirmation — mobile money ou carte, valable 7 jours
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {payment.type === "mobile_money" && op ? (
                <>
                  <OperatorLogo op={op} size="sm" />
                  <div>
                    <p className="text-xs font-medium text-stone-900">{op.name}</p>
                    <p className="text-xs text-stone-500 font-mono">{payment.prefix} {payment.phone}</p>
                  </div>
                </>
              ) : payment.type === "card" ? (
                <>
                  {payment.cardType === "visa" ? <VisaLogo size="sm" /> : <MastercardLogo size="sm" />}
                  <div>
                    <p className="text-xs font-medium text-stone-900 capitalize">{payment.cardType}</p>
                    <p className="text-xs text-stone-500 tracking-widest">{maskedCard}</p>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {isPayNowMobile && (
            <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 px-3 py-2.5 mt-2">
              <Smartphone size={13} strokeWidth={1.5} className="text-blue-500 mt-0.5 shrink-0" />
              <p className="text-[11px] text-blue-700">
                Une notification push sera envoyée sur votre téléphone. Vous devrez entrer votre code PIN pour confirmer.
              </p>
            </div>
          )}

          <div className="flex justify-end">
            <MaishaPayBadge />
          </div>
        </div>
      </div>

      {/* Adresse */}
      <div>
        <h2 className="text-sm font-medium text-stone-900 mb-3">Livraison à</h2>
        <div className="border border-stone-100 p-4 text-xs text-stone-600">
          {address.label && <p className="font-medium text-stone-900 mb-1">{address.label}</p>}
          <p>{address.number} {address.street}</p>
          <p>{address.postal_code} {address.city}, {address.province}</p>
        </div>
      </div>

      {hasOutOfStock && (
        <div className="bg-red-50 border border-red-100 px-4 py-3 text-[11px] text-red-700 leading-relaxed">
          Certains articles ne sont plus disponibles en quantité suffisante.{" "}
          <a href="/cart" className="underline font-medium">Retournez au panier</a> pour les retirer avant de commander.
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={onConfirm}
          disabled={isProcessing || hasOutOfStock}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {isProcessing && (
            <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          )}
          {isProcessing ? "Traitement…" : "Passer la commande"}
        </button>
        <button
          onClick={onBack}
          disabled={isProcessing}
          className="text-xs text-stone-400 hover:text-stone-900 transition-colors disabled:opacity-40"
        >
          ← Modifier le paiement
        </button>
      </div>
    </div>
  );
}

// ─── Step 3 — Résultat ───────────────────────────────────────────────────────

function SuccessStep({ orderId, orderCodes = {}, payment, paymentStatus, isGuest }) {
  const op = OPERATORS_MAP[payment?.operator];

  const isPaid       = paymentStatus === "PAID";
  const isPending    = paymentStatus === "PENDING";
  const isFailed     = paymentStatus === "FAILED";
  const isOnDelivery = paymentStatus === "PAY_ON_DELIVERY" || payment?.payment_timing === "PAY_ON_DELIVERY";

  if (isFailed) {
    return (
      <div className="text-center py-10">
        <div className="w-14 h-14 flex items-center justify-center mx-auto mb-5 bg-red-50">
          <XCircle size={28} strokeWidth={1.5} className="text-red-500" />
        </div>
        <h2 className="text-lg font-light text-stone-900 tracking-wide mb-2">
          Paiement refusé
        </h2>
        <p className="text-xs text-stone-500 mb-1">
          Votre commande a été créée mais le paiement n'a pas abouti.
        </p>
        {orderId && (
          <div className="flex flex-wrap justify-center gap-1.5 mb-4">
            {(Array.isArray(orderId) ? orderId : [orderId]).map((id) => (
              <span key={id} className="text-xs text-stone-400 font-mono">
                #{orderCodes[id] ?? (typeof id === "string" ? id.slice(-8).toUpperCase() : id)}
              </span>
            ))}
          </div>
        )}
        <div className="mx-auto max-w-xs bg-red-50 border border-red-100 px-4 py-3 mb-6 text-left">
          <p className="text-[11px] text-red-800 font-medium mb-1.5">Que faire ?</p>
          <ul className="text-[10px] text-red-700 space-y-1 list-disc list-inside leading-relaxed">
            <li>Vérifiez votre numéro et le solde de votre compte</li>
            <li>Retrouvez votre commande dans "Mes commandes"</li>
            <li>Contactez le support si le problème persiste</li>
          </ul>
        </div>
        <div className="flex items-center justify-center gap-3">
          {!isGuest && (
            <Link
              to={ROUTES.ACCOUNT_ORDERS}
              className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
            >
              Mes commandes
            </Link>
          )}
          <Link to={ROUTES.HOME} className="text-xs text-stone-500 hover:text-stone-900 transition-colors">
            Accueil
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="text-center py-10">
      <div className={cn(
        "w-14 h-14 flex items-center justify-center mx-auto mb-5",
        isPending ? "bg-amber-50" : "bg-green-50"
      )}>
        <CheckCircle
          size={28}
          strokeWidth={1.5}
          className={isPending ? "text-amber-500" : "text-green-600"}
        />
      </div>

      <h2 className="text-lg font-light text-stone-900 tracking-wide mb-2">
        {isPending ? "Commande soumise" : "Commande confirmée !"}
      </h2>
      <p className="text-xs text-stone-500 mb-1">
        {isPending
          ? "Votre commande est enregistrée. Le paiement est en cours de confirmation."
          : isOnDelivery
          ? "Merci pour votre commande. Un lien de paiement MaishaPay vous a été envoyé par email."
          : "Merci pour votre achat. Vous allez recevoir un email de confirmation."}
      </p>

      {orderId && (
        <div className="flex flex-wrap justify-center gap-1.5 mb-4">
          {(Array.isArray(orderId) ? orderId : [orderId]).map((id) => (
            <span key={id} className="text-xs text-stone-400 font-mono">
              #{orderCodes[id] ?? (typeof id === "string" ? id.slice(-8).toUpperCase() : id)}
            </span>
          ))}
        </div>
      )}

      {payment?.type === "mobile_money" && op && (
        <div className={cn(
          "inline-flex items-center gap-2 border px-4 py-2 mb-3",
          isPaid    ? "bg-green-50 border-green-100"
          : isPending ? "bg-amber-50 border-amber-100"
          : "bg-stone-50 border-stone-100"
        )}>
          <OperatorLogo op={op} size="sm" />
          <div className="text-left">
            <p className="text-xs text-stone-600">
              {op.name} · {payment.prefix} {payment.phone}
            </p>
            {isPaid && (
              <p className="text-[10px] text-green-600 font-medium">Paiement confirmé ✓</p>
            )}
            {isPending && (
              <p className="text-[10px] text-amber-600 font-medium">En attente de confirmation</p>
            )}
            {isOnDelivery && (
              <p className="text-[10px] text-stone-400">Paiement à la livraison</p>
            )}
          </div>
        </div>
      )}

      {isOnDelivery && (
        <div className="mx-auto max-w-xs bg-blue-50 border border-blue-100 px-4 py-3 mb-4 text-left">
          <p className="text-[11px] text-blue-800 font-medium mb-1">Lien de paiement envoyé</p>
          <p className="text-[10px] text-blue-700 leading-relaxed">
            Consultez votre boîte email pour retrouver le lien de paiement MaishaPay. Il est valable 7 jours.
          </p>
        </div>
      )}

      {isPending && (
        <div className="mx-auto max-w-xs bg-amber-50 border border-amber-200 px-4 py-3 mb-4 text-left">
          <p className="text-[11px] text-amber-800 font-medium mb-1">Transaction en attente</p>
          <p className="text-[10px] text-amber-700 leading-relaxed">
            Si vous avez été débité mais la transaction n'est pas confirmée, conservez votre preuve de débit et contactez-nous.
          </p>
        </div>
      )}

      {payment?.type === "card" && (
        <div className="inline-flex items-center gap-2 bg-stone-50 border border-stone-100 px-4 py-2 mb-6">
          {payment.cardType === "visa" ? <VisaLogo size="sm" /> : <MastercardLogo size="sm" />}
          <p className="text-xs text-stone-600 capitalize">{payment.cardType} (démonstration)</p>
        </div>
      )}

      <div className="flex items-center justify-center gap-3 mt-4">
        {isGuest ? (
          <Link
            to={ROUTES.REGISTER}
            className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
          >
            Créer un compte
          </Link>
        ) : (
          <Link
            to={ROUTES.ACCOUNT_ORDERS}
            className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
          >
            Mes commandes
          </Link>
        )}
        <Link to={ROUTES.HOME} className="text-xs text-stone-500 hover:text-stone-900 transition-colors">
          Continuer mes achats
        </Link>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { data: cart, isLoading, isError, error } = useCartQuery();
  const user = useAuthStore((s) => s.user);
  const isGuest = !user && location.state?.isGuest;

  const [step, setStep] = useState(0);
  const [address, setAddress] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [orderCodes, setOrderCodes] = useState({});
  const [paymentStatus, setPaymentStatus] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [guestInfo, setGuestInfo] = useState({
    first_name: "", last_name: "", email: "",
    street: "", city: "", postal_code: "", province: "",
  });

  const [payment, setPayment] = useState({
    type:           "mobile_money",
    country:        "CD",
    prefix:         "+243",
    operator:       null,
    phone:          "",
    cardHolder:     "",
    cardNumber:     "",
    cardExpiry:     "",
    cardCvv:        "",
    cardType:       "visa",
    payment_timing: "PAY_ON_DELIVERY",
  });

  const flatItems = cart?.tenants?.flatMap((t) => t.items) ?? [];
  const total    = cart?.total ?? 0;
  const currency = cart?.currency ?? "CDF";
  const hasOutOfStock = flatItems.some(
    (item) => item.stock !== null && item.stock !== undefined && item.stock < item.qty
  );

  // Email du client (pour affichage dans PAY_ON_DELIVERY et appel API)
  const customerEmail = user?.email ?? (isGuest ? guestInfo.email : null);

  useEffect(() => {
    const titles = ["Adresse de livraison", "Mode de paiement", "Confirmation", "Commande confirmée"];
    document.title = `${titles[step] ?? "Commande"} — MultiShop`;
    return () => { document.title = "MultiShop"; };
  }, [step]);

  const handleConfirm = async () => {
    setIsProcessing(true);
    let checkoutRes = null;
    try {
      // Garde-fou (F1) : paiement immédiat par carte indisponible — on ne crée
      // JAMAIS de commande/Paiement simulé. Mobile Money immédiat ou paiement à la livraison.
      if (payment.payment_timing === "PAY_NOW" && payment.type === "card") {
        toast.error(
          "Le paiement immédiat par carte n'est pas encore disponible. Choisissez Mobile Money ou le paiement à la livraison.",
          { duration: 6000 }
        );
        return;
      }

      const paymentMethod = payment.type === "mobile_money"
        ? { method: "mobile_money", operator: payment.operator, phone: `${payment.prefix}${payment.phone}` }
        : { method: "card", card_type: payment.cardType };

      const customerSnapshot = isGuest
        ? { first_name: guestInfo.first_name, last_name: guestInfo.last_name, email: guestInfo.email }
        : user
        ? { first_name: user.first_name, last_name: user.last_name, email: user.email }
        : null;

      // 1. Checkout — crée la (les) commande(s), une par tenant
      checkoutRes = await cartApi.checkout(
        isGuest ? null : address?.id,
        address,
        customerSnapshot,
        paymentMethod,
        payment.payment_timing,
      );

      const allOrderIds = checkoutRes.orders?.map((o) => o.order_id) ?? [];
      setOrderId(allOrderIds.length === 1 ? allOrderIds[0] : allOrderIds);

      const codeMap = {};
      for (const o of checkoutRes.orders ?? []) {
        if (o.order_code) codeMap[o.order_id] = o.order_code;
      }
      setOrderCodes(codeMap);

      // 2. Initiation paiement
      const customerName  = isGuest
        ? `${guestInfo.first_name} ${guestInfo.last_name}`.trim()
        : user ? `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim() : null;

      let finalStatus = null;

      if (
        payment.payment_timing === "PAY_NOW" &&
        payment.type === "mobile_money" &&
        checkoutRes.orders?.length > 0
      ) {
        for (const order of checkoutRes.orders) {
          const payRes = await paymentApi.initiate({
            order_id:       order.order_id,
            user_id:        user?.id ?? null,
            tenant_id:      order.tenant_id,
            amount:         order.subtotal,
            currency:       currency,
            payment_method: "MOBILE_MONEY",
            payment_timing: "PAY_NOW",
            phone_number:   `${payment.prefix}${payment.phone}`,
            operator:       payment.operator,
            customer_email: customerEmail,
            customer_name:  customerName,
            order_code:     order.order_code,
          });
          finalStatus = payRes.status;
          if (payRes.status === "FAILED") break;
        }
      } else if (
        payment.payment_timing === "PAY_ON_DELIVERY" &&
        checkoutRes.orders?.length > 0 &&
        customerEmail
      ) {
        for (const order of checkoutRes.orders) {
          await paymentApi.initiate({
            order_id:       order.order_id,
            user_id:        user?.id ?? null,
            tenant_id:      order.tenant_id,
            amount:         order.subtotal,
            currency:       currency,
            payment_method: payment.type === "mobile_money" ? "MOBILE_MONEY" : "CARD",
            payment_timing: "PAY_ON_DELIVERY",
            phone_number:   payment.type === "mobile_money" ? `${payment.prefix}${payment.phone}` : null,
            operator:       payment.type === "mobile_money" ? payment.operator : null,
            customer_email: customerEmail,
            customer_name:  customerName,
            order_code:     order.order_code,
          });
        }
        finalStatus = "PAY_ON_DELIVERY";
      } else {
        // PAY_NOW+carte est bloqué en amont (garde-fou handleConfirm) — on ne
        // simule jamais un paiement réussi (l'ancien CARD_DEMO est supprimé).
        finalStatus = "PAY_ON_DELIVERY";
      }

      setPaymentStatus(finalStatus);
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      setStep(3);
    } catch (err) {
      if (err?.response?.status === 409 && !checkoutRes) {
        // 409 avant checkout = stock insuffisant → retour panier
        toast.error(
          "Stock insuffisant — certains produits ne sont plus disponibles",
          { duration: 6000 }
        );
        navigate(ROUTES.CART);
      } else if (checkoutRes) {
        // Checkout OK mais paiement échoué (ou 409 paiement déjà existant)
        setPaymentStatus("FAILED");
        queryClient.invalidateQueries({ queryKey: ["cart"] });
        setStep(3);
      } else {
        toast.error(
          err?.response?.data?.detail ?? "Une erreur est survenue lors de la commande",
          { duration: 6000 }
        );
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const cartGone = isError && error?.response?.status === 404;

  if (!isLoading && (cartGone || flatItems.length === 0) && step < 3) {
    return (
      <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center gap-4">
        <ShoppingBag size={40} strokeWidth={1} className="text-stone-300" />
        {cartGone ? (
          <>
            <p className="text-sm text-stone-500">Ce panier n'est plus actif.</p>
            <p className="text-xs text-stone-400">Votre commande a peut-être déjà été passée.</p>
          </>
        ) : (
          <p className="text-sm text-stone-500">Votre panier est vide.</p>
        )}
        <div className="flex gap-3">
          <Link
            to={ROUTES.ACCOUNT_ORDERS}
            className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
          >
            Mes commandes
          </Link>
          <Link
            to={ROUTES.HOME}
            className="text-xs text-stone-500 border border-stone-200 px-5 py-2.5 hover:bg-stone-100 transition-colors"
          >
            Explorer les produits
          </Link>
        </div>
      </div>
    );
  }

  const showPinOverlay =
    isProcessing &&
    step === 2 &&
    payment.payment_timing === "PAY_NOW" &&
    payment.type === "mobile_money";

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to={ROUTES.HOME} className="text-sm font-semibold tracking-[0.12em] uppercase text-stone-900">
          Multi
        </Link>
        <span className="flex items-center gap-1.5 text-xs text-stone-400">
          <Shield size={12} strokeWidth={1.5} className="text-accent-500" />
          Paiement sécurisé
        </span>
      </header>

      {/* Stepper */}
      <div className="bg-white border-b border-stone-100 px-6 py-5 flex flex-col items-center gap-2">
        <div className="w-full max-w-lg">
          <Stepper steps={STEPS} current={step} />
        </div>
        {step < STEPS.length - 1 && (
          <p className="text-[11px] text-stone-400" aria-live="polite">
            Étape {step + 1} sur {STEPS.length - 1} —{" "}
            {STEPS.length - 1 - step - 1 > 0
              ? `encore ${STEPS.length - 1 - step - 1} étape${STEPS.length - 1 - step - 1 > 1 ? "s" : ""}`
              : "dernière étape avant confirmation"}
          </p>
        )}
      </div>

      {/* Contenu */}
      <div className="max-w-lg mx-auto px-6 py-12">

        {/* Mini-récap commande — visible étapes Adresse et Paiement */}
        {step < 2 && flatItems.length > 0 && (
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-xs text-stone-400">
              {flatItems.length} article{flatItems.length > 1 ? "s" : ""}
            </span>
            <span className="text-sm font-semibold text-stone-900">
              {formatPrice(total, currency)}
            </span>
          </div>
        )}

        {/* Panel — key={step} re-déclenche l'animation à chaque changement */}
        <div
          key={step}
          className="bg-white border border-stone-100 p-8 relative overflow-hidden animate-step-enter"
        >
          {showPinOverlay && (
            <PinWaitingOverlay
              phone={payment.phone}
              prefix={payment.prefix}
              operatorId={payment.operator}
            />
          )}

          {step === 0 && (
            <AddressStep
              userId={user?.id}
              selected={address}
              onSelect={setAddress}
              onNext={() => setStep(1)}
              isGuest={isGuest}
              guestInfo={guestInfo}
              onGuestInfoChange={setGuestInfo}
            />
          )}
          {step === 1 && (
            <PaymentStep
              payment={payment}
              onChange={setPayment}
              onNext={() => setStep(2)}
              onBack={() => setStep(0)}
              customerEmail={customerEmail}
            />
          )}
          {step === 2 && (
            <ConfirmStep
              address={address}
              flatItems={flatItems}
              total={total}
              currency={currency}
              payment={payment}
              onBack={() => setStep(1)}
              onConfirm={handleConfirm}
              isProcessing={isProcessing}
              hasOutOfStock={hasOutOfStock}
            />
          )}
          {step === 3 && (
            <SuccessStep
              orderId={orderId}
              orderCodes={orderCodes}
              payment={payment}
              paymentStatus={paymentStatus}
              isGuest={isGuest}
            />
          )}
        </div>
      </div>
    </div>
  );
}
