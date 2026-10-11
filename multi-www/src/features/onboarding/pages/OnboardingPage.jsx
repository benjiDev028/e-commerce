import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Store, ArrowRight, ArrowLeft, CheckCircle, Clock, XCircle, Mail, ShieldCheck, FileText, X } from "lucide-react";
import { shopApplicationApi } from "../../../lib/api/shop_application.api";
import { tenantApi } from "../../../lib/api/tenant.api";
import { useAuthStore } from "../../../store/authStore";
import { authApi } from "../../../lib/api/auth.api";
import { ROUTES } from "../../../constants/routes";
import { SHOP_CATEGORIES } from "../../../constants/shopCategories";
import { cn } from "../../../utils/cn";
import { OnboardingBrand } from "../../../components/common/Brand";
import PhoneInput from "../../../components/ui/PhoneInput";
import { PHONE_ERROR, formatPhone, isValidPhone, normalizePhone } from "../../../utils/identity";

const STEPS = ["Infos", "Catégories", "Business", "Récapitulatif"];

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

// FastAPI renvoie une chaîne ou, en 422, une liste d'erreurs de validation.
function errorMessage(err) {
  const detail = err?.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map((d) => d.msg?.replace(/^Value error, /, "")).join(" · ");
  return detail ?? "Une erreur est survenue. Veuillez réessayer.";
}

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

// ─── Étape 1 : Infos ─────────────────────────────────────────────────────────

function Step1({ data, onChange, onNext }) {
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!data.shop_name?.trim()) e.shop_name = "Le nom est requis";
    else if (data.shop_name.trim().length < 2) e.shop_name = "Au moins 2 caractères";
    else if (data.shop_name.trim().length > 128) e.shop_name = "Maximum 128 caractères";
    if (data.description && data.description.length > 500) e.description = "Maximum 500 caractères";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => { if (validate()) onNext(); };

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
          className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors ${
            errors.shop_name ? "border-red-400" : "border-stone-200"
          }`}
        />
      </Field>

      <Field label="Description" id="description" error={errors.description} hint="Décrivez votre boutique en quelques mots. (optionnel)">
        <div className="relative">
          <textarea
            id="description"
            rows={4}
            value={data.description ?? ""}
            onChange={(e) => onChange("description", e.target.value)}
            placeholder="Nous proposons des produits artisanaux fabriqués localement…"
            className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none ${
              errors.description ? "border-red-400" : "border-stone-200"
            }`}
          />
          <span className="absolute bottom-2 right-3 text-xs text-stone-300 pointer-events-none">
            {(data.description ?? "").length}/500
          </span>
        </div>
      </Field>

      <button
        type="button"
        onClick={handleNext}
        className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors flex items-center justify-center gap-3 mt-2"
      >
        Continuer <ArrowRight size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
}

// ─── Étape 2 : Catégories ────────────────────────────────────────────────────

