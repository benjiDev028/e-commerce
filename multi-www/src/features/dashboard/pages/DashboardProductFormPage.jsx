import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload, X, ImageIcon, Trash2, ArrowLeft } from "lucide-react";
import { productApi } from "../../../lib/api/product.api";
import { categoryApi } from "../../../lib/api/category.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import VariantBuilder from "../components/VariantBuilder";
import { apiErrorMessage } from "../../../utils/apiErrors";
import PricePreview from "../components/PricePreview";

// ─── Validation ───────────────────────────────────────────────────────────────

const lowStockThresholdSchema = z
  .string()
  .optional()
  .refine((v) => !v || /^\d+$/.test(v), "Doit être un entier ≥ 0");

const createSchema = z.object({
  title: z.string().min(1, "Requis").max(200, "200 caractères max"),
  description: z.string().max(2000, "2000 caractères max").optional().or(z.literal("")),
  category_id: z.string().min(1, "Veuillez sélectionner une catégorie"),
  price: z.coerce.number({ invalid_type_error: "Prix invalide" }).positive("Doit être > 0"),
  currency: z.literal("USD"),
  stock: z.coerce.number({ invalid_type_error: "Stock invalide" }).int("Entier requis").min(0, "≥ 0"),
  low_stock_threshold: lowStockThresholdSchema,
});

const editSchema = z.object({
  description: z.string().max(2000, "2000 caractères max").optional().or(z.literal("")),
  price: z.coerce.number({ invalid_type_error: "Prix invalide" }).positive("Doit être > 0"),
  stock: z.coerce.number({ invalid_type_error: "Stock invalide" }).int("Entier requis").min(0, "≥ 0"),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  low_stock_threshold: lowStockThresholdSchema,
});

// Tous les prix sont en dollars (une seule devise par commande et par solde)

// ─── Composants ───────────────────────────────────────────────────────────────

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

// Zone d'upload — upload direct vers le backend (local storage → S3 en prod)
const MAX_IMAGES = 12;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

