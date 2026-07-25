import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Store, Image } from "lucide-react";
import { tenantApi } from "../../../lib/api/tenant.api";
import { resolveTenantImageUrl } from "../../../utils/resolveImageUrl";
import { SHOP_CATEGORIES } from "../../../constants/shopCategories";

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
  categories: z.array(z.string()).max(5, "Maximum 5 catégories").optional(),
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
  const logoInputRef = useRef(null);
  const bannerInputRef = useRef(null);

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
    setValue,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(schema) });

  // Pré-remplir le formulaire dès que les données arrivent
  useEffect(() => {
    if (tenant) {
      reset({
        name: tenant.name,
        description: tenant.description ?? "",
        categories: tenant.categories ?? [],
      });
    }
  }, [tenant, reset]);

  const descriptionValue = watch("description") ?? "";
  const selectedCategories = watch("categories") ?? [];

  const toggleCategory = (cat) => {
    const current = selectedCategories;
    if (current.includes(cat)) {
      setValue("categories", current.filter((c) => c !== cat), { shouldDirty: true });
    } else if (current.length < 5) {
      setValue("categories", [...current, cat], { shouldDirty: true });
    }
  };

  const { mutate: updateTenant, isPending } = useMutation({
    mutationFn: tenantApi.updateMyTenant,
    onSuccess: (updated) => {
      queryClient.setQueryData(["my-tenant"], updated);
      reset({ name: updated.name, description: updated.description ?? "", categories: updated.categories ?? [] });
      toast.success("Boutique mise à jour");
    },
    onError: (err) => {
      toast.error(
        err.response?.data?.detail ?? "Une erreur est survenue. Veuillez réessayer."
      );
    },
  });

  const { mutate: uploadLogo, isPending: logoUploading } = useMutation({
    mutationFn: tenantApi.uploadLogo,
    onSuccess: (updated) => {
      queryClient.setQueryData(["my-tenant"], updated);
      toast.success("Logo mis à jour");
    },
    onError: (err) => {
      const detail = err.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : "Erreur lors de l'upload du logo");
    },
  });

  const { mutate: uploadBanner, isPending: bannerUploading } = useMutation({
    mutationFn: tenantApi.uploadBanner,
    onSuccess: (updated) => {
      queryClient.setQueryData(["my-tenant"], updated);
      toast.success("Bannière mise à jour");
    },
    onError: (err) => {
      const detail = err.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : "Erreur lors de l'upload de la bannière");
    },
  });

  const onSubmit = (data) => {
    updateTenant({
      name: data.name.trim(),
      description: data.description?.trim() || null,
      categories: data.categories ?? [],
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

      {/* Visuels boutique */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Visuels boutique</h2>
          <p className="text-xs text-stone-400 mt-0.5">Cliquez sur une zone pour changer l'image.</p>
        </div>
        <div className="px-6 py-6 flex flex-col gap-6">

          {/* Logo */}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-stone-700">Logo</p>
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              disabled={logoUploading}
              className="w-20 h-20 border border-stone-200 flex items-center justify-center overflow-hidden bg-stone-50 hover:bg-stone-100 transition-colors relative"
            >
              {tenant?.logo_url ? (
                <img src={resolveTenantImageUrl(tenant.logo_url)} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                <Store size={20} strokeWidth={1} className="text-stone-300" />
              )}
              {logoUploading && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                  <div className="w-4 h-4 border-2 border-stone-300 border-t-stone-700 rounded-full animate-spin" />
                </div>
              )}
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadLogo(f); e.target.value = ""; }}
            />
            <p className="text-[11px] text-stone-400">JPG, PNG ou WebP · max 5 Mo</p>
          </div>

          {/* Bannière */}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-stone-700">Bannière</p>
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              disabled={bannerUploading}
              className="w-full h-28 border border-stone-200 flex items-center justify-center overflow-hidden bg-stone-50 hover:bg-stone-100 transition-colors relative"
            >
              {tenant?.banner_url ? (
                <img src={resolveTenantImageUrl(tenant.banner_url)} alt="Bannière" className="w-full h-full object-cover" />
              ) : (
                <Image size={24} strokeWidth={1} className="text-stone-300" />
              )}
              {bannerUploading && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                  <div className="w-4 h-4 border-2 border-stone-300 border-t-stone-700 rounded-full animate-spin" />
                </div>
              )}
            </button>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadBanner(f); e.target.value = ""; }}
            />
            <p className="text-[11px] text-stone-400">JPG, PNG ou WebP · max 5 Mo · ratio 4:1 recommandé</p>
          </div>

        </div>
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

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-stone-700">Catégories</label>
            <p className="text-xs text-stone-400">Choisissez jusqu'à 5 catégories. (optionnel)</p>
            <div className="grid grid-cols-2 gap-2 mt-1">
              {SHOP_CATEGORIES.map((cat) => {
                const checked = selectedCategories.includes(cat);
                const disabled = !checked && selectedCategories.length >= 5;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    disabled={disabled}
                    className={`text-left px-3 py-2 text-xs border transition-colors ${
                      checked
                        ? "bg-stone-900 text-white border-stone-900"
                        : disabled
                        ? "border-stone-100 text-stone-300 cursor-not-allowed"
                        : "border-stone-200 text-stone-700 hover:border-stone-500"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            {errors.categories && (
              <p className="text-xs text-red-500">{errors.categories.message}</p>
            )}
          </div>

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
                reset({ name: tenant?.name, description: tenant?.description ?? "", categories: tenant?.categories ?? [] })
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