function Step2({ data, onChange, onNext, onBack }) {
  const [error, setError] = useState("");
  const selected = data.categories ?? [];

  const toggle = (cat) => {
    if (selected.includes(cat)) {
      onChange("categories", selected.filter((c) => c !== cat));
    } else if (selected.length < 5) {
      onChange("categories", [...selected, cat]);
    }
  };

  const handleNext = () => {
    if (selected.length < 1) { setError("Sélectionnez au moins 1 catégorie"); return; }
    setError("");
    onNext();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm text-stone-700 font-medium mb-1">
          Catégories de votre boutique <span className="text-red-500">*</span>
        </p>
        <p className="text-xs text-stone-400 mb-4">
          Sélectionnez de 1 à 5 catégories.{" "}
          <span className="font-medium text-stone-600">{selected.length}/5</span>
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
                  "text-left px-4 py-3 text-sm border transition-colors",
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
        {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
      </div>

      <div className="flex gap-3 mt-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 px-5 py-3.5 text-xs font-medium text-stone-500 border border-stone-200 hover:border-stone-500 transition-colors"
        >
          <ArrowLeft size={14} strokeWidth={1.5} /> Retour
        </button>
        <button
          type="button"
          onClick={handleNext}
          className="flex-1 bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors flex items-center justify-center gap-3"
        >
          Continuer <ArrowRight size={14} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}

// ─── Étape 3 : Business ──────────────────────────────────────────────────────

function Step3({ data, onChange, onNext, onBack, accountPhone }) {
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!data.business_type) e.business_type = "Sélectionnez un type";
    if (!data.motivation?.trim()) e.motivation = "La motivation est requise";
    else if (data.motivation.trim().length < 30) e.motivation = "Au moins 30 caractères";
    if (!accountPhone && data.phone && !isValidPhone(data.phone)) e.phone = PHONE_ERROR;
    if (data.website && !/^https?:\/\//i.test(data.website)) {
      e.website = "URL invalide (commencer par http:// ou https://)";
    }
    if (data.business_type === "company" && !data.rccm_number?.trim()) {
      e.rccm_number = "Le numéro RCCM est obligatoire pour une entreprise";
    }
    if (!data.id_document_type) e.id_document_type = "Sélectionnez une pièce";
    const front = fileError(data.id_front);
    if (front) e.id_front = front;
    if (isTwoSided(data.id_document_type)) {
      const back = fileError(data.id_back);
      if (back) e.id_back = back;
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => { if (validate()) onNext(); };

  return (
    <div className="flex flex-col gap-5">
      <Field label="Type de profil" id="business_type" error={errors.business_type} required>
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
        {errors.business_type && <p className="text-xs text-red-500">{errors.business_type}</p>}
      </Field>

      {data.business_type === "company" && (
        <Field label="Numéro RCCM" id="rccm_number" error={errors.rccm_number} required hint="Registre du commerce de votre entreprise.">
          <input
            id="rccm_number"
            type="text"
            value={data.rccm_number ?? ""}
            onChange={(e) => onChange("rccm_number", e.target.value)}
            placeholder="CD/KIN/RCCM/24-B-01234"
            className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors ${
              errors.rccm_number ? "border-red-400" : "border-stone-200"
            }`}
          />
        </Field>
      )}

      <Field label="Votre motivation" id="motivation" error={errors.motivation} required hint="Pourquoi souhaitez-vous ouvrir une boutique ? (min. 30 caractères)">
        <div className="relative">
          <textarea
            id="motivation"
            rows={5}
            value={data.motivation ?? ""}
            onChange={(e) => onChange("motivation", e.target.value)}
            placeholder="Je souhaite vendre mes créations artisanales et développer mon activité en ligne…"
            className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none ${
              errors.motivation ? "border-red-400" : "border-stone-200"
            }`}
          />
          <span className="absolute bottom-2 right-3 text-xs text-stone-300 pointer-events-none">
            {(data.motivation ?? "").length} car.
          </span>
        </div>
      </Field>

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
            className={`w-full border px-4 py-3 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-500 transition-colors ${
              errors.id_document_type ? "border-red-400" : "border-stone-200"
            }`}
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
        <Field label="Téléphone" id="phone" error={errors.phone} hint="Optionnel">
          <PhoneInput
            id="phone"
            value={data.phone ?? ""}
            onChange={(v) => onChange("phone", v)}
            invalid={!!errors.phone}
            inputClassName="py-3"
          />
        </Field>
      )}

      <Field label="Site web" id="website" error={errors.website} hint="Optionnel">
        <input
          id="website"
          type="url"
          value={data.website ?? ""}
          onChange={(e) => onChange("website", e.target.value)}
          placeholder="https://mon-site.com"
          className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors ${
            errors.website ? "border-red-400" : "border-stone-200"
          }`}
        />
      </Field>

      <div className="flex gap-3 mt-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 px-5 py-3.5 text-xs font-medium text-stone-500 border border-stone-200 hover:border-stone-500 transition-colors"
        >
          <ArrowLeft size={14} strokeWidth={1.5} /> Retour
        </button>
        <button
          type="button"
          onClick={handleNext}
          className="flex-1 bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors flex items-center justify-center gap-3"
        >
          Voir le récap <ArrowRight size={14} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}

// ─── Étape 4 : Récapitulatif ─────────────────────────────────────────────────

function Step4({ data, onBack, onSubmit, isPending, submitError }) {
  const BUSINESS_LABEL = { individual: "Particulier", company: "Entreprise" };

  return (
    <div className="flex flex-col gap-5">
      <div className="border border-stone-100 divide-y divide-stone-50">
        <div className="px-5 py-4">
          <p className="text-[10px] tracking-[0.2em] uppercase text-stone-400 mb-0.5">Boutique</p>
          <p className="text-sm font-medium text-stone-900">{data.shop_name}</p>
          {data.description && <p className="text-xs text-stone-400 mt-0.5">{data.description}</p>}
        </div>
        <div className="px-5 py-4">
          <p className="text-[10px] tracking-[0.2em] uppercase text-stone-400 mb-1.5">Catégories</p>
          <div className="flex flex-wrap gap-1.5">
            {data.categories?.map((cat) => (
              <span key={cat} className="text-[11px] bg-stone-100 text-stone-600 px-2 py-0.5">{cat}</span>
            ))}
          </div>
        </div>
        <div className="px-5 py-4">
          <p className="text-[10px] tracking-[0.2em] uppercase text-stone-400 mb-0.5">Type</p>
          <p className="text-sm text-stone-700">{BUSINESS_LABEL[data.business_type] ?? data.business_type}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[10px] tracking-[0.2em] uppercase text-stone-400 mb-0.5">Motivation</p>
          <p className="text-sm text-stone-700 leading-relaxed">{data.motivation}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[10px] tracking-[0.2em] uppercase text-stone-400 mb-0.5">Pièce d'identité</p>
          <p className="text-sm text-stone-700">
            {ID_DOCUMENTS.find((d) => d.value === data.id_document_type)?.label}
          </p>
          <p className="text-xs text-stone-400 mt-0.5 truncate">
            {[data.id_front?.name, data.id_back?.name].filter(Boolean).join(" · ")}
          </p>
          {data.rccm_number && <p className="text-xs text-stone-500 mt-1">RCCM : {data.rccm_number}</p>}
        </div>
        {(data.phone || data.website) && (
          <div className="px-5 py-4 flex gap-6">
            {data.phone && (
              <div>
                <p className="text-[10px] tracking-[0.2em] uppercase text-stone-400 mb-0.5">Téléphone</p>
                <p className="text-sm text-stone-700">{formatPhone(data.phone)}</p>
              </div>
            )}
            {data.website && (
              <div>
                <p className="text-[10px] tracking-[0.2em] uppercase text-stone-400 mb-0.5">Site web</p>
                <p className="text-sm text-stone-700">{data.website}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {submitError && (
        <p className="text-xs text-red-500 bg-red-50 border border-red-100 px-4 py-3">
          {errorMessage(submitError)}
        </p>
      )}

      <div className="flex gap-3">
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
          onClick={onSubmit}
          disabled={isPending}
          className="flex-1 bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-3"
        >
          {isPending ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Envoi en cours…
            </>
          ) : (
            <>
              Envoyer ma demande <ArrowRight size={14} strokeWidth={1.5} />
            </>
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
  const { setTokens, setUser } = useAuthStore();
  const [step, setStep] = useState(0);
  const [reapply, setReapply] = useState(false);
  const [activating, setActivating] = useState(false);
  const [formData, setFormData] = useState({
    shop_name: "", description: "", categories: [],
    business_type: "", motivation: "", phone: "", website: "",
    rccm_number: "", id_document_type: "", id_front: null, id_back: null,
  });

  // Owner ayant déjà une boutique → dashboard. Un client n'a pas accès à /tenants/me.
  const { data: existingTenant, isLoading: checkingTenant } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    enabled: user?.role === "owner",
    retry: false,
    meta: { silentError: true },
  });

  useEffect(() => {
    if (existingTenant) navigate(ROUTES.DASHBOARD, { replace: true });
  }, [existingTenant, navigate]);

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
  const approvedApplication = latest?.status === "approved" ? latest : null;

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
      motivation: formData.motivation.trim(),
      phone: normalizePhone(user?.phone_number || formData.phone),
      website: formData.website?.trim() || null,
      id_document_type: formData.id_document_type,
      rccm_number: formData.business_type === "company" ? formData.rccm_number.trim() : null,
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
      const tokens = await authApi.refresh(localStorage.getItem("refresh_token"));
      setTokens(tokens.access_token, tokens.refresh_token);
      setUser(tokens.user ?? (await authApi.me()));
      await queryClient.invalidateQueries({ queryKey: ["my-tenant"] });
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
            <div className="bg-white border border-stone-100 p-10 text-center">
              <div className="flex items-center justify-center mb-6">
                <Mail size={48} strokeWidth={1.5} className="text-stone-400" />
              </div>
              <h2 className="text-2xl font-light text-stone-900 mb-2">Vérifiez votre email</h2>
              <p className="text-sm text-stone-500 leading-relaxed mb-8">
                Pour ouvrir une boutique, confirmez d'abord votre adresse{" "}
                <span className="font-medium text-stone-700">{user.email}</span>.
              </p>
              <button
                onClick={() => navigate(ROUTES.VERIFY_EMAIL, { state: { email: user.email } })}
                className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors"
              >
                Recevoir mon code de vérification
              </button>
              <Link to={ROUTES.HOME} className="inline-block mt-6 text-xs text-stone-500 hover:text-stone-900 underline underline-offset-2">
                Retour à l'accueil
              </Link>
            </div>
          ) : (
            /* Formulaire multi-étapes */
            <div className="bg-white border border-stone-100 p-8 md:p-10">
              <div className="flex items-center justify-center w-12 h-12 bg-stone-900 mb-8">
                <Store size={22} strokeWidth={1.5} className="text-white" />
              </div>

              <h1 className="text-2xl font-light text-stone-900 mb-1">
                {step === 0 && "Votre boutique"}
                {step === 1 && "Catégories"}
                {step === 2 && "Votre profil"}
                {step === 3 && "Récapitulatif"}
              </h1>
              <p className="text-sm text-stone-500 mb-8">
                {step === 0 && (user?.first_name ? `Bienvenue ${user.first_name} — ` : "")}
                {step === 0 && "Décrivez votre futur projet."}
                {step === 1 && "Quels types de produits allez-vous vendre ?"}
                {step === 2 && "Quelques informations supplémentaires."}
                {step === 3 && "Vérifiez et envoyez votre candidature."}
              </p>

              {step === 0 && (
                <Step1 data={formData} onChange={onChange} onNext={() => setStep(1)} />
              )}
              {step === 1 && (
                <Step2 data={formData} onChange={onChange} onNext={() => setStep(2)} onBack={() => setStep(0)} />
              )}
              {step === 2 && (
                <Step3 data={formData} onChange={onChange} onNext={() => setStep(3)} onBack={() => setStep(1)} accountPhone={user?.phone_number} />
              )}
              {step === 3 && (
                <Step4
                  data={{ ...formData, phone: user?.phone_number || formData.phone }}
                  onBack={() => setStep(2)}
                  onSubmit={handleSubmit}
                  isPending={isPending}
                  submitError={error}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
