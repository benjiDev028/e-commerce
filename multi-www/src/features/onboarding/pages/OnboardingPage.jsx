import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Store, ArrowRight, ArrowLeft, CheckCircle, Clock, XCircle, Mail, ShieldCheck, FileText, X } from "lucide-react";
import { shopApplicationApi } from "../../../lib/api/shop_application.api";
import { tenantApi } from "../../../lib/api/tenant.api";
import { useAuthStore } from "../../../store/authStore";
import { refreshSellerSession } from "../sellerSession";
import { ROUTES } from "../../../constants/routes";
import { SHOP_CATEGORIES } from "../../../constants/shopCategories";
import { cn } from "../../../utils/cn";
import { OnboardingBrand } from "../../../components/common/Brand";
import PhoneInput from "../../../components/ui/PhoneInput";
import { PHONE_ERROR, isValidPhone, normalizePhone } from "../../../utils/identity";
import { apiErrorMessage } from "../../../utils/apiErrors";
import { authErrorMessage } from "../../../utils/authErrors";
import { authApi } from "../../../lib/api/auth.api";

const STEPS = ["Boutique", "Identité"];

const ID_DOCUMENTS = [
  { value: "voter_card",     label: "Carte d'électeur",   twoSided: true },
  { value: "national_id",    label: "Carte d'identité",   twoSided: true },
  { value: "passport",       label: "Passeport",          twoSided: false },
  { value: "driver_license", label: "Permis de conduire", twoSided: true },
];
const ID_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const ID_MAX_SIZE = 5 * 1024 * 1024;

function isTwoSided(type) {
  return ID_DOCUMENTS.find((d) => d.value === type)?.twoSided ?? false;
}

function fileError(file) {
  if (!file) return "Fichier requis";
  if (!ID_ACCEPT.split(",").includes(file.type)) return "Formats acceptés : jpg, png, webp ou pdf";
  if (file.size > ID_MAX_SIZE) return "5 Mo maximum";
  return null;
}

const errorMessage = (err) => apiErrorMessage(err, "Votre candidature n'a pas pu être envoyée. Réessayez.");

function FilePicker({ id, label, file, error, onChange }) {
  return (
    <Field label={label} id={id} error={error} required>
      <label
        htmlFor={id}
        className={cn(
          "flex items-center gap-3 border border-dashed px-4 py-3 text-sm cursor-pointer transition-colors",
          error ? "border-red-400" : file ? "border-stone-400 bg-stone-50" : "border-stone-200 hover:border-stone-500"
        )}
      >
        <FileText size={16} strokeWidth={1.5} className="text-stone-400 shrink-0" />
        <span className={cn("truncate", file ? "text-stone-900" : "text-stone-400")}>
          {file ? file.name : "Choisir une photo ou un PDF"}
        </span>
      </label>
      <input
        id={id}
        type="file"
        accept={ID_ACCEPT}
        className="sr-only"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </Field>
  );
}

