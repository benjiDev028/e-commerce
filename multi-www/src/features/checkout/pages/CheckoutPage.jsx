import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  MapPin, Package, CheckCircle, ShoppingBag,
  CreditCard, Smartphone, Shield, ChevronDown,
} from "lucide-react";
import Stepper from "../../../components/ui/Stepper";
import { useCartQuery } from "../../../hooks/useCart";
import { useAuthStore } from "../../../store/authStore";
import { userApi } from "../../../lib/api/user.api";
import { cartApi } from "../../../lib/api/cart.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

const STEPS = ["Adresse", "Paiement", "Confirmation", "Succès"];

// ─── Validateurs paiement ────────────────────────────────────────────────────────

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
  const now = new Date();
  const expiryDate = new Date(year, month - 1 + 1, 1); // 1er du mois suivant l'expiry
  return expiryDate > now;
}

// ─── Données paiement ───────────────────────────────────────────────────────────

const OPERATORS = [
  { id: "mpesa",  name: "M-Pesa",       abbr: "M-PESA",  color: "#00A651", textColor: "#fff", pays: "Kenya · Tanzanie · RDC" },
  { id: "airtel", name: "Airtel Money", abbr: "Airtel",   color: "#E40000", textColor: "#fff", pays: "Uganda · Zambie · Niger" },
  { id: "orange", name: "Orange Money", abbr: "Orange",   color: "#FF6600", textColor: "#fff", pays: "Sénégal · Côte d'Ivoire" },
  { id: "mtn",    name: "MTN MoMo",     abbr: "MTN",      color: "#FFCC00", textColor: "#222", pays: "Ghana · Cameroun · Bénin" },
  { id: "wave",   name: "Wave",         abbr: "Wave",     color: "#1BA6EF", textColor: "#fff", pays: "Sénégal · Côte d'Ivoire" },
  { id: "moov",   name: "Moov Money",   abbr: "Moov",     color: "#004A97", textColor: "#fff", pays: "Togo · Bénin · Centrafrique" },
];

const COUNTRY_CODES = [
  { code: "+243", flag: "🇨🇩", name: "RDC" },
  { code: "+254", flag: "🇰🇪", name: "Kenya" },
  { code: "+221", flag: "🇸🇳", name: "Sénégal" },
  { code: "+225", flag: "🇨🇮", name: "Côte d'Ivoire" },
  { code: "+237", flag: "🇨🇲", name: "Cameroun" },
  { code: "+233", flag: "🇬🇭", name: "Ghana" },
  { code: "+229", flag: "🇧🇯", name: "Bénin" },
  { code: "+228", flag: "🇹🇬", name: "Togo" },
  { code: "+223", flag: "🇲🇱", name: "Mali" },
  { code: "+256", flag: "🇺🇬", name: "Uganda" },
];

// ─── Logo helpers ───────────────────────────────────────────────────────────────

function OperatorLogo({ op, size = "md" }) {
  const cls = size === "sm"
    ? "w-10 h-7 text-[8px]"
    : "w-16 h-11 text-[10px]";
  return (
    <div
      className={cn("rounded flex items-center justify-center font-bold tracking-wide shrink-0", cls)}
      style={{ background: op.color, color: op.textColor }}
    >
      {op.abbr}
    </div>
  );
}

function VisaLogo({ size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-14 h-9";
  return (
    <div className={cn("rounded border border-stone-200 flex items-center justify-center font-bold italic tracking-widest text-white", cls)}
      style={{ background: "#1A1F71", fontSize: size === "sm" ? "9px" : "14px" }}>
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

// ─── Guest — Formulaire coordonnées ─────────────────────────────────────────────

function GuestAddressForm({ info, onChange, onSubmit }) {
  const isValid =
    info.first_name.trim() &&
    info.last_name.trim() &&
    info.email.includes("@") &&
    info.street.trim() &&
    info.city.trim();

  const field = (key, label, placeholder, type = "text") => (
    <div>
      <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
        {label}
      </label>
      <input
        type={type}
        placeholder={placeholder}
        value={info[key]}
        onChange={(e) => onChange({ ...info, [key]: e.target.value })}
        className="w-full border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-400 placeholder-stone-300"
      />
    </div>
  );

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
        {field("street", "Adresse *", "123 Avenue de la Paix")}
        <div className="grid grid-cols-2 gap-3">
          {field("city", "Ville *", "Kinshasa")}
          {field("postal_code", "Code postal", "00243")}
        </div>
        {field("province", "Province", "Kinshasa")}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={onSubmit}
          disabled={!isValid}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Continuer →
        </button>
        <Link to={ROUTES.CART} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Retour au panier
        </Link>
      </div>
    </div>
  );
}

// ─── Step 0 — Sélection d'adresse ──────────────────────────────────────────────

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
      <div className="text-center py-10">
        <MapPin size={32} strokeWidth={1} className="text-stone-200 mx-auto mb-3" />
        <p className="text-sm text-stone-500 mb-4">Aucune adresse enregistrée.</p>
        <Link
          to={ROUTES.ACCOUNT_ADDRESSES}
          className="text-xs text-stone-900 border border-stone-900 px-4 py-2 hover:bg-stone-900 hover:text-white transition-colors"
        >
          Ajouter une adresse
        </Link>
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
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Continuer →
        </button>
        <Link to={ROUTES.CART} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Retour au panier
        </Link>
      </div>
    </div>
  );
}

