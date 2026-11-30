import { useState, useEffect, useRef } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Package, CheckCircle, ShoppingBag,
  CreditCard, Smartphone, Shield, XCircle, Mail,
  ArrowRight, Zap, Truck, Loader2,
} from "lucide-react";
import Stepper from "../../../components/ui/Stepper";
import { savePendingCardPayments } from "../pendingCardPayments";
import CommuneInput from "../../../components/ui/CommuneInput";
import { isCommuneRequired } from "../../../constants/drcCommunes";
import { useCartQuery } from "../../../hooks/useCart";
import { useAuthStore } from "../../../store/authStore";
import { userApi } from "../../../lib/api/user.api";
import { cartApi } from "../../../lib/api/cart.api";
import { resolveCheckoutGroup } from "../checkoutShop";
import { paymentApi } from "../../../lib/api/payment.api";
import { ROUTES } from "../../../constants/routes";
import { useSuggestedProducts } from "../../../hooks/useSuggestedProducts";
import ProductRail from "../../../components/ui/ProductRail";
import { formatPrice } from "../../../utils/formatPrice";
import ServiceFeeLine from "../../cart/components/ServiceFeeLine";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { cn } from "../../../utils/cn";
import { CheckoutBrand } from "../../../components/common/Brand";
import PhoneInput from "../../../components/ui/PhoneInput";
import {
  AmexLogo, MaishaPayBadge, MastercardLogo, OPERATORS_MAP, OperatorLogo, VisaLogo,
} from "../components/PaymentBrands";
import {
  OPERATOR_LABELS, drcNationalDigits, drcOperator, formatDrcMobile, formatInPlace, isValidDrcMobile, normalizeDrcMobile,
  normalizeEmail, isValidPhone, normalizePhone, formatPhone,
  titleName, titleNameLive,
} from "../../../utils/identity";
import { apiErrorMessage } from "../../../utils/apiErrors";
import Honeypot, { useHoneypot } from "../../../components/common/Honeypot";

const STEPS = ["Adresse", "Paiement", "Confirmation", "Terminé"];
// Chaque étape a son adresse (?etape=…) : le retour du navigateur / du téléphone
// ramène à l'étape précédente au lieu de quitter la commande.
const STEP_KEYS = ["adresse", "paiement", "confirmation", "terminee"];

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

// ─── Guest — Formulaire coordonnées ──────────────────────────────────────────

const LIVE_FORMAT = { first_name: titleNameLive, last_name: titleNameLive, email: (v) => v.toLowerCase() };