// Menu « Photo de : Commune / Bleu / Rose… » sous chaque photo
function OptionSelect({ value, options, onChange }) {
  if (!options.length) return null;
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className="w-full mt-1 border border-stone-200 bg-white text-[10px] text-stone-700 px-1 py-0.5 focus:outline-none focus:border-stone-500"
      aria-label="Couleur illustrée par cette photo"
    >
      <option value="">Commune</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

/**
 * Photos du produit. Chaque photo peut illustrer une couleur (ou autre option) :
 * sur la fiche, un clic sur « Rose » affiche les photos roses + les photos communes.
 */
function ImageZone({ existingImages = [], onDeleteExisting, onFilesChange, colorOptions = [], onSetExistingOption }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [previews, setPreviews] = useState([]);

  const publish = (next) => onFilesChange?.(next.map((p) => ({ file: p.file, option: p.option })));

  const handleFiles = (files) => {
    const slots = MAX_IMAGES - previews.length - existingImages.length;
    if (slots <= 0) return;
    const all = Array.from(files);
    // Refus toujours expliqué : un fichier écarté en silence passe pour un bug
    const badType = all.filter((f) => !IMAGE_TYPES.includes(f.type));
    const tooBig = all.filter((f) => IMAGE_TYPES.includes(f.type) && f.size > MAX_IMAGE_BYTES);
    if (badType.length) {
      toast.error(`Format non pris en charge : ${badType.map((f) => f.name).join(", ")}`, {
        description: "Formats acceptés : JPG, PNG, WEBP, AVIF.",
      });
    }
    if (tooBig.length) {
      toast.error(`Image trop lourde : ${tooBig.map((f) => f.name).join(", ")}`, { description: "15 Mo maximum par photo." });
    }
    const accepted = all.filter((f) => IMAGE_TYPES.includes(f.type) && f.size <= MAX_IMAGE_BYTES);
    if (accepted.length > slots) {
      toast.error(`${MAX_IMAGES} photos maximum : ${accepted.length - slots} photo(s) non ajoutée(s).`);
    }
    const valid = accepted.slice(0, slots);

    valid.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        setPreviews((prev) => {
          const next = [...prev, { id: Math.random().toString(36).slice(2), url: e.target.result, file, option: null }];
          publish(next);
          return next;
        });
      };
      reader.readAsDataURL(file);
    });
  };

  const removePreview = (id) => {
    setPreviews((prev) => {
      const next = prev.filter((p) => p.id !== id);
      publish(next);
      return next;
    });
  };

  const setPreviewOption = (id, option) => {
    setPreviews((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, option } : p));
      publish(next);
      return next;
    });
  };

  const totalImages = existingImages.length + previews.length;
  const left = MAX_IMAGES - totalImages;

  return (
    <div className="flex flex-col gap-3">
      {/* Zone drag & drop */}
      {left > 0 && (
        <div
          className={cn(
            "border-2 border-dashed flex flex-col items-center justify-center py-8 px-4 text-center cursor-pointer transition-colors",
            dragging ? "border-stone-400 bg-stone-50" : "border-stone-200 hover:border-stone-300"
          )}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={22} strokeWidth={1} className="text-stone-400 mb-3" />
          <p className="text-sm text-stone-500">
            Déposez vos images ici ou <span className="underline">cliquez</span>
          </p>
          <p className="text-xs text-stone-400 mt-1">
            JPG, PNG, WEBP, AVIF · Max 15 Mo · {left} emplacement{left > 1 ? "s" : ""} restant{left > 1 ? "s" : ""}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      )}

      {colorOptions.length > 0 && totalImages > 0 && (
        <p className="text-[11px] text-stone-500 leading-relaxed">
          Indiquez sous chaque photo la couleur qu'elle montre : le client verra ces photos en cliquant sur la couleur.
          « Commune » = visible pour toutes les couleurs.
        </p>
      )}

      {/* Grille */}
      {totalImages > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {existingImages.map((img, i) => (
            <div key={img.id}>
              <div className="relative group aspect-square bg-stone-100">
                <img src={img.url} alt="" className="w-full h-full object-cover" />
                {i === 0 && (
                  <span className="absolute bottom-0 left-0 right-0 bg-stone-900/70 text-white text-[9px] text-center py-0.5">
                    Principale
                  </span>
                )}
                <button type="button" onClick={() => onDeleteExisting?.(img.id)}
                  className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 size={10} strokeWidth={2} />
                </button>
              </div>
              <OptionSelect value={img.option_value} options={colorOptions}
                onChange={(v) => onSetExistingOption?.(img.id, v)} />
            </div>
          ))}

          {previews.map((p, i) => (
            <div key={p.id}>
              <div className="relative group aspect-square bg-stone-100">
                <img src={p.url} alt="" className="w-full h-full object-cover" />
                {existingImages.length === 0 && i === 0 && (
                  <span className="absolute bottom-0 left-0 right-0 bg-stone-900/70 text-white text-[9px] text-center py-0.5">
                    Principale
                  </span>
                )}
                <button type="button" onClick={() => removePreview(p.id)}
                  className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <X size={10} strokeWidth={2} />
                </button>
              </div>
              <OptionSelect value={p.option} options={colorOptions} onChange={(v) => setPreviewOption(p.id, v)} />
            </div>
          ))}
        </div>
      )}

      {totalImages === 0 && (
        <div className="flex items-center gap-2 text-xs text-stone-400">
          <ImageIcon size={12} strokeWidth={1.5} />
          Le produit sera <strong className="text-stone-600">INACTIVE</strong> jusqu'à l'ajout d'une image.
        </div>
      )}
    </div>
  );
}

// Variantes envoyées à l'API : l'id n'est transmis que pour une variante existante
// (mise à jour sur place) ; les identifiants temporaires « new-… » sont retirés.
function payloadVariants(variants) {
  return variants.map(({ id, attrs, stock, price, sku }) => ({
    ...(id && !String(id).startsWith("new-") ? { id } : {}),
    attrs,
    stock: Number(stock) || 0,
    price: price ?? null,
    sku: sku?.trim() || null,
  }));
}