function Field({ label, id, error, hint, required, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-stone-700">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-stone-400">{hint}</p>}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function StepIndicator({ current }) {
  return (
    <div className="flex items-center justify-center gap-2">
      {STEPS.map((label, i) => (
        <div key={i} className="flex items-center gap-2">
          <div className={cn(
            "flex items-center justify-center w-7 h-7 text-xs font-medium transition-colors",
            i < current
              ? "bg-stone-900 text-white"
              : i === current
              ? "bg-stone-900 text-white"
              : "bg-stone-100 text-stone-400"
          )}>
            {i < current ? <CheckCircle size={13} strokeWidth={2} /> : i + 1}
          </div>
          <span className={cn(
            "text-xs hidden sm:block",
            i === current ? "text-stone-900 font-medium" : "text-stone-400"
          )}>
            {label}
          </span>
          {i < STEPS.length - 1 && (
            <div className={cn(
              "w-8 h-px mx-1",
              i < current ? "bg-stone-900" : "bg-stone-200"
            )} />
          )}
        </div>
      ))}
    </div>
  );
}

const inputCls = (error) =>
  `w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors ${
    error ? "border-red-400" : "border-stone-200"
  }`;

// ─── Vérification de l'e-mail, sans quitter la candidature ──────────────────

function EmailCodeCard({ email, onVerified }) {
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const send = useMutation({ mutationFn: () => authApi.sendVerification(email) });
  const verify = useMutation({
    mutationFn: () => authApi.verifyEmail({ email, code: code.trim().toUpperCase() }),
    onSuccess: onVerified,
  });

  // Code envoyé dès l'arrivée ; renvoi possible après 60 s
  useEffect(() => { send.mutate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!send.isSuccess) return undefined;
    setResendIn(60);
    const t = setInterval(() => setResendIn((v) => (v <= 1 ? (clearInterval(t), 0) : v - 1)), 1000);
    return () => clearInterval(t);
  }, [send.isSuccess, send.submittedAt]);

  const valid = /^[A-Z0-9]{8}$/i.test(code.trim());

  return (
    <div className="bg-white border border-stone-100 p-8 md:p-10">
      <div className="flex items-center justify-center w-12 h-12 bg-stone-900 mb-8">
        <Mail size={22} strokeWidth={1.5} className="text-white" />
      </div>
      <h1 className="text-2xl font-light text-stone-900 mb-1">Confirmez votre e-mail</h1>
      <p className="text-sm text-stone-500 mb-8">
        Nous avons envoyé un code à 8 caractères à{" "}
        <span className="font-medium text-stone-700">{email}</span>.
      </p>
      <form
        onSubmit={(e) => { e.preventDefault(); if (valid) verify.mutate(); }}
        className="flex flex-col gap-5"
      >
        <Field label="Code de vérification" id="email_code" required>
          <input
            id="email_code"
            type="text"
            maxLength={8}
            autoFocus
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="AB12CD34"
            className={cn(inputCls(verify.error), "tracking-[0.3em] text-center uppercase")}
          />
        </Field>
        {(verify.error || send.error) && (
          <p className="text-xs text-red-500 bg-red-50 border border-red-100 px-4 py-3">
            {verify.error
              ? authErrorMessage(verify.error, "Code invalide ou expiré.")
              : authErrorMessage(send.error, "L'envoi du code a échoué. Réessayez.")}
          </p>
        )}
        <button
          type="submit"
          disabled={!valid || verify.isPending}
          className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 flex items-center justify-center gap-3"
        >
          {verify.isPending ? "Vérification…" : <>Continuer <ArrowRight size={14} strokeWidth={1.5} /></>}
        </button>
        <p className="text-xs text-center text-stone-400">
          {resendIn > 0 ? (
            <>Pas reçu ? Renvoyer dans {resendIn} s</>
          ) : (
            <button
              type="button"
              onClick={() => send.mutate()}
              disabled={send.isPending}
              className="underline underline-offset-2 hover:text-stone-900"
            >
              Renvoyer le code
            </button>
          )}
        </p>
      </form>
    </div>
  );
}

// ─── Étape 1 : la boutique (nom, description, catégories) ───────────────────

