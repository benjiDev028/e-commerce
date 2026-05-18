import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { ROUTES } from "../constants/routes";
import { productApi } from "../lib/api/product.api";
import { categoryApi } from "../lib/api/category.api";
import { useAddToCart } from "../hooks/useCart";
import { formatPrice } from "../utils/formatPrice";
import { toSlug } from "../utils/toSlug";
import WishlistButton from "../components/ui/WishlistButton";

// Images éditoriales (sections fixes de la page)
import imgDiag1      from "../assets/images/diagonales/diagonale_1.png";
import imgDiag2      from "../assets/images/diagonales/diagonale_2.png";
import imgDiag3      from "../assets/images/diagonales/diagonale_3.png";
import imgDiag4      from "../assets/images/diagonales/diagonale_4.png";
import imgModeEdit   from "../assets/images/mode/mode_mw.png";
import imgSportEdit  from "../assets/images/sport/femme_sport.png";
import imgMaisonEdit from "../assets/images/maison/maison.png";
import imgElectEdit  from "../assets/images/electronique/elec.png";

// ─── Mapping nom de catégorie → image locale ──────────────────────────────────
// Le backend ne stocke pas d'image pour les catégories.
// Ce mapping associe chaque slug de catégorie à une image d'illustration locale.
// Si une catégorie du backend n'a pas d'entrée ici, elle s'affiche sans image (fond uni).
import imgMode  from "../assets/images/categories/Mode.png";
import imgMaison from "../assets/images/categories/Maison.png";
import imgElec  from "../assets/images/categories/Electronique.png";
import imgBeaute from "../assets/images/categories/Beaute.png";
import imgSport from "../assets/images/categories/Sport.png";
import imgLivre from "../assets/images/categories/Livre.png";
import imgAlim  from "../assets/images/categories/Alimentation.png";
import imgJouet from "../assets/images/categories/Jouet.png";

const CATEGORY_IMAGES = {
  mode:          imgMode,
  maison:        imgMaison,
  electronique:  imgElec,
  beaute:        imgBeaute,
  sport:         imgSport,
  livres:        imgLivre,
  alimentation:  imgAlim,
  jouets:        imgJouet,
};

const EDITORIALS = [
  {
    image: imgModeEdit,
    label: "Mode",
    title: "La collection printemps",
    description: "Des pièces intemporelles pensées pour le quotidien.",
    cta: "Explorer",
    slug: "mode",
  },
  {
    image: imgSportEdit,
    label: "Sport & Lifestyle",
    title: "Bougez autrement",
    description: "Confort et style pour toutes vos activités.",
    cta: "Découvrir",
    slug: "sport",
  },
];

// ─── Sous-composants ───────────────────────────────────────────────────────────

function CategoryCard({ category }) {
  const slug  = toSlug(category.name);
  const image = CATEGORY_IMAGES[slug] ?? null;

  return (
    <Link
      to={ROUTES.CATEGORY(slug)}
      className="group relative overflow-hidden aspect-[3/4] block bg-stone-200"
    >
      {image && (
        <img
          src={image}
          alt={category.name}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
      )}
      <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition-colors duration-300" />
      <div className="absolute inset-x-0 bottom-0 p-5">
        <span className="block text-[11px] tracking-[0.3em] uppercase text-white font-medium">
          {category.name}
        </span>
      </div>
    </Link>
  );
}

function CategorySkeleton() {
  return (
    <div className="aspect-[3/4] bg-stone-100 animate-pulse" />
  );
}

