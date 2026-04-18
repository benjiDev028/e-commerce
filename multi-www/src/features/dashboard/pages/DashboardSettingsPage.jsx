import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { tenantApi } from "../../../lib/api/tenant.api";

const schema = z.object({
  name: z
    .string()
    .min(2, "Le nom doit contenir au moins 2 caractères")
    .max(100, "Le nom ne peut pas dépasser 100 caractères"),
  description: z
    .string()
    .max(500, "La description ne peut pas dépasser 500 caractères")
    .optional()
    .or(z.literal("")),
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

export default function DashboardSettingsPage() {
  const queryClient = useQueryClient();

  const { data: tenant, isLoading } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    staleTime: 5 * 60 * 1000,
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(schema) });

  // Pré-remplir le formulaire dès que les données arrivent
  useEffect(() => {
    if (tenant) {
      reset({ name: tenant.name, description: tenant.description ?? "" });
    }
  }, [tenant, reset]);

  const descriptionValue = watch("description") ?? "";

  const { mutate: updateTenant, isPending } = useMutation({
    mutationFn: tenantApi.updateMyTenant,
    onSuccess: (updated) => {
      queryClient.setQueryData(["my-tenant"], updated);
      reset({ name: updated.name, description: updated.description ?? "" });
      toast.success("Boutique mise à jour");
    },
    onError: (err) => {
      toast.error(
        err.response?.data?.detail ?? "Une erreur est survenue. Veuillez réessayer."
      );
    },
  });

  const onSubmit = (data) => {
    updateTenant({
      name: data.name.trim(),
      description: data.description?.trim() || null,
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 max-w-xl">

      {/* Titre */}
      <div>
        <h1 className="text-2xl font-light text-stone-900 tracking-wide">
          Paramètres boutique
        </h1>
        <p className="text-sm text-stone-400 mt-1">
          Modifiez les informations visibles par vos acheteurs.
        </p>
      </div>

      {/* Formulaire */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Informations générales</h2>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="px-6 py-6 flex flex-col gap-5">

          <Field
            label="Nom de la boutique"
            id="name"
            error={errors.name?.message}
          >
            <input
              id="name"
              type="text"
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
            <div className="relative">
              <textarea
                id="description"
                rows={5}
                className={`w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none ${
                  errors.description ? "border-red-400" : "border-stone-200"
                }`}
                {...register("description")}
              />
              <span className="absolute bottom-2 right-3 text-xs text-stone-300 pointer-events-none">
                {descriptionValue.length}/500
              </span>
            </div>
          </Field>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2 border-t border-stone-50">
            <button
              type="submit"
              disabled={!isDirty || isPending}
              className="bg-stone-900 text-white px-6 py-2.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 flex items-center gap-2"
            >
              {isPending && (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              Enregistrer
            </button>
            <button
              type="button"
              disabled={!isDirty || isPending}
              onClick={() =>
                reset({ name: tenant?.name, description: tenant?.description ?? "" })
              }
              className="px-5 py-2.5 text-xs font-medium text-stone-500 hover:text-stone-900 transition-colors disabled:opacity-40"
            >
              Annuler
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