function StepShop({ data, onChange, onNext }) {
  const [errors, setErrors] = useState({});
  const selected = data.categories ?? [];

  const toggle = (cat) => {
    if (selected.includes(cat)) onChange("categories", selected.filter((c) => c !== cat));
    else if (selected.length < 5) onChange("categories", [...selected, cat]);
  };

  const validate = () => {
    const e = {};
    if (!data.shop_name?.trim()) e.shop_name = "Le nom est requis";
    else if (data.shop_name.trim().length < 2) e.shop_name = "Au moins 2 caractères";
    else if (data.shop_name.trim().length > 128) e.shop_name = "Maximum 128 caractères";
    if (data.description && data.description.length > 500) e.description = "Maximum 500 caractères";
    if (selected.length < 1) e.categories = "Choisissez au moins 1 catégorie";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  return (
    <div className="flex flex-col gap-5">
      <Field label="Nom de la boutique" id="shop_name" error={errors.shop_name} required hint="Ce nom sera visible par tous les acheteurs.">
        <input
          id="shop_name"
          type="text"
          autoFocus
          value={data.shop_name ?? ""}
          onChange={(e) => onChange("shop_name", e.target.value)}
          placeholder="ex : La Petite Épicerie"
          className={inputCls(errors.shop_name)}
        />
      </Field>

      <Field label="Description" id="description" error={errors.description} hint="Quelques mots sur ce que vous vendez. (facultatif)">
        <div className="relative">
          <textarea
            id="description"
            rows={3}
            value={data.description ?? ""}
            onChange={(e) => onChange("description", e.target.value)}
            placeholder="Nous proposons des produits artisanaux fabriqués localement…"
            className={cn(inputCls(errors.description), "resize-none")}
          />
          <span className="absolute bottom-2 right-3 text-xs text-stone-300 pointer-events-none">
            {(data.description ?? "").length}/500
          </span>
        </div>
      </Field>

      <div>
        <p className="text-sm text-stone-700 font-medium mb-1">
          Que allez-vous vendre ? <span className="text-red-500">*</span>
        </p>
        <p className="text-xs text-stone-400 mb-3">
          1 à 5 catégories · <span className="font-medium text-stone-600">{selected.length}/5</span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {SHOP_CATEGORIES.map((cat) => {
            const checked = selected.includes(cat);
            const disabled = !checked && selected.length >= 5;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggle(cat)}
                disabled={disabled}
                className={cn(
                  "text-left px-3 py-2.5 text-sm border transition-colors",
                  checked
                    ? "bg-stone-900 text-white border-stone-900"
                    : disabled
                    ? "border-stone-100 text-stone-300 cursor-not-allowed"
                    : "border-stone-200 text-stone-700 hover:border-stone-500"
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>
        {errors.categories && <p className="text-xs text-red-500 mt-2">{errors.categories}</p>}
      </div>

      <button
        type="button"
        onClick={() => { if (validate()) onNext(); }}
        className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors flex items-center justify-center gap-3 mt-2"
      >
        Continuer <ArrowRight size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
}

// ─── Étape 2 : identité du responsable, puis envoi ──────────────────────────

function StepIdentity({ data, onChange, onBack, onSubmit, isPending, submitError, accountPhone }) {
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!data.business_type) e.business_type = "Sélectionnez un type";
    if (!accountPhone && data.phone && !isValidPhone(data.phone)) e.phone = PHONE_ERROR;
    if (!data.id_document_type) e.id_document_type = "Sélectionnez une pièce";
    const front = fileError(data.id_front);
    if (front) e.id_front = front;
    if (isTwoSided(data.id_document_type)) {
      const back = fileError(data.id_back);
      if (back) e.id_back = back;
    }
    if (!data.seller_terms_accepted) e.seller_terms_accepted = "Vous devez accepter les conditions vendeur";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  return (
    <div className="flex flex-col gap-5">
      <Field label="Vous êtes" id="business_type" error={errors.business_type} required>
        <div className="flex gap-3">
          {[
            { value: "individual", label: "Particulier" },
            { value: "company",    label: "Entreprise" },
          ].map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => onChange("business_type", value)}
              className={cn(
                "flex-1 py-3 text-sm border transition-colors",
                data.business_type === value
                  ? "bg-stone-900 text-white border-stone-900"
                  : "border-stone-200 text-stone-700 hover:border-stone-500"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </Field>

      {data.business_type === "company" && (
        <Field label="Numéro RCCM" id="rccm_number" hint="Registre du commerce, si vous l'avez. (facultatif)">
          <input
            id="rccm_number"
            type="text"
            value={data.rccm_number ?? ""}
            onChange={(e) => onChange("rccm_number", e.target.value)}
            placeholder="CD/KIN/RCCM/24-B-01234"
            className={inputCls(false)}
          />
        </Field>
      )}

      {/* Pièce d'identité */}
      <div className="border border-stone-100 bg-stone-50/60 p-4 flex flex-col gap-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck size={16} strokeWidth={1.5} className="text-stone-500 mt-0.5 shrink-0" />
          <p className="text-xs text-stone-500 leading-relaxed">
            <span className="font-medium text-stone-700">Pièce d'identité du responsable.</span>{" "}
            Elle sert uniquement à vérifier votre identité avant d'activer la boutique et les versements.
            Elle n'est visible que par notre équipe et supprimée si la demande est refusée.
          </p>
        </div>
        <Field label="Type de pièce" id="id_document_type" error={errors.id_document_type} required>
          <select
            id="id_document_type"
            value={data.id_document_type ?? ""}
            onChange={(e) => {
              onChange("id_document_type", e.target.value);
              if (!isTwoSided(e.target.value)) onChange("id_back", null);
            }}
            className={cn(inputCls(errors.id_document_type), "bg-white")}
          >
            <option value="" disabled>Sélectionnez…</option>
            {ID_DOCUMENTS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </Field>
        {data.id_document_type && (
          <FilePicker
            id="id_front"
            label={isTwoSided(data.id_document_type) ? "Recto" : "Page d'identité"}
            file={data.id_front}
            error={errors.id_front}
            onChange={(f) => onChange("id_front", f)}
          />
        )}
        {isTwoSided(data.id_document_type) && (
          <FilePicker
            id="id_back"
            label="Verso"
            file={data.id_back}
            error={errors.id_back}
            onChange={(f) => onChange("id_back", f)}
          />
        )}
      </div>

      {/* Téléphone déjà dans le compte : pas redemandé */}
      {!accountPhone && (
        <Field label="Téléphone" id="phone" error={errors.phone} hint="Facultatif">
          <PhoneInput
            id="phone"
            value={data.phone ?? ""}
            onChange={(v) => onChange("phone", v)}
            invalid={!!errors.phone}
            inputClassName="py-3"
          />
        </Field>
      )}

      {/* Conditions vendeur */}
      <div>
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-stone-900 shrink-0"
            checked={data.seller_terms_accepted}
            onChange={(e) => onChange("seller_terms_accepted", e.target.checked)}
          />
          <span className="text-xs text-stone-500 leading-relaxed">
            J'ai lu et j'accepte les{" "}
            <a href="/conditions-vendeur" target="_blank" rel="noreferrer" className="underline">
              Conditions vendeur
            </a>
            .
          </span>
        </label>
        {errors.seller_terms_accepted && (
          <p className="text-xs text-red-500 mt-1">{errors.seller_terms_accepted}</p>
        )}
      </div>

      {submitError && (
        <p className="text-xs text-red-500 bg-red-50 border border-red-100 px-4 py-3">
          {errorMessage(submitError)}
        </p>
      )}

      <div className="flex gap-3 mt-2">
        <button
          type="button"
          onClick={onBack}
          disabled={isPending}
          className="flex items-center gap-2 px-5 py-3.5 text-xs font-medium text-stone-500 border border-stone-200 hover:border-stone-500 transition-colors disabled:opacity-40"
        >
          <ArrowLeft size={14} strokeWidth={1.5} /> Retour
        </button>
        <button
          type="button"
          onClick={() => { if (validate()) onSubmit(); }}
          disabled={isPending}
          className="flex-1 bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-3"
        >
          {isPending ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Envoi en cours…
            </>
          ) : (
            <>Envoyer ma demande <ArrowRight size={14} strokeWidth={1.5} /></>
          )}
        </button>
      </div>
    </div>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [step, setStep] = useState(0);
  const [reapply, setReapply] = useState(false);
  const [activating, setActivating] = useState(false);
  const [formData, setFormData] = useState({
    shop_name: "", description: "", categories: [],
    business_type: "", phone: "",
    rccm_number: "", id_document_type: "", id_front: null, id_back: null,
    seller_terms_accepted: false,
  });

  // Owner ayant déjà une boutique → dashboard. Un client n'a pas accès à /tenants/me.
  const { data: existingTenant, isLoading: checkingTenant } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    enabled: user?.role === "owner",
    retry: false,
    meta: { silentError: true },
  });

  // Boutique fermée : le vendeur refait une demande, l'ancienne boutique sera rouverte
  const closedShop = existingTenant?.status === "deleted" ? existingTenant : null;

  useEffect(() => {
    if (existingTenant && existingTenant.status !== "deleted") navigate(ROUTES.DASHBOARD, { replace: true });
  }, [existingTenant, navigate]);

  // Propose l'ancien nom de la boutique fermée
  useEffect(() => {
    if (closedShop) setFormData((prev) => (prev.shop_name ? prev : { ...prev, shop_name: closedShop.name }));
  }, [closedShop]);

  const { data: myApplications, isLoading: checkingApplications } = useQuery({
    queryKey: ["my-applications"],
    queryFn: shopApplicationApi.getMyApplications,
    retry: false,
    meta: { silentError: true },
  });

  // Dernière candidature : c'est elle qui décide de l'écran affiché.
  const latest = [...(myApplications ?? [])].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  )[0];
  const pendingApplication = latest?.status === "pending" ? latest : null;
  const rejectedApplication = latest?.status === "rejected" && !reapply ? latest : null;
  // Ancienne demande approuvée d'une boutique depuis fermée : on peut en refaire une
  const approvedApplication = latest?.status === "approved" && !closedShop ? latest : null;

  const onChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const { mutate: submitApplication, isPending, isSuccess, error } = useMutation({
    mutationFn: shopApplicationApi.submitApplication,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-applications"] }),
  });

  const handleSubmit = () => {
    const fd = new FormData();
    fd.append("data", JSON.stringify({
      shop_name: formData.shop_name.trim(),
      description: formData.description?.trim() || null,
      categories: formData.categories,
      business_type: formData.business_type,
      phone: normalizePhone(user?.phone_number || formData.phone),
      id_document_type: formData.id_document_type,
      rccm_number: formData.business_type === "company" ? formData.rccm_number.trim() || null : null,
      seller_terms_accepted: formData.seller_terms_accepted,
    }));
    fd.append("id_front", formData.id_front);
    if (isTwoSided(formData.id_document_type) && formData.id_back) fd.append("id_back", formData.id_back);
    submitApplication(fd);
  };

  // Candidature approuvée : le rôle owner est en base, on rafraîchit le token
  // pour qu'il le porte avant d'entrer dans le dashboard.
  const activateSellerSpace = async () => {
    setActivating(true);
    try {
      await refreshSellerSession(queryClient);
      navigate(ROUTES.DASHBOARD, { replace: true });
    } catch {
      toast.error("Reconnectez-vous pour accéder à votre espace vendeur.");
      setActivating(false);
    }
  };

  if (checkingTenant || checkingApplications) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-stone-300 border-t-stone-700 rounded-full animate-spin" />
      </div>
    );
  }

  const emailUnverified = user && !user.email_verified;
  const showForm = !isSuccess && !pendingApplication && !rejectedApplication && !approvedApplication && !emailUnverified;

  // Saisie en cours (pièces d'identité comprises) : perdue si on quitte.
  const hasDraft = Object.values(formData).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)));

  const leave = () => {
    if (showForm && hasDraft && !window.confirm("Quitter la candidature ? Les informations saisies seront perdues.")) return;
    navigate(ROUTES.HOME);
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to={ROUTES.HOME} onClick={(e) => { e.preventDefault(); leave(); }} aria-label="Retour à l'accueil">
          <OnboardingBrand />
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-xs text-stone-400 tracking-wide hidden sm:inline">
            Candidature boutique
          </span>
          <button
            type="button"
            onClick={leave}
            className="flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 border border-stone-200 hover:border-stone-400 px-3 py-1.5 transition-colors"
          >
            <X size={13} strokeWidth={1.5} />
            Quitter
          </button>
        </div>
      </header>

      {/* Stepper */}
      {showForm && (
        <div className="bg-white border-b border-stone-100 px-6 py-4 flex justify-center">
          <StepIndicator current={step} />
        </div>
      )}

      {/* Contenu */}
      <div className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">

          {approvedApplication ? (
            <div className="bg-white border border-stone-100 p-10 text-center">
              <div className="flex items-center justify-center mb-6">
                <CheckCircle size={48} strokeWidth={1.5} className="text-green-500" />
              </div>
              <h2 className="text-2xl font-light text-stone-900 mb-2">Boutique approuvée</h2>
              <p className="text-sm text-stone-500 leading-relaxed mb-8">
                <span className="font-medium text-stone-700">"{approvedApplication.shop_name}"</span>{" "}
                est validée. Vous pouvez configurer votre boutique et ajouter vos produits.
              </p>
              <button
                onClick={activateSellerSpace}
                disabled={activating}
                className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-3"
              >
                Accéder à mon espace vendeur <ArrowRight size={14} strokeWidth={1.5} />
              </button>
            </div>
          ) : pendingApplication && !isSuccess ? (
            <div className="bg-white border border-stone-100 p-10 text-center">
              <div className="flex items-center justify-center mb-6">
                <Clock size={48} strokeWidth={1.5} className="text-amber-500" />
              </div>
              <h2 className="text-2xl font-light text-stone-900 mb-2">Demande en cours</h2>
              <p className="text-sm text-stone-500 leading-relaxed">
                Votre demande pour{" "}
                <span className="font-medium text-stone-700">"{pendingApplication.shop_name}"</span>{" "}
                est en cours d'examen. Nous vous contacterons sous 48h.
              </p>
              <Link to={ROUTES.HOME} className="inline-block mt-6 text-xs text-stone-500 hover:text-stone-900 underline underline-offset-2">
                Retour à l'accueil
              </Link>
            </div>
          ) : rejectedApplication && !isSuccess ? (
            <div className="bg-white border border-stone-100 p-10 text-center">
              <div className="flex items-center justify-center mb-6">
                <XCircle size={48} strokeWidth={1.5} className="text-red-500" />
              </div>
              <h2 className="text-2xl font-light text-stone-900 mb-2">Demande refusée</h2>
              <p className="text-sm text-stone-500 leading-relaxed mb-4">
                Votre demande pour{" "}
                <span className="font-medium text-stone-700">"{rejectedApplication.shop_name}"</span>{" "}
                n'a pas été acceptée.
              </p>
              {rejectedApplication.admin_notes && (
                <p className="text-sm text-stone-700 bg-stone-50 border border-stone-100 px-4 py-3 text-left mb-8">
                  {rejectedApplication.admin_notes}
                </p>
              )}
              <button
                onClick={() => { setReapply(true); setStep(0); }}
                className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors"
              >
                Refaire une demande
              </button>
              <Link to={ROUTES.HOME} className="inline-block mt-6 text-xs text-stone-500 hover:text-stone-900 underline underline-offset-2">
                Retour à l'accueil
              </Link>
            </div>
          ) : isSuccess ? (
            /* Succès */
            <div className="bg-white border border-stone-100 p-10 text-center">
              <div className="flex items-center justify-center mb-6">
                <CheckCircle size={48} strokeWidth={1.5} className="text-green-500" />
              </div>
              <h2 className="text-2xl font-light text-stone-900 mb-2">Demande envoyée !</h2>
              <p className="text-sm text-stone-500 leading-relaxed">
                L'équipe examinera votre dossier sous 48h.<br />
                Vous recevrez un email dès qu'il sera traité.
              </p>
              <Link to={ROUTES.HOME} className="inline-block mt-6 text-xs text-stone-500 hover:text-stone-900 underline underline-offset-2">
                Retour à l'accueil
              </Link>
            </div>
          ) : emailUnverified ? (
            <EmailCodeCard
              email={user.email}
              onVerified={async () => {
                try { setUser(await authApi.me()); }
                catch { setUser({ ...user, email_verified: true }); }
              }}
            />
          ) : (
            /* Formulaire multi-étapes */
            <div className="bg-white border border-stone-100 p-8 md:p-10">
              <div className="flex items-center justify-center w-12 h-12 bg-stone-900 mb-8">
                <Store size={22} strokeWidth={1.5} className="text-white" />
              </div>

              <h1 className="text-2xl font-light text-stone-900 mb-1">
                {step === 0 ? "Votre boutique" : "Votre identité"}
              </h1>
              <p className="text-sm text-stone-500 mb-8">
                {step === 0
                  ? `${user?.first_name ? `Bienvenue ${user.first_name} — ` : ""}Présentez votre boutique.`
                  : "Dernière étape avant l'envoi de votre demande."}
              </p>

              {closedShop && step === 0 && (
                <p className="text-xs text-green-800 bg-green-50 border border-green-200 px-4 py-3 mb-6 leading-relaxed">
                  Vous aviez la boutique « {closedShop.name} ». Si votre demande est acceptée, elle sera
                  rouverte avec ses avis et son historique. Vos anciens articles resteront masqués : vous
                  les remettrez en ligne après avoir vérifié prix et stock.
                </p>
              )}

              {step === 0 ? (
                <StepShop data={formData} onChange={onChange} onNext={() => setStep(1)} />
              ) : (
                <StepIdentity
                  data={formData}
                  onChange={onChange}
                  onBack={() => setStep(0)}
                  onSubmit={handleSubmit}
                  isPending={isPending}
                  submitError={error}
                  accountPhone={user?.phone_number}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