// Options cochées mais variantes absentes ou périmées → message, sinon null.
function checkVariants({ attributes, variants }) {
  const valid = attributes.filter((a) => a.values?.length > 0);
  if (!valid.length) return null;
  if (!variants.length) return "Générez les variantes avant d'enregistrer.";
  const expected = valid.reduce((n, a) => n * a.values.length, 1);
  const stale = variants.some((v) => valid.some((a) => !a.values.includes(v.attrs?.[a.name])));
  if (stale || variants.length !== expected) return "Les options ont changé : cliquez sur « Mettre à jour les variantes ».";
  return null;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardProductFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { id } = useParams();
  const isEdit = Boolean(id);

  // Catégories
  const { data: categoriesData } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: categoryApi.getAll,
    staleTime: 10 * 60 * 1000,
  });

  // Produit existant (edit) — staleTime élevé pour éviter le refetch en arrière-plan
  // qui réinitialiserait le formulaire pendant que l'utilisateur édite
  const { data: product, isLoading: loadingProduct } = useQuery({
    queryKey: ["product", id],
    queryFn: () => productApi.getById(id),
    enabled: isEdit,
    staleTime: 5 * 60 * 1000,
  });

  const categories = Array.isArray(categoriesData) ? categoriesData : categoriesData?.data ?? [];
  const catRoots = categories.filter((c) => !c.parent_id);
  const catChildrenOf = (id) => categories.filter((c) => c.parent_id === id);
  // Catégories finales (sans sous-catégorie) d'une racine, avec leur chemin :
  // c'est là que l'admin définit les options de variantes.
  const catLeavesOf = (root) => {
    const out = [];
    const walk = (cat, path) => {
      const children = catChildrenOf(cat.id);
      if (children.length === 0) out.push({ id: cat.id, label: path.join(" › ") });
      children.forEach((c) => walk(c, [...path, c.name]));
    };
    catChildrenOf(root.id).forEach((c) => walk(c, [c.name]));
    return out;
  };

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(isEdit ? editSchema : createSchema),
    defaultValues: { currency: "USD", status: "ACTIVE" },
  });

  // Pré-remplir en mode édition — ne pas reset si le form a déjà été modifié
  // (protection contre le refetch arrière-plan qui écraserait les saisies)
  useEffect(() => {
    if (isEdit && product && !isDirty) {
      reset({
        description: product.description ?? "",
        price:       Number(product.price),
        stock:       product.stock,
        status:      product.status,
        low_stock_threshold: product.low_stock_threshold != null ? String(product.low_stock_threshold) : "",
      });
    }
  }, [isEdit, product]); // eslint-disable-line

  const descValue       = watch("description") ?? "";
  const selectedCatId   = watch("category_id");
  const priceValue      = watch("price");

  // Options de la catégorie (valeurs permises) — création ET modification
  const optionsCategoryId = isEdit ? product?.category?.id : selectedCatId;
  const { data: catAttrs = [] } = useQuery({
    queryKey: ["category-attributes", optionsCategoryId],
    queryFn:  () => categoryApi.getAttributes(optionsCategoryId),
    enabled:  !!optionsCategoryId,
    staleTime: 5 * 60 * 1000,
  });

  // État variantes
  const [variantData, setVariantData] = useState({ attributes: [], variants: [] });
  const [variantsDirty, setVariantsDirty] = useState(false);

  // Création : changement de catégorie → aucune valeur cochée d'office
  useEffect(() => {
    if (!isEdit) setVariantData({ attributes: [], variants: [] });
  }, [isEdit, selectedCatId]);

  // Pré-remplir depuis le produit existant (mode édition)
  useEffect(() => {
    if (isEdit && product) {
      setVariantData({
        attributes: product.attributes ?? [],
        variants:   product.variants   ?? [],
      });
      setVariantsDirty(false);
    }
  }, [isEdit, product]);

  // État images existantes (edit)
  const [existingImages, setExistingImages] = useState([]);
  useEffect(() => {
    if (product?.images) setExistingImages(product.images);
  }, [product]);

  // Fichiers en attente d'upload
  const [pendingFiles, setPendingFiles] = useState([]);

  const handleSetExistingImageOption = async (imageId, option) => {
    try {
      const updated = await productApi.setImageOption(id, imageId, option);
      setExistingImages((prev) => prev.map((i) => (i.id === imageId ? { ...i, option_value: updated.option_value } : i)));
      queryClient.invalidateQueries({ queryKey: ["product", id] });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Impossible de modifier la photo"));
    }
  };

  const handleDeleteExistingImage = async (imageId) => {
    if (isEdit) {
      try {
        await productApi.deleteImage(id, imageId);
        setExistingImages((prev) => prev.filter((i) => i.id !== imageId));
        queryClient.invalidateQueries({ queryKey: ["product", id] });
        queryClient.invalidateQueries({ queryKey: ["shop-products"] });
      } catch {
        toast.error("Impossible de supprimer l'image");
      }
    } else {
      setExistingImages((prev) => prev.filter((i) => i.id !== imageId));
    }
  };

  // Mutations
  const { mutate: uploadImages, isPending: uploading } = useMutation({
    // Un envoi par couleur illustrée (le serveur reçoit option_value par lot)
    mutationFn: async ({ productId, files }) => {
      const groups = new Map();
      files.forEach(({ file, option }) => {
        const key = option ?? "";
        groups.set(key, [...(groups.get(key) ?? []), file]);
      });
      for (const [option, group] of groups) {
        await productApi.uploadImages(productId, group, option || null);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-products"] });
      queryClient.invalidateQueries({ queryKey: ["product", id] });
      queryClient.invalidateQueries({ queryKey: ["shop-products"] });
      navigate(ROUTES.DASHBOARD_PRODUCTS);
    },
    onError: (err) => {
      toast.error("Le produit est enregistré, mais l'envoi des images a échoué", { description: apiErrorMessage(err, "Ajoutez-les à nouveau depuis la fiche produit.") });
      navigate(ROUTES.DASHBOARD_PRODUCTS);
    },
  });

  const { mutate: createProduct, isPending: creating } = useMutation({
    mutationFn: productApi.createProduct,
    onSuccess: (newProduct) => {
      queryClient.invalidateQueries({ queryKey: ["my-products"] });
      queryClient.invalidateQueries({ queryKey: ["my-products-count"] });
      toast.success("Produit créé avec succès");
      if (pendingFiles.length > 0) {
        uploadImages({ productId: newProduct.id, files: pendingFiles });
      } else {
        navigate(ROUTES.DASHBOARD_PRODUCTS);
      }
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors de la création"));
    },
  });

  const { mutate: updateProduct, isPending: updating } = useMutation({
    mutationFn: (data) => productApi.updateProduct(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-products"] });
      queryClient.invalidateQueries({ queryKey: ["product", id] });
      toast.success("Produit mis à jour");
      if (pendingFiles.length > 0) {
        uploadImages({ productId: id, files: pendingFiles });
      } else {
        navigate(ROUTES.DASHBOARD_PRODUCTS);
      }
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors de la mise à jour"));
    },
  });

  const isPending = creating || updating || uploading;

  // Valeurs qu'une photo peut illustrer : les couleurs cochées (sinon la 1re option)
  const imageOptions = (() => {
    const attrs = variantData.attributes.filter((a) => a.values?.length);
    const color = attrs.find((a) => a.type === "color") ?? attrs[0];
    return color?.values ?? [];
  })();

  const onSubmit = (data) => {
    const variantProblem = checkVariants(variantData);
    if (variantProblem) {
      toast.error(variantProblem);
      return;
    }
    const hasVariants = variantData.variants.length > 0;
    // Si variantes : stock = somme des stocks de variantes
    const totalStock = hasVariants
      ? variantData.variants.reduce((acc, v) => acc + (v.stock || 0), 0)
      : data.stock;
    const lowStockThreshold = data.low_stock_threshold?.trim() ? Number(data.low_stock_threshold) : null;

    if (isEdit) {
      updateProduct({
        description: data.description?.trim() || null,
        price:       data.price,
        stock:       totalStock,
        status:      data.status,
        low_stock_threshold: lowStockThreshold,
        // N'envoyer attributes/variants que s'il y a des variantes
        // (sinon le backend met stock=0 et force INACTIVE)
        ...(hasVariants && {
          attributes: variantData.attributes,
          variants:   payloadVariants(variantData.variants),
        }),
      });
    } else {
      createProduct({
        title:       data.title.trim(),
        description: data.description?.trim() || null,
        category_id: data.category_id,
        price:       data.price,
        currency:    data.currency,
        stock:       totalStock,
        status:      "ACTIVE",
        low_stock_threshold: lowStockThreshold,
        attributes:  variantData.attributes,
        variants:    payloadVariants(variantData.variants),
      });
    }
  };

  if (isEdit && loadingProduct) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {/* Titre */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(ROUTES.DASHBOARD_PRODUCTS)}
          className="text-stone-400 hover:text-stone-900 transition-colors"
        >
          <ArrowLeft size={18} strokeWidth={1.5} />
        </button>
        <div>
          <h1 className="text-2xl font-light text-stone-900 tracking-wide">
            {isEdit ? "Modifier le produit" : "Nouveau produit"}
          </h1>
          {isEdit && product && (
            <p className="text-xs text-stone-400 mt-0.5 truncate max-w-xs">
              {product.title}
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <div className="grid grid-cols-5 gap-6">

          {/* ── Colonne principale (3/5) ─────────────────────────────── */}
          <div className="col-span-3 flex flex-col gap-5">

            <div className="bg-white border border-stone-100 p-6 flex flex-col gap-5">
              <h2 className="text-sm font-medium text-stone-900 border-b border-stone-50 pb-3">
                Informations
              </h2>

              {/* Titre — read-only en édition */}
              <Field
                label="Titre"
                id="title"
                error={errors.title?.message}
                required={!isEdit}
              >
                {isEdit ? (
                  <div className="w-full border border-stone-100 bg-stone-50 px-4 py-3 text-sm text-stone-500">
                    {product?.title}
                  </div>
                ) : (
                  <input
                    id="title"
                    type="text"
                    maxLength={200}
                    placeholder="Nom du produit"
                    className={cn(
                      "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors",
                      errors.title ? "border-red-400" : "border-stone-200"
                    )}
                    {...register("title")}
                  />
                )}
                {isEdit && (
                  <p className="text-xs text-stone-400">Le titre ne peut pas être modifié après création.</p>
                )}
              </Field>

              {/* Description */}
              <Field
                label="Description"
                id="description"
                error={errors.description?.message}
                hint="Optionnel — max 2000 caractères"
              >
                <div className="relative">
                  <textarea
                    id="description"
                    rows={5}
                    placeholder="Décrivez votre produit…"
                    className={cn(
                      "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors resize-none",
                      errors.description ? "border-red-400" : "border-stone-200"
                    )}
                    {...register("description")}
                  />
                  <span className="absolute bottom-2 right-3 text-xs text-stone-300 pointer-events-none">
                    {descValue.length}/2000
                  </span>
                </div>
              </Field>

              {/* Catégorie — read-only en édition */}
              <Field
                label="Catégorie"
                id="category_id"
                error={errors.category_id?.message}
                required={!isEdit}
              >
                {isEdit ? (
                  <div className="w-full border border-stone-100 bg-stone-50 px-4 py-3 text-sm text-stone-500">
                    {product?.category?.name}
                  </div>
                ) : (
                  <select
                    id="category_id"
                    defaultValue=""
                    className={cn(
                      "w-full border px-4 py-3 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-500 transition-colors appearance-none",
                      errors.category_id ? "border-red-400" : "border-stone-200"
                    )}
                    {...register("category_id")}
                  >
                    <option value="" disabled>Sélectionner une catégorie…</option>
                    {catRoots.map((root) => {
                      const leaves = catLeavesOf(root);
                      if (leaves.length === 0) {
                        return (
                          <option key={root.id} value={root.id}>
                            {root.name}
                          </option>
                        );
                      }
                      return (
                        <optgroup key={root.id} label={root.name}>
                          {leaves.map((c) => (
                            <option key={c.id} value={c.id}>{c.label}</option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                )}
                {isEdit && (
                  <p className="text-xs text-stone-400">La catégorie ne peut pas être modifiée après création.</p>
                )}
              </Field>
            </div>

            {/* Prix, devise, stock */}
            <div className="bg-white border border-stone-100 p-6 flex flex-col gap-5">
              <h2 className="text-sm font-medium text-stone-900 border-b border-stone-50 pb-3">
                Prix & stock
              </h2>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Prix" id="price" error={errors.price?.message} required>
                  <input
                    id="price"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    className={cn(
                      "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors",
                      errors.price ? "border-red-400" : "border-stone-200"
                    )}
                    {...register("price")}
                  />
                </Field>

                <Field label="Devise" id="currency" error={errors.currency?.message}>
                  <div className="w-full border border-stone-100 bg-stone-50 px-4 py-3 text-sm text-stone-500">
                    {isEdit && product?.currency && product.currency !== "USD"
                      ? `${product.currency} — plus vendable, recréez le produit en USD`
                      : "USD — dollar"}
                  </div>
                  {!isEdit && <input type="hidden" value="USD" {...register("currency")} />}
                </Field>
                <PricePreview price={priceValue} />
              </div>

              {variantData.variants.length === 0 && (
                <Field label="Stock" id="stock" error={errors.stock?.message} required>
                  <input
                    id="stock"
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    className={cn(
                      "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors",
                      errors.stock ? "border-red-400" : "border-stone-200"
                    )}
                    {...register("stock")}
                  />
                </Field>
              )}

              <Field
                label="Seuil d'alerte stock bas"
                id="low_stock_threshold"
                error={errors.low_stock_threshold?.message}
                hint="Un email vous est envoyé quand le stock descend à ce niveau, puis à 0. Laissez vide pour désactiver."
              >
                <input
                  id="low_stock_threshold"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Désactivé"
                  className={cn(
                    "w-full border px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors",
                    errors.low_stock_threshold ? "border-red-400" : "border-stone-200"
                  )}
                  {...register("low_stock_threshold")}
                />
              </Field>
            </div>
            {/* Variantes */}
            <div className="bg-white border border-stone-100 p-6 flex flex-col gap-5">
              <div className="border-b border-stone-50 pb-3">
                <h2 className="text-sm font-medium text-stone-900">Variantes</h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Cochez les tailles, couleurs… que vous proposez, générez les variantes puis renseignez
                  stock, prix éventuel et référence pour chacune.
                </p>
              </div>
              <VariantBuilder
                categoryAttributes={catAttrs}
                attributes={variantData.attributes}
                variants={variantData.variants}
                onChange={(data) => { setVariantData(data); if (isEdit) setVariantsDirty(true); }}
              />
              {variantData.variants.length > 0 && (
                <p className="text-xs text-stone-400">
                  Le stock global sera calculé automatiquement à partir des variantes.
                </p>
              )}
            </div>
          </div>

          {/* ── Colonne droite (2/5) ─────────────────────────────────── */}
          <div className="col-span-2 flex flex-col gap-5">

            {/* Images */}
            <div className="bg-white border border-stone-100 p-5 flex flex-col gap-4">
              <h2 className="text-sm font-medium text-stone-900 border-b border-stone-50 pb-3">
                Images
              </h2>
              <ImageZone
                existingImages={existingImages}
                onDeleteExisting={handleDeleteExistingImage}
                onFilesChange={setPendingFiles}
                colorOptions={imageOptions}
                onSetExistingOption={handleSetExistingImageOption}
              />
            </div>

            {/* Statut (edit uniquement) */}
            {isEdit && (
              <div className="bg-white border border-stone-100 p-5 flex flex-col gap-4">
                <h2 className="text-sm font-medium text-stone-900 border-b border-stone-50 pb-3">
                  Visibilité
                </h2>
                <Field label="Statut" id="status" error={errors.status?.message}>
                  <select
                    id="status"
                    className="w-full border border-stone-200 px-4 py-3 text-sm text-stone-900 bg-white focus:outline-none focus:border-stone-500 transition-colors appearance-none"
                    {...register("status")}
                  >
                    <option value="ACTIVE">Actif — visible sur la vitrine</option>
                    <option value="INACTIVE">Inactif — masqué</option>
                  </select>
                </Field>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={isPending || (isEdit && !isDirty && !variantsDirty && pendingFiles.length === 0)}
            className="bg-stone-900 text-white px-6 py-2.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 flex items-center gap-2"
          >
            {isPending && (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            {isEdit ? "Enregistrer les modifications" : "Créer le produit"}
          </button>
          <button
            type="button"
            onClick={() => navigate(ROUTES.DASHBOARD_PRODUCTS)}
            className="px-5 py-2.5 text-xs font-medium text-stone-500 hover:text-stone-900 transition-colors"
          >
            Annuler
          </button>
        </div>

      </form>
    </div>
  );
}