function GuestAddressForm({ info, onChange, onSubmit }) {
  const [touched, setTouched] = useState({});
  const trap = useHoneypot();

  const touch = (key) => setTouched((t) => ({ ...t, [key]: true }));

  const errors = {
    first_name: !info.first_name.trim() ? "Prénom requis" : null,
    last_name:  !info.last_name.trim()  ? "Nom requis"    : null,
    email:      !info.email.includes("@") ? "Email invalide" : null,
    street:     !info.street.trim()     ? "Adresse requise" : null,
    city:       !info.city.trim()       ? "Ville requise"   : null,
    commune:    isCommuneRequired(info.city) && !info.commune?.trim() ? "Commune requise à Kinshasa" : null,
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
          onChange={(e) => {
            // « Jean-Paul » et e-mail en minuscules dès la saisie
            const v = LIVE_FORMAT[key] ? formatInPlace(e, LIVE_FORMAT[key]) : e.target.value;
            onChange((prev) => ({ ...prev, [key]: v }));
          }}
          onBlur={() => {
            touch(key);
            if (key === "first_name" || key === "last_name") onChange((prev) => ({ ...prev, [key]: titleName(prev[key]) }));
            if (key === "email") onChange((prev) => ({ ...prev, email: normalizeEmail(prev.email) }));
          }}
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
    setTouched({ first_name: true, last_name: true, email: true, street: true, city: true, commune: true });
    if (isValid && !trap.isBot()) onSubmit();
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
          <input
            type="text"
            value={info.street}
            // Mise à jour fonctionnelle : ne jamais repartir d'une copie
            // figée du formulaire (effaçait nom, prénom et email).
            onChange={(e) => { const v = e.target.value; onChange((prev) => ({ ...prev, street: v })); }}
            onBlur={() => touch("street")}
            placeholder="123 Avenue de la Paix"
            className={cn(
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
          <div>
            <CommuneInput
              city={info.city}
              value={info.commune}
              onChange={(v) => onChange((prev) => ({ ...prev, commune: v }))}
              labelClassName="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide"
              className={cn(
                "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300",
                touched.commune && errors.commune ? "border-red-400" : "border-stone-200 focus:border-stone-400"
              )}
            />
            {touched.commune && errors.commune && <p className="text-[11px] text-red-500 mt-1">{errors.commune}</p>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {field("province", "Province", "Kinshasa")}
          {field("postal_code", "Code postal (facultatif)", "00243")}
        </div>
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
      <Honeypot trap={trap} />
    </div>
  );
}

// ─── Inline address form (utilisateur connecté sans adresse) ─────────────────

// Client connecté sans adresse : la première saisie est enregistrée dans son compte
// (adresse par défaut) pour ne plus la retaper aux commandes suivantes.
function InlineAddressForm({ userId, onSelect, onNext }) {
  const queryClient = useQueryClient();
  const [info, setInfo]     = useState({ street: "", city: "", commune: "", postal_code: "", province: "" });
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);

  const errors = {
    street: !info.street.trim() ? "Adresse requise" : null,
    city:   !info.city.trim()   ? "Ville requise"   : null,
    commune: isCommuneRequired(info.city) && !info.commune.trim() ? "Commune requise à Kinshasa" : null,
  };
  const isValid = !errors.street && !errors.city && !errors.commune;

  const touch = (key) => setTouched((t) => ({ ...t, [key]: true }));

  const handleSubmit = async () => {
    setTouched({ street: true, city: true, commune: true });
    if (!isValid) return;
    const entered = {
      street: info.street, city: info.city, commune: info.commune.trim() || null,
      postal_code: info.postal_code, province: info.province,
    };
    setSaving(true);
    try {
      const saved = await userApi.createAddress({
        userId,
        data: { ...entered, label: "Domicile", country_code: "CD", is_default: true },
      });
      queryClient.invalidateQueries({ queryKey: ["addresses", userId] });
      onSelect(saved);
    } catch {
      // L'enregistrement est un confort : la commande continue avec l'adresse saisie
      onSelect(entered);
    } finally {
      setSaving(false);
    }
    onNext();
  };

  return (
    <div className="space-y-3 pt-1">
      <div>
        <label className="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide">
          Adresse *
        </label>
        <input
          type="text"
          value={info.street}
          onChange={(e) => { const v = e.target.value; setInfo((i) => ({ ...i, street: v })); }}
          onBlur={() => touch("street")}
          placeholder="123 Avenue de la Paix"
          className={cn(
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
          <CommuneInput
            city={info.city}
            value={info.commune}
            onChange={(v) => setInfo((i) => ({ ...i, commune: v }))}
            labelClassName="block text-[11px] font-medium text-stone-700 mb-1.5 uppercase tracking-wide"
            className={cn(
              "w-full border px-3 py-2.5 text-sm text-stone-900 focus:outline-none placeholder-stone-300",
              touched.commune && errors.commune ? "border-red-400" : "border-stone-200 focus:border-stone-400"
            )}
          />
          {touched.commune && errors.commune && <p className="text-[11px] text-red-500 mt-1">{errors.commune}</p>}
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
          disabled={saving}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-60 flex items-center gap-1.5"
        >
          {saving ? <Loader2 size={12} className="animate-spin" /> : null}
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

  // Adresse par défaut (sinon la première) déjà cochée : un clic sur « Continuer » suffit
  useEffect(() => {
    if (!isGuest && !selected && addresses.length) {
      onSelect(addresses.find((a) => a.is_default) ?? addresses[0]);
    }
  }, [addresses, isGuest, selected, onSelect]);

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
            commune: guestInfo.commune?.trim() || null,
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
          Saisissez votre adresse : elle sera enregistrée dans votre compte pour vos prochaines commandes.
        </p>
        <InlineAddressForm userId={userId} onSelect={onSelect} onNext={onNext} />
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
                <p className="text-xs text-stone-500">{[addr.commune, [addr.postal_code, addr.city].filter(Boolean).join(" "), addr.province].filter(Boolean).join(", ")}</p>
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

// Tout est en dollars (Mobile Money et carte)
const CARD_CURRENCIES = ["USD"];

function PaymentStep({ payment, onChange, onNext, onBack, customerEmail, currency, userPhone }) {
  const [tab, setTab] = useState(payment.type ?? "mobile_money");
  const cardAllowed = CARD_CURRENCIES.includes((currency ?? "").toUpperCase());

  // Numéro du profil proposé d'office (Mobile Money comme carte)
  useEffect(() => {
    if (!payment.phone && userPhone && isValidDrcMobile(userPhone)) {
      onChange({ ...payment, phone: drcNationalDigits(userPhone) });
    }
  }, [userPhone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showOtherCountries, setShowOtherCountries] = useState(false);

  const selectedCountry = COUNTRIES.find((c) => c.code === payment.country) ?? COUNTRIES[0];
  const selectedOp = OPERATORS_MAP[payment.operator];

  const handleTabChange = (type) => {
    setTab(type);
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

  const isPayOnDelivery = payment.payment_timing === "PAY_ON_DELIVERY";

  // Le numéro doit être un mobile RDC de l'opérateur choisi (sinon échec chez l'opérateur)
  const phoneValid = isValidDrcMobile(payment.phone);
  const detectedOp = phoneValid ? drcOperator(payment.phone) : null;
  const operatorMismatch = phoneValid && !!payment.operator && detectedOp !== payment.operator;

  // Carte : MaishaPay exige un téléphone → celui du compte, sinon saisi (international accepté)
  const accountPhone = userPhone && isValidPhone(userPhone) ? normalizePhone(userPhone) : null;
  const cardPhoneValid = !!accountPhone || isValidPhone(payment.contactPhone);

  // À la livraison : rien à choisir ici (Mobile Money ou carte au moment de payer, avec le lien)
  const canContinue = isPayOnDelivery
    ? true
    : tab === "mobile_money"
    ? !!(payment.operator && phoneValid && !operatorMismatch)
    : !!(cardAllowed && payment.cardType && cardPhoneValid);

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
              desc:  "Paiement immédiat (mobile money ou carte)",
            },
            {
              id:   "PAY_ON_DELIVERY",
              Icon: Truck,
              label: "À la livraison",
              desc:  "En ligne avec le lien reçu par email, avant ou après la réception",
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
                Rien à choisir maintenant
              </p>
            </div>
            <p className="text-[11px] text-blue-700 leading-relaxed pl-5">
              Vous paierez en ligne avec le lien reçu par email (Mobile Money ou carte, au choix
              au moment de payer), avant ou après la réception. Lien valable jusqu'à 7 jours après la livraison.
            </p>
            {customerEmail && (
              <p className="text-[11px] text-blue-600 pl-5 font-mono mt-0.5">
                → {customerEmail}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── Onglets Mobile Money / Carte (paiement immédiat uniquement) ── */}
      {!isPayOnDelivery && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "mobile_money", label: "Mobile Money", Icon: Smartphone },
              {
                id: "card",
                label: "Carte bancaire",
                Icon: CreditCard,
                disabled: !cardAllowed,
                badge: "USD uniquement",
              },
            ].map(({ id, label, Icon, disabled, badge }) => (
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
                    {badge ?? "Bientôt"}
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
                      placeholder="0812345678"
                      value={payment.phone}
                      onChange={(e) =>
                        onChange({ ...payment, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
                      }
                      className="flex-1 border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-400 placeholder-stone-300"
                    />
                  </div>
                  {payment.phone.length >= 9 && !phoneValid && (
                    <p className="text-xs text-red-500">
                      Numéro invalide : mobile RDC attendu, ex. 0812345678.
                    </p>
                  )}
                  {operatorMismatch && (
                    <div className="flex flex-wrap items-center gap-2 p-3 bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      <span>
                        Ce numéro est un numéro <strong>{OPERATOR_LABELS[detectedOp] ?? detectedOp}</strong>
                        {OPERATORS_MAP[detectedOp]
                          ? `, pas ${selectedOp?.name}.`
                          : " : il n'est pas accepté pour le paiement mobile money."}
                      </span>
                      {OPERATORS_MAP[detectedOp] && (
                        <button
                          type="button"
                          onClick={() => onChange({ ...payment, operator: detectedOp })}
                          className="underline font-medium hover:text-amber-900"
                        >
                          Payer avec {OPERATORS_MAP[detectedOp].name}
                        </button>
                      )}
                    </div>
                  )}
                  {selectedOp && phoneValid && !operatorMismatch && (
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
                  { id: "amex",       Logo: AmexLogo },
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

              {/* Téléphone exigé par MaishaPay pour la carte : celui du compte, sinon à saisir */}
              {accountPhone ? (
                <p className="text-[11px] text-stone-500">
                  Téléphone de contact transmis à la banque : <span className="text-stone-900">{formatPhone(accountPhone)}</span> (votre compte)
                </p>
              ) : (
                <div className="space-y-2">
                  <label htmlFor="card-contact-phone" className="block text-[11px] font-medium text-stone-500 uppercase tracking-wider">
                    Téléphone de contact
                  </label>
                  <PhoneInput
                    id="card-contact-phone"
                    value={payment.contactPhone}
                    onChange={(v) => onChange({ ...payment, contactPhone: v })}
                    invalid={!!payment.contactPhone && !isValidPhone(payment.contactPhone)}
                  />
                  <p className="text-[10px] text-stone-400">Demandé par la banque pour sécuriser le paiement. Numéro étranger accepté.</p>
                </div>
              )}

              {/* Sécurité — le paiement se fait sur la page sécurisée MaishaPay v3 */}
              <div className="flex items-center gap-2 bg-stone-50 border border-stone-100 px-3 py-2.5">
                <div className="w-1.5 h-1.5 rounded-full bg-stone-400 shrink-0" />
                <p className="text-[11px] text-stone-500">
                  Après confirmation, vous serez redirigé vers la page de paiement sécurisée
                  MaishaPay pour saisir votre carte. Ses informations ne transitent jamais par Zariha.
                </p>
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

function ConfirmStep({ address, flatItems, total, serviceFee, fees, currency, payment, onBack, onEdit, onConfirm, isProcessing, hasOutOfStock }) {
  const itemCount = flatItems.reduce((n, i) => n + i.qty, 0);
  const op = OPERATORS_MAP[payment.operator];
  const isPayNowMobile = payment.payment_timing === "PAY_NOW" && payment.type === "mobile_money";

  return (
    <div className="space-y-6">
      {/* Articles */}
      <div>
        <h2 className="text-sm font-medium text-stone-900 mb-3">
          Récapitulatif ({itemCount} article{itemCount > 1 ? "s" : ""})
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
                {formatPrice(item.client_subtotal || item.subtotal, item.currency ?? currency)}
              </p>
            </div>
          ))}
          <div className="flex justify-between items-center px-4 py-3 bg-stone-50">
            <span className="text-xs font-medium text-stone-700">Total</span>
            <span className="text-sm font-semibold text-stone-900">{formatPrice(total, currency)}</span>
          </div>
          <ServiceFeeLine amount={serviceFee} fees={fees} currency={currency} className="px-4 pb-3 -mt-1 bg-stone-50" />
        </div>
      </div>

      {/* Mode de paiement */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-medium text-stone-900">Mode de paiement</h2>
          <button type="button" onClick={() => onEdit(1)} className="text-xs text-accent-600 hover:underline">Modifier</button>
        </div>
        <div className="border border-stone-100 p-4 space-y-3">
          {payment.payment_timing === "PAY_ON_DELIVERY" ? (
            <div className="flex items-start gap-3">
              <Mail size={16} strokeWidth={1.5} className="text-blue-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-stone-900">À la livraison</p>
                <p className="text-xs text-stone-500 mt-0.5">
                  En ligne (Mobile Money ou carte) avec le lien envoyé par email — valable jusqu'à 7 jours après la livraison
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
                    <p className="text-xs text-stone-500 font-mono">{formatDrcMobile(payment.phone)}</p>
                  </div>
                </>
              ) : payment.type === "card" ? (
                <>
                  {payment.cardType === "visa" ? <VisaLogo size="sm" /> : payment.cardType === "amex" ? <AmexLogo size="sm" /> : <MastercardLogo size="sm" />}
                  <div>
                    <p className="text-xs font-medium text-stone-900 capitalize">{payment.cardType}</p>
                    <p className="text-xs text-stone-500">Carte saisie sur la page sécurisée MaishaPay</p>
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

          {payment.payment_timing === "PAY_NOW" && payment.type === "card" && (
            <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 px-3 py-2.5 mt-2">
              <CreditCard size={13} strokeWidth={1.5} className="text-blue-500 mt-0.5 shrink-0" />
              <p className="text-[11px] text-blue-700">
                Vous serez redirigé vers la page de paiement sécurisée MaishaPay pour valider.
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
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-medium text-stone-900">Livraison à</h2>
          <button type="button" onClick={() => onEdit(0)} className="text-xs text-accent-600 hover:underline">Modifier</button>
        </div>
        <div className="border border-stone-100 p-4 text-xs text-stone-600">
          {address.label && <p className="font-medium text-stone-900 mb-1">{address.label}</p>}
          <p>{address.number} {address.street}</p>
          <p>{[address.commune, [address.postal_code, address.city].filter(Boolean).join(" "), address.province].filter(Boolean).join(", ")}</p>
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

const PAY_NOW_POLL_MAX_MS = 5 * 60 * 1000;

// ─── Step 3 — Résultat ───────────────────────────────────────────────────────

function SuccessStep({ orderId, orderCodes = {}, payment, paymentStatus, isGuest, onRetry, retrying, pollTimedOut, onCheckAgain, remainingShops = [] }) {
  const op = OPERATORS_MAP[payment?.operator];

  const isPaid       = paymentStatus === "PAID";
  const isPending    = paymentStatus === "PENDING";
  const isFailed     = paymentStatus === "FAILED";
  const isOnDelivery = paymentStatus === "PAY_ON_DELIVERY" || payment?.payment_timing === "PAY_ON_DELIVERY";
  // Après l'achat : les nouveautés (les produits consultés sont souvent ceux qu'on vient d'acheter)
  const suggested = useSuggestedProducts({ enabled: !isFailed, preferRecent: false });

  if (isFailed) {
    return (
      <div className="text-center py-10">
        <div className="w-14 h-14 flex items-center justify-center mx-auto mb-5 bg-red-50">
          <XCircle size={28} strokeWidth={1.5} className="text-red-500" />
        </div>
        <h2 className="text-lg font-light text-stone-900 tracking-wide mb-2">
          Paiement non abouti
        </h2>
        <p className="text-xs text-stone-500 mb-1">
          Votre commande a été créée mais le paiement n'a pas été confirmé.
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
            <li>Une demande est quand même arrivée sur votre téléphone ? Validez-la : la commande sera confirmée automatiquement</li>
            <li>Sinon, vérifiez votre numéro et le solde de votre compte, puis réessayez</li>
            <li>Sans paiement, la commande est annulée automatiquement au bout d'une heure</li>
            <li>Contactez le support si le problème persiste</li>
          </ul>
        </div>
        <div className="flex items-center justify-center gap-3">
          {onRetry && payment?.payment_timing === "PAY_NOW" && (
            <button
              onClick={onRetry}
              disabled={retrying}
              className="text-xs text-white bg-stone-900 px-5 py-2.5 hover:bg-stone-800 transition-colors disabled:opacity-50"
            >
              {retrying ? "Envoi…" : "Réessayer le paiement"}
            </button>
          )}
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
          ? "Merci pour votre commande. Vous la paierez en ligne avec le lien envoyé par email, avant ou après la réception."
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

      {payment?.type === "mobile_money" && op && !isOnDelivery && (
        <div className={cn(
          "inline-flex items-center gap-2 border px-4 py-2 mb-3",
          isPaid    ? "bg-green-50 border-green-100"
          : isPending ? "bg-amber-50 border-amber-100"
          : "bg-stone-50 border-stone-100"
        )}>
          <OperatorLogo op={op} size="sm" />
          <div className="text-left">
            <p className="text-xs text-stone-600">
              {op.name} · {formatDrcMobile(payment.phone)}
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
          <p className="text-[11px] text-blue-800 font-medium mb-1">Lien de paiement envoyé par email</p>
          <p className="text-[10px] text-blue-700 leading-relaxed">
            Le moment venu, ouvrez-le et choisissez Mobile Money ou carte. Il reste valable
            jusqu'à 7 jours après la livraison.
          </p>
        </div>
      )}

      {isPending && (
        <div className="mx-auto max-w-xs bg-amber-50 border border-amber-200 px-4 py-3 mb-4 text-left">
          <p className="text-[11px] text-amber-800 font-medium mb-1">
            {pollTimedOut ? "Confirmation pas encore reçue" : "Transaction en attente"}
          </p>
          <p className="text-[10px] text-amber-700 leading-relaxed">
            {pollTimedOut
              ? "Si vous avez validé le paiement sur votre téléphone, la commande sera confirmée automatiquement et vous recevrez un email. Vous pouvez fermer cette page."
              : "Si vous avez été débité mais la transaction n'est pas confirmée, conservez votre preuve de débit et contactez-nous."}
          </p>
          {pollTimedOut && onCheckAgain && (
            <button
              type="button"
              onClick={onCheckAgain}
              className="mt-2 text-[10px] font-medium text-amber-900 underline underline-offset-2"
            >
              Vérifier à nouveau
            </button>
          )}
        </div>
      )}

      {remainingShops.length > 0 && (
        <div className="mx-auto max-w-xs bg-stone-50 border border-stone-200 px-4 py-3 mb-4 text-left">
          <p className="text-[11px] text-stone-800 font-medium mb-1">Il vous reste des articles dans votre panier</p>
          <p className="text-[10px] text-stone-600 leading-relaxed mb-2">
            Chez {remainingShops.map((t) => t.tenant_name).join(", ")}. Chaque boutique se commande séparément.
          </p>
          <Link to={ROUTES.CART} className="text-[11px] font-medium text-stone-900 underline underline-offset-2">
            Retour au panier
          </Link>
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

      <ProductRail
        compact
        className="mt-14 pt-10 border-t border-stone-100 text-left"
        eyebrow={suggested.eyebrow}
        title={suggested.title}
        products={suggested.products}
        isLoading={suggested.isLoading}
      />
    </div>
  );
}

// Statut global d'un checkout multi-boutiques : payé si tout est payé, refusé
// si un paiement a échoué (relançable), sinon en attente.
function aggregateStatus(payments) {
  if (payments.length === 0) return "FAILED";
  if (payments.every((p) => p.status === "PAID")) return "PAID";
  if (payments.some((p) => p.status === "FAILED" || p.status === "UNPAID")) return "FAILED";
  return "PENDING";
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { data: cart, isLoading, isError, error } = useCartQuery();
  const user = useAuthStore((s) => s.user);
  const isGuest = !user && location.state?.isGuest;

  const [searchParams] = useSearchParams();
  const urlStep = Math.max(0, STEP_KEYS.indexOf(searchParams.get("etape")));
  const [maxStep, setMaxStep] = useState(0);   // étape la plus avancée atteinte
  const [completed, setCompleted] = useState(false);
  // Pas d'accès direct à une étape non atteinte (ex. rechargement) ; après la commande, on reste sur le résultat
  const step = completed ? 3 : Math.min(urlStep, maxStep);

  // Avancer = nouvelle entrée d'historique ; reculer = retour d'historique (comme le bouton du navigateur)
  const goTo = (target) => {
    if (target < step) { navigate(target - step); return; }
    setMaxStep((m) => Math.max(m, target));
    navigate({ search: `?etape=${STEP_KEYS[target]}` }, { state: location.state, replace: target === 3 });
  };
  const finish = () => { setCompleted(true); goTo(3); };

  useEffect(() => {
    if (completed ? urlStep !== 3 : urlStep > maxStep) {
      navigate({ search: `?etape=${STEP_KEYS[completed ? 3 : maxStep]}` }, { state: location.state, replace: true });
    }
  }, [completed, urlStep, maxStep]); // eslint-disable-line react-hooks/exhaustive-deps

  const [address, setAddress] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [orderCodes, setOrderCodes] = useState({});
  const [paymentStatus, setPaymentStatus] = useState(null);
  // PAY_NOW : un paiement par commande (une par boutique) — { order_id, payment_id, status }
  const [payNowPayments, setPayNowPayments] = useState([]);
  const [retrying, setRetrying] = useState(false);
  // Le polling s'arrête au bout de PAY_NOW_POLL_MAX_MS (la confirmation continue
  // côté serveur : réconciliation en arrière-plan + email au client).
  const pollStartRef = useRef(null);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const [guestInfo, setGuestInfo] = useState({
    first_name: "", last_name: "", email: "",
    street: "", city: "", commune: "", postal_code: "", province: "",
  });

  const [payment, setPayment] = useState({
    type:           "mobile_money",
    country:        "CD",
    prefix:         "+243",
    operator:       null,
    phone:          "",
    cardType:       "visa",
    contactPhone:   "",   // carte sans téléphone sur le compte : numéro international saisi
    payment_timing: "PAY_ON_DELIVERY",
  });

  // Une commande = une boutique : le reste du panier attend son tour.
  const shop      = resolveCheckoutGroup(cart?.tenants, location.state?.tenantId);
  const [orderedTenantId, setOrderedTenantId] = useState(null);
  const flatItems = shop?.items ?? [];
  const itemCount = flatItems.reduce((n, i) => n + i.qty, 0);
  // Total client de cette boutique : frais de service inclus (calculés par le serveur)
  const total    = shop?.total || shop?.subtotal || 0;
  const serviceFee = shop?.service_fee ?? 0;
  const currency = cart?.currency ?? "USD";
  const hasOutOfStock = flatItems.some(
    (item) => item.stock !== null && item.stock !== undefined && item.stock < item.qty
  );

  // Email du client (pour affichage dans PAY_ON_DELIVERY et appel API)
  const customerEmail = user?.email ?? (isGuest ? guestInfo.email : null);

  useEffect(() => {
    const titles = ["Adresse de livraison", "Mode de paiement", "Confirmation", "Commande confirmée"];
    document.title = `${titles[step] ?? "Commande"} — Zariha`;
    return () => { document.title = "Zariha"; };
  }, [step]);

  const handleConfirm = async () => {
    setIsProcessing(true);
    let checkoutRes = null;
    try {
      const isPayOnDeliveryChoice = payment.payment_timing === "PAY_ON_DELIVERY";
      // Téléphone de contact (carte / lien à la livraison) : compte, sinon saisi
      const contactPhone =
        (user?.phone_number && isValidPhone(user.phone_number) ? normalizePhone(user.phone_number) : null)
        ?? (isValidPhone(payment.contactPhone) ? normalizePhone(payment.contactPhone) : null);
      // À la livraison, le mode est choisi au moment de payer : rien à enregistrer ici
      const paymentMethod = isPayOnDeliveryChoice
        ? null
        : payment.type === "mobile_money"
        ? { method: "mobile_money", operator: payment.operator, phone: normalizeDrcMobile(payment.phone) }
        : { method: "card", card_type: payment.cardType, phone: contactPhone };

      const customerSnapshot = isGuest
        ? { first_name: titleName(guestInfo.first_name), last_name: titleName(guestInfo.last_name), email: normalizeEmail(guestInfo.email) }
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
        shop?.tenant_id,
        total,
      );
      setOrderedTenantId(shop?.tenant_id ?? null);

      const allOrderIds = checkoutRes.orders?.map((o) => o.order_id) ?? [];
      setOrderId(allOrderIds.length === 1 ? allOrderIds[0] : allOrderIds);

      const codeMap = {};
      for (const o of checkoutRes.orders ?? []) {
        if (o.order_code) codeMap[o.order_id] = o.order_code;
      }
      setOrderCodes(codeMap);

      // 2. Initiation paiement
      const customerName  = isGuest
        ? `${titleName(guestInfo.first_name)} ${titleName(guestInfo.last_name)}`.trim()
        : user ? `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim() : null;

      let finalStatus = null;
      let cardPageUrl = null;
      const cardPayments = [];
      const payNowList = [];
      const isPayNow = payment.payment_timing === "PAY_NOW";
      const isMobile = payment.type === "mobile_money";
      const isCard   = payment.type === "card";

      if (isPayNow && checkoutRes.orders?.length > 0) {
        // PAY_NOW :
        // - Mobile Money v2 : asynchrone → PENDING, confirmé par callback POST
        //   (polling du statut ci-dessous).
        // - Carte v3 : PENDING + payment_page_url → redirection vers la page
        //   sécurisée MaishaPay (callback GET + Transaction Lookup confirment).
        for (const order of checkoutRes.orders) {
          let payRes;
          try {
            payRes = await paymentApi.initiate({
              order_id:          order.order_id,
              user_id:           user?.id ?? null,
              tenant_id:         order.tenant_id,
              amount:            order.subtotal,
              currency:          currency,
              payment_method:    isMobile ? "MOBILE_MONEY" : "CARD",
              payment_timing:    "PAY_NOW",
              phone_number:      isMobile ? normalizeDrcMobile(payment.phone) : contactPhone,
              operator:          isMobile ? payment.operator : null,
              card_type:         isCard ? payment.cardType : null,
              customer_email:    customerEmail,
              customer_name:     customerName,
              customer_address:  `${address?.number ?? ""} ${address?.street ?? ""}`.trim() || null,
              customer_city:     address?.city ?? null,
              order_code:        order.order_code,
            });
          } catch {
            // Fournisseur indisponible pour cette commande : relançable ensuite.
            payNowList.push({ order_id: order.order_id, payment_id: null, status: "FAILED" });
            continue;
          }
          payNowList.push({ order_id: order.order_id, payment_id: payRes.id, status: payRes.status });
          // Carte : une page MaishaPay par commande (une par boutique). On ouvre
          // la première ; la page de retour propose de payer les suivantes.
          if (isCard && payRes.payment_page_url) {
            if (!cardPageUrl) cardPageUrl = payRes.payment_page_url;
            cardPayments.push({
              payment_id: payRes.id,
              order_code: order.order_code,
              url: payRes.payment_page_url,
            });
          }
        }
        setPayNowPayments(payNowList);
        finalStatus = aggregateStatus(payNowList);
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
            // Mode (Mobile Money / carte) choisi par le client sur le lien, au moment de payer
            payment_timing: "PAY_ON_DELIVERY",
            phone_number:   contactPhone,
            customer_email: customerEmail,
            customer_name:  customerName,
            customer_address: `${address?.number ?? ""} ${address?.street ?? ""}`.trim() || null,
            customer_city:  address?.city ?? null,
            order_code:     order.order_code,
          });
        }
        finalStatus = "PAY_ON_DELIVERY";
      } else {
        // PAY_ON_DELIVERY sans email à notifier (guest sans email) ou aucune commande.
        finalStatus = "PAY_ON_DELIVERY";
      }

      setPaymentStatus(finalStatus);
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      finish();

      // Carte PAY_NOW : redirection immédiate vers la page de paiement sécurisée.
      if (cardPageUrl) {
        savePendingCardPayments(cardPayments);
        window.location.href = cardPageUrl;
      }
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (err?.response?.status === 409 && !checkoutRes && typeof detail === "string" && detail.startsWith("Le prix a changé")) {
        // Taux de frais ou prix modifiés depuis l'affichage : rien n'a été commandé ni débité.
        // On recharge le panier pour montrer le nouveau total ; le client reconfirme.
        toast.error(detail, { duration: 8000 });
        queryClient.invalidateQueries({ queryKey: ["cart"] });
      } else if (err?.response?.status === 409 && !checkoutRes) {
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
        finish();
      } else {
        toast.error(
          apiErrorMessage(err, "Une erreur est survenue lors de la commande"),
          { duration: 6000 }
        );
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // PAY_NOW mobile money (v2 asynchrone) : statut de CHAQUE paiement interrogé
  // toutes les 5s via l'endpoint public (invités compris), qui vérifie aussi
  // chez MaishaPay si le callback n'est pas arrivé.
  const pollPayNow =
    payment.payment_timing === "PAY_NOW" &&
    payment.type === "mobile_money" &&
    payNowPayments.some((p) => p.payment_id && p.status === "PENDING");

  useEffect(() => {
    if (!pollPayNow) return undefined;
    if (pollStartRef.current === null) pollStartRef.current = Date.now();
    if (Date.now() - pollStartRef.current > PAY_NOW_POLL_MAX_MS) {
      setPollTimedOut(true);
      return undefined;
    }
    const timer = setInterval(async () => {
      const updated = await Promise.all(payNowPayments.map(async (p) => {
        if (!p.payment_id || p.status !== "PENDING") return p;
        try {
          const res = await paymentApi.getReturnStatus(p.payment_id);
          return { ...p, status: res.status };
        } catch {
          return p; // transitoire — on continue de poller
        }
      }));
      setPayNowPayments(updated);
      setPaymentStatus(aggregateStatus(updated));
    }, 5000);
    return () => clearInterval(timer);
  }, [pollPayNow, payNowPayments]);

  // Nouvelle tentative des paiements refusés (même numéro / même carte).
  const retryFailedPayments = async () => {
    setRetrying(true);
    pollStartRef.current = null;
    setPollTimedOut(false);
    let nextCardUrl = null;
    const updated = await Promise.all(payNowPayments.map(async (p) => {
      if (p.status !== "FAILED" && p.status !== "UNPAID") return p;
      try {
        const res = await paymentApi.retryByOrder(p.order_id);
        if (res.payment_page_url && !nextCardUrl) nextCardUrl = res.payment_page_url;
        return { ...p, status: res.status };
      } catch (err) {
        toast.error(apiErrorMessage(err, "Nouvelle tentative impossible"));
        return p;
      }
    }));
    setRetrying(false);
    setPayNowPayments(updated);
    setPaymentStatus(aggregateStatus(updated));
    if (payment.type === "card" && nextCardUrl) window.location.href = nextCardUrl;
  };

  const cartGone = isError && error?.response?.status === 404;
  // Boutiques encore dans le panier après cette commande
  const remainingShops = completed
    ? (cart?.tenants ?? []).filter((t) => t.tenant_id !== orderedTenantId)
    : [];

  // Plusieurs boutiques et aucune choisie (accès direct, nouvel onglet) → au panier
  if (!isLoading && !shop && (cart?.tenants?.length ?? 0) > 1 && step < 3) {
    return <Navigate to={ROUTES.CART} replace />;
  }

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

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to={ROUTES.HOME} className="text-sm font-semibold tracking-[0.12em] uppercase text-stone-900 flex items-center">
          <CheckoutBrand />
        </Link>
        <span className="flex items-center gap-1.5 text-xs text-stone-400">
          <Shield size={12} strokeWidth={1.5} className="text-accent-500" />
          Paiement sécurisé
        </span>
      </header>

      {/* Stepper */}
      <div className="bg-white border-b border-stone-100 px-6 py-5 flex flex-col items-center gap-2">
        <div className="w-full max-w-lg">
          <Stepper steps={STEPS} current={step} onStepClick={step < 3 ? goTo : undefined} />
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
              {shop?.tenant_name ? `${shop.tenant_name} · ` : ""}
              {itemCount} article{itemCount > 1 ? "s" : ""}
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
          {step === 0 && (
            <AddressStep
              userId={user?.id}
              selected={address}
              onSelect={setAddress}
              onNext={() => goTo(1)}
              isGuest={isGuest}
              guestInfo={guestInfo}
              onGuestInfoChange={setGuestInfo}
            />
          )}
          {step === 1 && (
            <PaymentStep
              payment={payment}
              onChange={setPayment}
              onNext={() => goTo(2)}
              onBack={() => goTo(0)}
              customerEmail={customerEmail}
              currency={currency}
              userPhone={user?.phone_number}
            />
          )}
          {step === 2 && (
            <ConfirmStep
              address={address}
              flatItems={flatItems}
              total={total}
              serviceFee={serviceFee}
              fees={cart?.fees}
              currency={currency}
              payment={payment}
              onBack={() => goTo(1)}
              onEdit={goTo}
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
              onRetry={retryFailedPayments}
              retrying={retrying}
              isGuest={isGuest}
              pollTimedOut={pollTimedOut}
              remainingShops={remainingShops}
              onCheckAgain={() => { pollStartRef.current = null; setPollTimedOut(false); setPayNowPayments((list) => [...list]); }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