// ─── Step 1 — Paiement ─────────────────────────────────────────────────────────

function PaymentStep({ payment, onChange, onNext, onBack }) {
  const [tab, setTab] = useState(payment.type ?? "mobile_money");
  const [touched, setTouched] = useState({});

  const handleTabChange = (type) => {
    setTab(type);
    setTouched({});
    onChange({ ...payment, type, operator: null, cardType: type === "card" ? "visa" : null });
  };

  const formatCardNumber = (v) =>
    v.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");

  const formatExpiry = (v) => {
    const d = v.replace(/\D/g, "").slice(0, 4);
    return d.length >= 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
  };

  const selectedOp = OPERATORS.find((o) => o.id === payment.operator);

  // Erreurs de validation carte
  const cardErrors = {
    cardNumber: payment.cardNumber && !isValidLuhn(payment.cardNumber)
      ? "Numéro de carte invalide"
      : null,
    cardExpiry: payment.cardExpiry.length === 5 && !isValidExpiry(payment.cardExpiry)
      ? "Date expirée ou invalide"
      : null,
    cardCvv: payment.cardCvv.length > 0 && payment.cardCvv.length < 3
      ? "CVV invalide (3 chiffres minimum)"
      : null,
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
            { id: "PAY_NOW",         label: "Maintenant" },
            { id: "PAY_ON_DELIVERY", label: "À la livraison" },
          ].map(({ id, label }) => (
            <button
              key={id}
              onClick={() => onChange({ ...payment, payment_timing: id })}
              className={cn(
                "border-2 py-3 text-xs font-medium transition-all",
                payment.payment_timing === id
                  ? "border-accent-500 bg-accent-50 text-accent-700"
                  : "border-stone-200 text-stone-500 hover:border-stone-300"
              )}
            >
              {payment.payment_timing === id ? "● " : "○ "}{label}
            </button>
          ))}
        </div>
        {isPayOnDelivery && (
          <p className="text-[11px] text-stone-500 mt-2 bg-stone-50 border border-stone-100 px-3 py-2">
            Votre paiement sera collecté à la livraison
          </p>
        )}
      </div>

      {/* ── Onglets ── */}
      <div className="grid grid-cols-2 gap-2">
        {[
          { id: "mobile_money", label: "Mobile Money", Icon: Smartphone },
          { id: "card",         label: "Carte bancaire",  Icon: CreditCard },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => handleTabChange(id)}
            className={cn(
              "flex items-center justify-center gap-2 border-2 py-3.5 text-xs font-medium transition-all",
              tab === id
                ? "border-accent-500 bg-accent-50 text-accent-700"
                : "border-stone-200 text-stone-500 hover:border-stone-300"
            )}
          >
            <Icon size={14} strokeWidth={1.5} />
            {label}
          </button>
        ))}
      </div>

      {/* ── Mobile Money ── */}
      {tab === "mobile_money" && (
        <div className="space-y-5">
          <p className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
            Choisir votre opérateur
          </p>
          <div className="grid grid-cols-3 gap-2">
            {OPERATORS.map((op) => (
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
                <p className="text-[9px] text-stone-400 leading-tight">{op.pays}</p>
                {payment.operator === op.id && (
                  <div className="absolute top-1.5 right-1.5">
                    <CheckCircle size={12} strokeWidth={1.5} className="text-accent-500" />
                  </div>
                )}
              </button>
            ))}
          </div>

          {/* Phone input — apparaît après sélection opérateur */}
          {payment.operator && (
            <div className="space-y-3 border-t border-stone-100 pt-5">
              <p className="text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                Numéro de téléphone
              </p>
              <div className="flex gap-2">
                <div className="relative shrink-0">
                  <select
                    value={payment.countryCode}
                    onChange={(e) => onChange({ ...payment, countryCode: e.target.value })}
                    className="appearance-none border border-stone-200 bg-stone-50 pl-3 pr-7 py-2.5 text-xs text-stone-900 focus:outline-none focus:border-stone-400 h-full cursor-pointer"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.code} {c.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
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
                      Vous recevrez une confirmation sur ce numéro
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
          {/* Sélecteur type de carte + badge démo */}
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

          {/* Badge démonstration */}
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 px-3 py-2.5">
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
            <p className="text-[11px] text-amber-700">
              Mode démonstration — aucun débit réel ne sera effectué
            </p>
          </div>

          {/* Nom sur la carte */}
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

          {/* Numéro de carte */}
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
                aria-invalid={!!(touched.cardNumber && cardErrors.cardNumber)}
                className={cn(
                  "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300 pr-16 tracking-widest",
                  touched.cardNumber && cardErrors.cardNumber
                    ? "border-red-400 focus:border-red-500"
                    : "border-stone-200 focus:border-stone-400"
                )}
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {payment.cardType === "visa"
                  ? <VisaLogo size="sm" />
                  : <MastercardLogo size="sm" />}
              </div>
            </div>
            {touched.cardNumber && cardErrors.cardNumber && (
              <p className="text-[11px] text-red-500 mt-1">{cardErrors.cardNumber}</p>
            )}
          </div>

          {/* Expiration + CVV */}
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
                aria-invalid={!!(touched.cardExpiry && cardErrors.cardExpiry)}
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
                aria-invalid={!!(touched.cardCvv && cardErrors.cardCvv)}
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

      {/* Navigation */}
      <div className="flex items-center gap-3 pt-2 border-t border-stone-100">
        <button
          onClick={onNext}
          disabled={!canContinue}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Continuer →
        </button>
        <button onClick={onBack} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Retour
        </button>
      </div>
    </div>
  );
}

// ─── Step 2 — Récap & confirmation ─────────────────────────────────────────────

function ConfirmStep({ address, flatItems, total, currency, payment, onBack, onConfirm, isPending }) {
  const op = OPERATORS.find((o) => o.id === payment.operator);
  const maskedCard = payment.cardNumber
    ? `•••• •••• •••• ${payment.cardNumber.replace(/\s/g, "").slice(-4)}`
    : "••••";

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
                  <img src={item.image_snapshot} alt={item.title_snapshot} className="w-full h-full object-cover" />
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
        <div className="border border-stone-100 p-4 flex items-center gap-3">
          {payment.type === "mobile_money" && op ? (
            <>
              <OperatorLogo op={op} size="sm" />
              <div>
                <p className="text-xs font-medium text-stone-900">{op.name}</p>
                <p className="text-xs text-stone-500">{payment.countryCode} {payment.phone}</p>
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

      <div className="flex items-center gap-3">
        <button
          onClick={onConfirm}
          disabled={isPending}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center gap-2"
        >
          {isPending && <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
          {isPending ? "Traitement…" : "Passer la commande"}
        </button>
        <button onClick={onBack} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Modifier le paiement
        </button>
      </div>
    </div>
  );
}

// ─── Step 3 — Succès ───────────────────────────────────────────────────────────

function SuccessStep({ orderId, payment, isGuest }) {
  const op = OPERATORS.find((o) => o.id === payment?.operator);

  return (
    <div className="text-center py-10">
      <div className="w-14 h-14 bg-green-50 flex items-center justify-center mx-auto mb-5">
        <CheckCircle size={28} strokeWidth={1.5} className="text-green-600" />
      </div>
      <h2 className="text-lg font-light text-stone-900 tracking-wide mb-2">Commande confirmée !</h2>
      <p className="text-xs text-stone-500 mb-1">
        Merci pour votre achat. Vous allez recevoir un email de confirmation.
      </p>
      {orderId && (
        <p className="text-xs text-stone-400 font-mono mb-4">
          #{typeof orderId === "string" ? orderId.slice(-8).toUpperCase() : orderId}
        </p>
      )}
      {/* Rappel du mode de paiement */}
      {payment?.type === "mobile_money" && op && (
        <div className="inline-flex items-center gap-2 bg-stone-50 border border-stone-100 px-4 py-2 mb-6">
          <OperatorLogo op={op} size="sm" />
          <p className="text-xs text-stone-600">
            Paiement via {op.name} · {payment.countryCode} {payment.phone}
          </p>
        </div>
      )}
      {payment?.type === "card" && (
        <div className="inline-flex items-center gap-2 bg-stone-50 border border-stone-100 px-4 py-2 mb-6">
          {payment.cardType === "visa" ? <VisaLogo size="sm" /> : <MastercardLogo size="sm" />}
          <p className="text-xs text-stone-600 capitalize">{payment.cardType} (démonstration)</p>
        </div>
      )}
      <div className="flex items-center justify-center gap-3">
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

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const { data: cart, isLoading } = useCartQuery();
  const user = useAuthStore((s) => s.user);
  const isGuest = !user && location.state?.isGuest;

  const [step, setStep] = useState(0);
  const [address, setAddress] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [guestInfo, setGuestInfo] = useState({
    first_name: "",
    last_name: "",
    email: "",
    street: "",
    city: "",
    postal_code: "",
    province: "",
  });
  const [payment, setPayment] = useState({
    type: "mobile_money",
    operator: null,
    phone: "",
    countryCode: "+243",
    cardHolder: "",
    cardNumber: "",
    cardExpiry: "",
    cardCvv: "",
    cardType: "visa",
    payment_timing: "PAY_ON_DELIVERY",
  });

  const flatItems = cart?.tenants?.flatMap((t) => t.items) ?? [];
  const total    = cart?.total ?? 0;
  const currency = cart?.currency ?? "CAD";

  useEffect(() => {
    const titles = ["Adresse de livraison", "Mode de paiement", "Confirmation", "Commande confirmée"];
    document.title = `${titles[step] ?? "Commande"} — MultiShop`;
    return () => { document.title = "MultiShop"; };
  }, [step]);

  const { mutate: placeOrder, isPending } = useMutation({
    mutationFn: ({ addressId, addressSnapshot, customerSnapshot, paymentMethod, paymentTiming }) =>
      cartApi.checkout(addressId, addressSnapshot, customerSnapshot, paymentMethod, paymentTiming),
    onSuccess: (res) => {
      setOrderId(res?.orders?.[0]?.order_id ?? null);
      // Vide immédiatement le cache panier sans attendre le refetch
      queryClient.setQueryData(["cart"], { tenants: [], total: 0, currency: "CAD" });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      setStep(3);
    },
    onError: (err) => {
      toast.error(err?.response?.data?.detail ?? "Erreur lors de la commande", { duration: 6000 });
    },
  });

  if (!isLoading && flatItems.length === 0 && step < 3) {
    return (
      <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center gap-4">
        <ShoppingBag size={40} strokeWidth={1} className="text-stone-300" />
        <p className="text-sm text-stone-500">Votre panier est vide.</p>
        <Link to={ROUTES.HOME} className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors">
          Explorer les produits
        </Link>
      </div>
    );
  }

  const handleConfirm = () => {
    const paymentMethod = payment.type === "mobile_money"
      ? { method: "mobile_money", operator: payment.operator, phone: `${payment.countryCode}${payment.phone}` }
      : { method: "card", card_type: payment.cardType };

    const paymentTiming = payment.payment_timing;

    if (isGuest) {
      placeOrder({
        addressId: null,
        addressSnapshot: address,
        customerSnapshot: {
          first_name: guestInfo.first_name,
          last_name: guestInfo.last_name,
          email: guestInfo.email,
        },
        paymentMethod,
        paymentTiming,
      });
    } else {
      const customerSnapshot = user
        ? { first_name: user.first_name, last_name: user.last_name, email: user.email }
        : null;
      placeOrder({ addressId: address.id, addressSnapshot: address, customerSnapshot, paymentMethod, paymentTiming });
    }
  };

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-6 h-16 flex items-center justify-between">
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
        <div className="bg-white border border-stone-100 p-8">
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
              isPending={isPending}
            />
          )}
          {step === 3 && <SuccessStep orderId={orderId} payment={payment} isGuest={isGuest} />}
        </div>
      </div>
    </div>
  );
}
