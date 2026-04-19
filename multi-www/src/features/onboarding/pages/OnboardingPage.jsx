import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Store, ArrowRight, CheckCircle } from "lucide-react";
import Stepper from "../../../components/ui/Stepper";
import { tenantApi } from "../../../lib/api/tenant.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

const schema = z.object({
  name: z
    .string()
    .min(2, "Le nom doit contenir au moins 2 caractères")
    .max(100, "Le nom ne peut pas dépasser 100 caractères"),
  description: z
    .string()
    .max(500, "La description ne peut pas dépasser 500 caractères")
    .optional(),
});

function Field({ label, id, error, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-stone-700">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-stone-400">{hint}</p>}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

export default function OnboardingPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  // Si le owner a déjà une boutique → rediriger
  const { data: existingTenant, isLoading: checkingTenant } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    retry: false,
    meta: { silentError: true },
  });

  useEffect(() => {
    if (existingTenant) navigate(ROUTES.HOME, { replace: true });
  }, [existingTenant, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });

  const { mutate: createTenant, isPending, isSuccess, error } = useMutation({
    mutationFn: tenantApi.createTenant,
    onSuccess: () => {
      setTimeout(() => navigate(ROUTES.HOME, { replace: true }), 1800);
    },
  });

  const onSubmit = (data) => {
    createTenant({
      name: data.name.trim(),
      description: data.description?.trim() || null,
    });
  };

  if (checkingTenant) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-stone-300 border-t-stone-700 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">

      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-6 h-16 flex items-center justify-between">
        <span className="text-sm font-semibold tracking-[0.12em] uppercase text-stone-900">
          MultiShop
        </span>
        <span className="text-xs text-stone-400 tracking-wide">
          Configuration de votre boutique
        </span>
      </header>

      {/* Stepper */}
      <div className="bg-white border-b border-stone-100 px-6 py-4 flex justify-center">
        <div className="w-full max-w-md">
          <Stepper
            steps={["Créer votre boutique", "Validation admin", "C'est parti !"]}
            current={isSuccess ? 1 : 0}
          />
        </div>
      </div>

      {/* Contenu centré */}
      <div className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">

          {isSuccess ? (
            /* ── État succès ─────────────────────────────────────────────── */
            <div className="bg-white border border-stone-100 p-10 text-center">
              <div className="flex items-center justify-center mb-6">
                <CheckCircle size={48} strokeWidth={1.5} className="text-green-500" />
              </div>
              <h2 className="text-2xl font-light text-stone-900 mb-2">
                Boutique créée !
              </h2>
              <p className="text-sm text-stone-500">
                Redirection en cours…
              </p>
            </div>
          ) : (
            /* ── Formulaire ──────────────────────────────────────────────── */
            <div className="bg-white border border-stone-100 p-8 md:p-10">

              {/* Icône + titre */}
              <div className="flex items-center justify-center w-12 h-12 bg-stone-900 mb-8">
                <Store size={22} strokeWidth={1.5} className="text-white" />
              </div>

              <h1 className="text-2xl font-light text-stone-900 mb-1">
                Créez votre boutique
              </h1>
              <p className="text-sm text-stone-500 mb-8">
                {user?.first_name
                  ? `Bienvenue ${user.first_name} — `
                  : ""}
                Quelques informations pour démarrer.
              </p>

              <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">

                <Field
                  label="Nom de la boutique"
                  id="name"
                  error={errors.name?.message}
                  hint="Ce nom sera visible par tous les acheteurs."
                >
                  <input
                    id="name"
                    type="text"
                    placeholder="ex : La Petite Épicerie"
                    autoFocus
                    className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors ${
                      errors.name ? "border-red-400" : "border-stone-200"
                    }`}
                    {...register("name")}
                  />
                </Field>

                <Field
                  label="Description"
                  id="description"
                  error={errors.description?.message}
                  hint="Décrivez votre boutique en quelques mots. (optionnel)"
                >
                  <textarea
                    id="description"
                    rows={4}
                    placeholder="Nous proposons des produits artisanaux fabriqués localement…"
                    className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none ${
                      errors.description ? "border-red-400" : "border-stone-200"
                    }`}
                    {...register("description")}
                  />
                </Field>

                {error && (
                  <p className="text-xs text-red-500 bg-red-50 border border-red-100 px-4 py-3">
                    {error.response?.data?.detail ||
                      "Une erreur est survenue. Veuillez réessayer."}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-3 mt-2"
                >
                  {isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Création en cours…
                    </>
                  ) : (
                    <>
                      Créer ma boutique
                      <ArrowRight size={14} strokeWidth={1.5} />
                    </>
                  )}
                </button>

              </form>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