function ProductCard({ product, isNew = false }) {
  const navigate = useNavigate();
  const addToCart = useAddToCart();
  const shopSlug = product.tenant_name ? toSlug(product.tenant_name) : "boutique";
  const productUrl = ROUTES.PRODUCT(shopSlug, product.id);
  const isLowStock = product.stock > 0 && product.stock <= 5;
  const hasVariants = product.attributes?.length > 0;

  const handleQuickAdd = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (hasVariants) { navigate(productUrl); return; }
    addToCart.mutate({ product_id: product.id, qty: 1 }, {
      onSuccess: () => {
        toast.success(`${product.title} ajouté au panier`, {
          action: { label: "Voir le panier", onClick: () => navigate(ROUTES.CART) },
        });
      },
    });
  };

  return (
    <div className="group">
      {/* Image */}
      <div className="relative aspect-[3/4] bg-stone-100 overflow-hidden mb-3">
        <Link to={productUrl} className="block w-full h-full">
          {product.main_image ? (
            <img
              src={product.main_image}
              alt={product.title}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full bg-stone-100" />
          )}
        </Link>

        {/* Badges — pointer-events-none pour ne pas bloquer le lien */}
        <div className="absolute top-2 left-2 flex flex-col gap-1 pointer-events-none">
          {isNew && (
            <span className="bg-accent-500 text-white text-[9px] tracking-[0.2em] uppercase px-2 py-0.5 font-semibold">
              Nouveau
            </span>
          )}
          {isLowStock && (
            <span className="bg-stone-900 text-white text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 font-semibold">
              Dernières pièces
            </span>
          )}
        </div>

        {/* Wishlist */}
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <WishlistButton product={product} />
        </div>

        {/* Quick-add — slide du bas */}
        <div className="absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out">
          <button
            onClick={handleQuickAdd}
            className="w-full flex items-center justify-center gap-2 bg-white/95 backdrop-blur-sm py-3 text-[10px] tracking-[0.2em] uppercase font-semibold text-stone-900 hover:bg-stone-900 hover:text-white transition-colors duration-200"
          >
            <ShoppingBag size={12} strokeWidth={1.5} />
            {hasVariants ? "Choisir les options" : "Ajouter au panier"}
          </button>
        </div>
      </div>

      {/* Infos */}
      <p className="text-[10px] text-accent-500 uppercase tracking-widest mb-1">
        {product.category?.name}
      </p>
      <Link to={productUrl} className="block">
        <p className="text-sm font-medium text-gray-900 truncate hover:underline underline-offset-2">
          {product.title}
        </p>
      </Link>
      <p className="text-sm text-stone-500 mt-0.5">
        {formatPrice(product.price, product.currency)}
      </p>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[3/4] bg-stone-100 mb-3" />
      <div className="h-2.5 bg-stone-100 rounded w-1/4 mb-2" />
      <div className="h-4 bg-stone-100 rounded w-3/4 mb-1.5" />
      <div className="h-3 bg-stone-100 rounded w-1/3" />
    </div>
  );
}

// ─── Page principale ───────────────────────────────────────────────────────────

