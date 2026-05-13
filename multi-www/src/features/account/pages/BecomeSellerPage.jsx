import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRight, CheckCircle, Store } from "lucide-react";
import { userApi } from "../../../lib/api/user.api";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

const schema = z.object({
  business_type: z.enum(
    ["individual", "company", "artisan", "association"],
    { errorMap: () => ({ message: "Veuillez sélectionner un type d'activité" }) }
  ),
  business_description: z
    .string()
    .min(20, "Décrivez votre activité en au moins 20 caractères")
    .max(1000, "La description ne peut pas dépasser 1000 caractères"),
  motivation: z
    .string()
    .min(20, "Expliquez votre motivation en au moins 20 caractères")
    .max(1000, "Ce champ ne peut pas dépasser 1000 caractères"),
  agree_terms: z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter les conditions" }),
  }),
});

const BUSINESS_TYPES = [
  { value: "individual", label: "Particulier / Auto-entrepreneur" },
  { value: "company", label: "Société (SARL, SAS, SA…)" },
  { value: "artisan", label: "Artisan / Créateur" },
  { value: "association", label: "Association" },
];

function Field({ label, id, error, hint, required, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-stone-700">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-stone-400">{hint}</p>}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

export default function BecomeSellerPage() {
  const navigate = useNavigate();
  const { setUser, setTokens } = useAuthStore();
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const descriptionValue = watch("business_description") ?? "";
  const motivationValue = watch("motivation") ?? "";

  const onSubmit = async () => {
    try {
      // 1. Changer le rôle en base
      const updatedUser = await userApi.becomeOwner();
      setUser(updatedUser);

      // 2. Rafraîchir le JWT — le nouveau token contiendra role: "owner"
      //    Sans ça, le service tenant voit encore l'ancien token "customer"
      const refreshToken = localStorage.getItem("refresh_token");
      if (refreshToken) {
        const tokens = await authApi.refresh(refreshToken);
        setTokens(tokens.access_token, tokens.refresh_token);
      }

      setSubmitted(true);
      setTimeout(() => navigate(ROUTES.ONBOARDING), 1800);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (detail === "Seuls les customers peuvent devenir owner") {
        toast.error("Votre compte est déjà vendeur ou administrateur.");
      } else {
        toast.error(detail ?? "Une erreur est survenue. Veuillez réessayer.");
      }
    }
  };

  if (submitted) {
    return (
      <div className="bg-white border border-stone-100 p-10 text-center max-w-lg">
        <div className="flex items-center justify-center mb-6">
          <CheckCircle size={48} strokeWidth={1.5} className="text-green-500" />
        </div>
        <h2 className="text-xl font-light text-stone-900 mb-3">
          Demande envoyée
        </h2>
        <p className="text-sm text-stone-500 leading-relaxed">
          Votre demande a bien été transmise à notre équipe. Nous l'examinerons
          dans les meilleurs délais et vous contacterons par e-mail.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-lg">
      {/* En-tête */}
      <div className="flex items-center gap-3 mb-8">
        <div className="flex items-center justify-center w-10 h-10 bg-stone-900 shrink-0">
          <Store size={18} strokeWidth={1.5} className="text-white" />
        </div>
        <div>
          <h2 className="text-xl font-light text-stone-900">Devenir vendeur</h2>
          <p className="text-xs text-stone-400 mt-0.5">
            Remplissez ce formulaire pour soumettre votre candidature.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">

        {/* Type d'activité */}
        <Field
          label="Type d'activité"
          id="business_type"
          error={errors.business_type?.message}
          required
        >
          <select
            id="business_type"
            className={`w-full border px-4 py-3 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-500 transition-colors appearance-none ${
              errors.business_type ? "border-red-400" : "border-stone-200"
            }`}
            defaultValue=""
            {...register("business_type")}
          >
            <option value="" disabled>Sélectionnez…</option>
            {BUSINESS_TYPES.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>

        {/* Description de l'activité */}
        <Field
          label="Description de votre activité"
          id="business_description"
          error={errors.business_description?.message}
          hint="Décrivez ce que vous vendez, vos produits, votre marché cible."
          required
        >
          <div className="relative">
            <textarea
              id="business_description"
              rows={4}
              placeholder="Nous proposons des accessoires de maison fabriqués à la main…"
              className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none ${
                errors.business_description ? "border-red-400" : "border-stone-200"
              }`}
              {...register("business_description")}
            />
            <span className="absolute bottom-2 right-3 text-xs text-stone-300">
              {descriptionValue.length}/1000
            </span>
          </div>
        </Field>

        {/* Motivation */}
        <Field
          label="Pourquoi souhaitez-vous vendre sur MultiShop ?"
          id="motivation"
          error={errors.motivation?.message}
          hint="Expliquez vos objectifs et ce qui vous différencie."
          required
        >
          <div className="relative">
            <textarea
              id="motivation"
              rows={4}
              placeholder="Je souhaite toucher une clientèle plus large et développer ma visibilité en ligne…"
              className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none ${
                errors.motivation ? "border-red-400" : "border-stone-200"
              }`}
              {...register("motivation")}
            />
            <span className="absolute bottom-2 right-3 text-xs text-stone-300">
              {motivationValue.length}/1000
            </span>
          </div>
        </Field>

        {/* Conditions */}
        <div className="flex items-start gap-3">
          <input
            id="agree_terms"
            type="checkbox"
            className="mt-0.5 h-4 w-4 border-stone-300 accent-stone-900 cursor-pointer"
            {...register("agree_terms")}
          />
          <div>
            <label
              htmlFor="agree_terms"
              className="text-sm text-stone-600 cursor-pointer select-none"
            >
              J'ai lu et j'accepte les{" "}
              <span className="underline underline-offset-2">
                conditions générales pour les vendeurs
              </span>
              .
            </label>
            {errors.agree_terms && (
              <p className="text-xs text-red-500 mt-1">
                {errors.agree_terms.message}
              </p>
            )}
          </div>
        </div>

        {/* Séparateur */}
        <div className="border-t border-stone-100 pt-2" />

        {/* CTA */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-3"
        >
          {isSubmitting ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Envoi en cours…
            </>
          ) : (
            <>
              Envoyer ma candidature
              <ArrowRight size={14} strokeWidth={1.5} />
            </>
          )}
        </button>

      </form>
    </div>
  );
}