export default function HomePage() {
  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ["featured-products"],
    queryFn:  () => productApi.getAll({ sort: "newest", limit: 8 }),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const { data: categories = [], isLoading: catsLoading } = useQuery({
    queryKey: ["nav-categories"],  // même clé que la navbar → cache partagé, 0 requête supplémentaire
    queryFn:  categoryApi.getAll,
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });

  const products = productsData?.data ?? [];

  return (
    <div className="min-h-screen bg-white">

      {/* ── HERO ────────────────────────────────────────────────────────────── */}
      <section className="relative h-screen overflow-hidden -mt-16">
        <img
          src={imgDiag1}
          alt="Hero"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/20 to-black/55" />

        <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6">
          <p className="text-[11px] tracking-[0.5em] uppercase mb-6 text-accent-300">
            Nouvelle Collection
          </p>
          <h1 className="font-serif text-6xl md:text-8xl lg:text-9xl font-light italic tracking-tight mb-5 leading-[1.0]">
            Vivre autrement
          </h1>
          <p className="text-sm text-white/60 font-light mb-10 max-w-xs leading-relaxed">
            Découvrez des boutiques soigneusement sélectionnées.
          </p>
          <Link
            to={ROUTES.SHOPS}
            className="inline-flex items-center gap-3 bg-accent-500 text-white px-10 py-3.5 text-xs font-medium tracking-[0.25em] uppercase transition-colors hover:bg-accent-600"
          >
            Découvrir
            <ArrowRight size={14} strokeWidth={1.5} />
          </Link>
        </div>

        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-white/40">
          <span className="text-[10px] tracking-[0.3em] uppercase">Scroll</span>
          <div className="w-px h-8 bg-accent-400/60 animate-pulse" />
        </div>
      </section>

      {/* ── CATÉGORIES — depuis l'API ────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-6 py-24">
        <div className="flex items-end justify-between mb-12">
          <div>
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">Explorer</p>
            <h2 className="text-4xl font-serif font-light text-gray-900">Nos catégories</h2>
          </div>
          <Link
            to={ROUTES.SHOPS}
            className="hidden md:inline-flex items-center gap-2 text-xs text-stone-400 hover:text-gray-900 transition-colors tracking-wider uppercase"
          >
            Tout voir <ArrowRight size={12} strokeWidth={1.5} />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {catsLoading
            ? Array.from({ length: 8 }).map((_, i) => <CategorySkeleton key={i} />)
            : categories.filter((c) => !c.parent_id).slice(0, 8).map((cat, i) => (
                <CategoryCard key={cat.id} category={cat} index={i} />
              ))
          }
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── NOUVEAUTÉS — produits réels ──────────────────────────────────────── */}
      <section className="bg-stone-50 py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-end justify-between mb-12">
            <div>
              <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
                Vient d'arriver
              </p>
              <h2 className="text-4xl font-serif font-light text-gray-900">Nouveautés</h2>
            </div>
            <Link
              to={ROUTES.SHOPS}
              className="hidden md:inline-flex items-center gap-2 text-xs text-stone-400 hover:text-gray-900 transition-colors tracking-wider uppercase"
            >
              Voir tout <ArrowRight size={12} strokeWidth={1.5} />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-10">
            {productsLoading
              ? Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)
              : products.length > 0
              ? products.map((p) => <ProductCard key={p.id} product={p} isNew />)
              : Array.from({ length: 4 }).map((_, i) => (
                  <div key={i}>
                    <div className="aspect-[3/4] bg-stone-200 mb-3" />
                    <div className="h-2.5 bg-stone-200 rounded w-1/4 mb-2" />
                    <div className="h-4 bg-stone-200 rounded w-3/4 mb-1.5" />
                    <div className="h-3 bg-stone-200 rounded w-1/3" />
                  </div>
                ))}
          </div>

          <div className="mt-12 text-center md:hidden">
            <Link
              to={ROUTES.SHOPS}
              className="inline-flex items-center gap-2 text-xs text-stone-500 hover:text-gray-900 tracking-wider uppercase border-b border-stone-300 pb-0.5"
            >
              Voir tous les produits <ArrowRight size={12} strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── ÉDITORIAL — 2 colonnes ───────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-6 py-24">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {EDITORIALS.map((item) => (
            <Link
              key={item.slug}
              to={ROUTES.CATEGORY(item.slug)}
              className="group block"
            >
              <div className="overflow-hidden aspect-[4/5] mb-6">
                <img
                  src={item.image}
                  alt={item.label}
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
              <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
                {item.label}
              </p>
              <h3 className="text-2xl font-serif font-light italic text-gray-900 mb-1">{item.title}</h3>
              <p className="text-sm text-stone-500 mb-4">{item.description}</p>
              <span className="inline-flex items-center gap-2 text-xs tracking-wider uppercase text-gray-900 border-b border-gray-300 pb-0.5 group-hover:border-gray-900 transition-colors">
                {item.cta} <ArrowRight size={12} strokeWidth={1.5} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── DIAGONALE ────────────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-6 py-24 overflow-hidden">
        <div className="mb-16">
          <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
            Inspirations
          </p>
          <h2 className="text-4xl font-serif font-light text-gray-900">Coup de cœur</h2>
        </div>

        <div className="flex gap-4 items-start">
          {[
            { src: imgDiag1, offset: "mt-0" },
            { src: imgDiag2, offset: "mt-12" },
            { src: imgDiag3, offset: "mt-24" },
            { src: imgDiag4, offset: "mt-36" },
          ].map(({ src, offset }, i) => (
            <div key={i} className={`flex-1 overflow-hidden ${offset}`}>
              <img
                src={src}
                alt={`Inspiration ${i + 1}`}
                className="w-full aspect-[3/4] object-cover hover:scale-105 transition-transform duration-700"
              />
            </div>
          ))}
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── UNIVERS — Maison & Électronique ─────────────────────────────────── */}
      <section className="bg-stone-50 py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="mb-12">
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
              À découvrir
            </p>
            <h2 className="text-4xl font-serif font-light text-gray-900">Univers & styles</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Link
              to={ROUTES.CATEGORY("maison")}
              className="group relative overflow-hidden aspect-square block"
            >
              <img
                src={imgMaisonEdit}
                alt="Maison"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors duration-300" />
              <div className="absolute bottom-8 left-8">
                <p className="text-[11px] tracking-[0.3em] uppercase text-white/70 mb-1">Univers</p>
                <p className="text-3xl font-serif font-light italic text-white">Maison & Déco</p>
              </div>
            </Link>

            <Link
              to={ROUTES.CATEGORY("electronique")}
              className="group relative overflow-hidden aspect-square block"
            >
              <img
                src={imgElectEdit}
                alt="Électronique"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors duration-300" />
              <div className="absolute bottom-8 left-8">
                <p className="text-[11px] tracking-[0.3em] uppercase text-white/70 mb-1">Univers</p>
                <p className="text-3xl font-serif font-light italic text-white">Électronique</p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── NEWSLETTER ──────────────────────────────────────────────────────── */}
      <section className="bg-stone-900 py-24 px-6">
        <div className="max-w-xl mx-auto text-center">
          <p className="text-[11px] tracking-[0.4em] uppercase text-accent-400 mb-4">
            Rejoignez-nous
          </p>
          <h2 className="text-4xl font-serif font-light text-white mb-3">Restez inspiré(e)</h2>
          <p className="text-stone-400 text-sm mb-10 leading-relaxed">
            Recevez en avant-première nos nouvelles collections, offres exclusives et
            sélections de la semaine.
          </p>
          <div className="flex max-w-sm mx-auto">
            <input
              type="email"
              placeholder="Votre adresse e-mail"
              className="flex-1 bg-white/5 border border-stone-700 text-white placeholder-stone-500 px-4 py-3 text-sm focus:outline-none focus:border-stone-400 transition-colors"
            />
            <button className="bg-accent-500 text-white px-6 py-3 text-xs font-medium tracking-[0.15em] uppercase hover:bg-accent-600 transition-colors whitespace-nowrap">
              S'inscrire
            </button>
          </div>
          <p className="text-stone-600 text-[11px] mt-4">
            Aucun spam. Désabonnement en un clic.
          </p>
        </div>
      </section>

    </div>
  );
}
