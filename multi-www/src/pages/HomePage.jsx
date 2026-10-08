import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Quote } from "lucide-react";
import { ROUTES } from "../constants/routes";
import { productApi } from "../lib/api/product.api";
import { categoryApi } from "../lib/api/category.api";
import { toSlug } from "../utils/toSlug";
import { cn } from "../utils/cn";
import { useInView } from "../hooks/useInView";
import { useRecentlyViewedStore } from "../store/recentlyViewedStore";
import ProductCard from "../components/ui/ProductCard";

// Images éditoriales (sections fixes de la page)
import imgDiag1      from "../assets/images/diagonales/diagonale_1.png";
import imgMaisonEdit from "../assets/images/maison/maison.png";
import imgElectEdit  from "../assets/images/electronique/elec.png";

import imgMode  from "../assets/images/categories/Mode.png";
import imgMaison from "../assets/images/categories/Maison.png";
import imgElec  from "../assets/images/categories/Electronique.png";
import imgBeaute from "../assets/images/categories/Beaute.png";
import imgSport from "../assets/images/categories/Sport.png";
import imgLivre from "../assets/images/categories/Livre.png";
import imgAlim  from "../assets/images/categories/Alimentation.png";
import imgJouet from "../assets/images/categories/Jouet.png";
import Seo from "../components/common/Seo";

const CATEGORY_IMAGES = {
  mode:         imgMode,
  maison:       imgMaison,
  electronique: imgElec,
  beaute:       imgBeaute,
  sport:        imgSport,
  livres:       imgLivre,
  alimentation: imgAlim,
  jouets:       imgJouet,
};


const STATS = [
  { value: "500+", label: "Produits disponibles" },
  { value: "50+",  label: "Boutiques partenaires" },
  { value: "98%",  label: "Clients satisfaits" },
  { value: "7j/7", label: "Support client" },
];

const TRUST_ITEMS = [
  "Livraison rapide à Kinshasa",
  "Retours sous 30 jours",
  "Paiement sécurisé SSL",
  "Mobile Money accepté",
  "Support 7j/7",
  "Plus de 500 produits",
  "50+ boutiques partenaires",
];

const DARK_STATS = [
  { value: "500+", label: "Produits disponibles" },
  { value: "50+",  label: "Boutiques partenaires" },
  { value: "98%",  label: "Clients satisfaits" },
];

const TESTIMONIALS = [
  {
    name: "Isabelle M.",
    city: "kinshasa",
    initials: "IM",
    text: "Une expérience d'achat vraiment agréable. Les boutiques sont soigneusement sélectionnées et la qualité est au rendez-vous.",
  },
  {
    name: "Thomas K.",
    city: "Kinshasa",
    initials: "TK",
    text: "J'ai trouvé des articles uniques introuvables ailleurs. Livraison rapide, emballage soigné — je recommande sans hésiter.",
  },
  {
    name: "Amara D.",
    city: "kinshasa",
    initials: "AD",
    text: "Le service client est exceptionnel. Un petit souci sur ma commande a été réglé en moins d'une heure. Bravo à toute l'équipe !",
  },
];


// ─── FadeIn wrapper ─────────────────────────────────────────────────────────────

function FadeIn({ children, delay = 0, className = "" }) {
  const [ref, inView] = useInView();
  return (
    <div
      ref={ref}
      className={cn(inView ? "animate-fade-in-up" : "opacity-0", className)}
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

// ─── CategoryCard ───────────────────────────────────────────────────────────────

function CategoryCard({ category, index }) {
  const [ref, inView] = useInView();
  const slug  = toSlug(category.name);
  const image = CATEGORY_IMAGES[slug] ?? null;

  return (
    <div
      ref={ref}
      className={cn(inView ? "animate-scale-in" : "opacity-0")}
      style={{ animationDelay: `${Math.min(index, 7) * 80}ms` }}
    >
      <Link
        to={ROUTES.CATEGORY(slug)}
        className="group relative overflow-hidden aspect-[3/4] block bg-stone-200 rounded-2xl shadow-sm transition-shadow duration-300 hover:shadow-xl hover:shadow-black/10"
      >
        {image && (
          <img
            src={image}
            alt={category.name}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        )}
        <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition-colors duration-300" />
        <div className="absolute inset-x-0 bottom-0 p-4">
          <span className="inline-flex items-center bg-black/30 backdrop-blur-sm rounded-full px-3.5 py-1.5 text-[10px] tracking-[0.3em] uppercase text-white font-medium ring-1 ring-white/20">
            {category.name}
          </span>
        </div>
      </Link>
    </div>
  );
}

function CategorySkeleton() {
  return <div className="aspect-[3/4] bg-stone-100 animate-pulse" />;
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
    queryFn:  () => productApi.getAll({ sort: "newest", limit: 4 }),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const { data: categories = [], isLoading: catsLoading } = useQuery({
    queryKey: ["nav-categories"],
    queryFn:  categoryApi.getAll,
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });

  const products = productsData?.data ?? [];
  const recentlyViewed = useRecentlyViewedStore((s) => s.items);

  return (
    <div className="min-h-screen bg-white">
      <Seo path="/" />

      {/* ── HERO ────────────────────────────────────────────────────────────── */}
      <section className="relative h-screen overflow-hidden -mt-24">
        <img
          src={imgDiag1}
          alt="Hero"
          className="absolute inset-0 w-full h-full object-cover object-center animate-kenburns"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/20 to-black/55" />

        <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6">
          <p
            className="text-[11px] tracking-[0.5em] uppercase mb-6 text-accent-300 opacity-0 animate-fade-in"
            style={{ animationDelay: "300ms" }}
          >
            Nouvelle Collection
          </p>
          <h1
            className="font-serif text-5xl md:text-8xl lg:text-9xl font-light italic tracking-tight mb-5 leading-[1.0]"
          >
            <span className="inline-block opacity-0 animate-rise" style={{ animationDelay: "450ms" }}>Vivre</span>{" "}
            <span className="inline-block opacity-0 animate-rise" style={{ animationDelay: "600ms" }}>autrement</span>
          </h1>
          <p
            className="text-sm text-white/60 font-light mb-10 max-w-xs leading-relaxed opacity-0 animate-fade-in"
            style={{ animationDelay: "800ms" }}
          >
            Découvrez des boutiques soigneusement sélectionnées.
          </p>
          <div className="opacity-0 animate-fade-in" style={{ animationDelay: "1000ms" }}>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                to={ROUTES.SHOPS}
                className="group inline-flex items-center gap-3 bg-accent-500 text-white px-10 py-3.5 text-xs font-medium tracking-[0.25em] uppercase rounded-full shadow-lg shadow-accent-500/25 transition-all duration-300 hover:bg-accent-600 hover:shadow-accent-500/40 hover:shadow-xl"
              >
                Découvrir
                <ArrowRight size={14} strokeWidth={1.5} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link
                to={ROUTES.SHOPS}
                className="inline-flex items-center gap-2 text-white/85 border border-white/40 backdrop-blur-sm px-8 py-3.5 text-xs tracking-[0.25em] uppercase rounded-full hover:bg-white/10 hover:border-white transition-all duration-300"
              >
                Voir les boutiques
              </Link>
            </div>

            <div
              className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[11px] text-white/70"
            >
              <span className="flex items-center gap-1 text-amber-300 tracking-wide">
                ★★★★★ <span className="text-white/70 ml-1">4,9/5</span>
              </span>
              <span className="w-1 h-1 rounded-full bg-white/30" />
              <span>2 400+ avis vérifiés</span>
              <span className="w-1 h-1 rounded-full bg-white/30" />
              <span>Livraison 24h à Kinshasa</span>
              <span className="w-1 h-1 rounded-full bg-white/30" />
              <span>Mobile Money sécurisé</span>
            </div>
          </div>
        </div>

        <div
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-white/40 opacity-0 animate-fade-in"
          style={{ animationDelay: "1300ms" }}
        >
          <span className="text-[10px] tracking-[0.3em] uppercase">Scroll</span>
          <div className="w-px h-8 bg-accent-400/60 animate-pulse" />
        </div>
      </section>

      {/* ── MARQUEE RÉASSURANCE ─────────────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="relative overflow-hidden border-b border-stone-100 bg-white py-4"
      >
        <div className="flex w-max whitespace-nowrap animate-marquee-slow">
          {[...TRUST_ITEMS, ...TRUST_ITEMS].map((item, i) => (
            <span
              key={i}
              className="mx-8 inline-flex items-center gap-3 text-[11px] tracking-[0.25em] uppercase text-stone-400"
            >
              <span className="h-1 w-1 rounded-full bg-accent-500" />
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* ── STATS STRIP ──────────────────────────────────────────────────────── */}
      <section className="bg-stone-50 border-b border-stone-100">
        <div className="max-w-7xl mx-auto px-6 py-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {STATS.map(({ value, label }, i) => (
              <FadeIn key={label} delay={i * 120}>
                <p className="text-3xl md:text-4xl font-serif font-light text-stone-900 mb-1.5">
                  {value}
                </p>
                <p className="text-[11px] text-stone-400 uppercase tracking-wider">{label}</p>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── CATÉGORIES ───────────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <FadeIn className="flex items-end justify-between mb-12">
          <div>
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">Explorer</p>
            <h2 className="text-4xl font-serif font-light text-gray-900">Nos catégories</h2>
          </div>
          <Link
            to={ROUTES.SHOPS}
            className="inline-flex items-center gap-2 text-xs text-stone-400 hover:text-gray-900 transition-colors tracking-wider uppercase"
          >
            Tout voir <ArrowRight size={12} strokeWidth={1.5} />
          </Link>
        </FadeIn>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {catsLoading
            ? Array.from({ length: 4 }).map((_, i) => <CategorySkeleton key={i} />)
            : categories.filter((c) => !c.parent_id).slice(0, 4).map((cat, i) => (
                <CategoryCard key={cat.id} category={cat} index={i} />
              ))
          }
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── NOUVEAUTÉS ───────────────────────────────────────────────────────── */}
      <section className="bg-stone-50 py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <FadeIn className="flex items-end justify-between mb-12">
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
          </FadeIn>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-5 gap-y-12">
            {productsLoading
              ? Array.from({ length: 4 }).map((_, i) => <ProductSkeleton key={i} />)
              : products.length > 0
              ? products.map((p, i) => <ProductCard key={p.id} product={p} isNew index={i} />)
              : Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="animate-pulse">
                    <div className="aspect-[3/4] bg-stone-200 mb-4" />
                    <div className="h-2 bg-stone-200 rounded w-1/4 mb-2" />
                    <div className="h-3.5 bg-stone-200 rounded w-3/4 mb-1.5" />
                    <div className="h-2 bg-stone-200 rounded w-1/3 mb-3" />
                    <div className="h-4 bg-stone-200 rounded w-1/4" />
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

      {/* ── UNIVERS — Maison & Électronique ─────────────────────────────────── */}
      <section className="bg-stone-50 py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <FadeIn className="mb-12">
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
              À découvrir
            </p>
            <h2 className="text-4xl font-serif font-light text-gray-900">Univers & styles</h2>
          </FadeIn>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FadeIn delay={0}>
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
            </FadeIn>
            <FadeIn delay={150}>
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
            </FadeIn>
          </div>
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── VENDRE SUR ZARIHA — section éditoriale sombre ────────────────────── */}
      <section className="bg-stone-900 py-16 sm:py-24 text-white">
        <FadeIn className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div>
            <p className="text-[11px] tracking-[0.35em] uppercase text-accent-400 mb-4">
              Vous êtes créateur ?
            </p>
            <h2 className="text-4xl font-serif font-light italic text-white leading-tight mb-6">
              Lancez votre boutique,
              <br className="hidden sm:block" /> inspirez la confiance.
            </h2>
            <p className="text-stone-400 text-sm leading-relaxed max-w-md mb-8">
              Ouvrez votre espace sur Zariha en quelques minutes. Vos produits, votre image, et une
              marketplace qui vous met en relation avec des milliers de clients.
            </p>
            <Link
              to={ROUTES.BECOME_SELLER}
              className="group inline-flex items-center gap-2 text-xs tracking-[0.25em] uppercase border border-white/30 rounded-full px-7 py-3 hover:bg-white hover:text-stone-900 transition-all duration-300"
            >
              Rejoindre Zariha
              <ArrowRight size={13} strokeWidth={1.5} className="transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {DARK_STATS.map(({ value, label }) => (
              <div
                key={label}
                className="bg-white/5 ring-1 ring-white/10 rounded-2xl p-5 text-center"
              >
                <p className="font-serif italic text-3xl text-white">{value}</p>
                <p className="text-[10px] text-stone-400 uppercase tracking-[0.2em] mt-2 leading-relaxed">
                  {label}
                </p>
              </div>
            ))}
          </div>
        </FadeIn>
      </section>

      {/* ── TÉMOIGNAGES ──────────────────────────────────────────────────────── */}
      <section className="py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <FadeIn className="text-center mb-14">
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-3">
              Avis clients
            </p>
            <h2 className="text-4xl font-serif font-light text-stone-900">Ce qu'ils disent</h2>
          </FadeIn>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t, i) => (
              <FadeIn key={t.name} delay={i * 120} className="bg-stone-50 p-8 flex flex-col">
                <Quote size={22} strokeWidth={1} className="text-accent-300 mb-5" />
                <p className="text-sm font-serif italic text-stone-700 leading-relaxed flex-1 mb-7">
                  "{t.text}"
                </p>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-accent-100 flex items-center justify-center shrink-0">
                    <span className="text-xs font-semibold text-accent-700">{t.initials}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-stone-900">{t.name}</p>
                    <p className="text-[10px] text-stone-400 mt-0.5">{t.city}</p>
                  </div>
                  <span className="text-amber-400 text-xs tracking-tight shrink-0">★★★★★</span>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      <div className="h-px bg-stone-100" />

      {/* ── RÉCEMMENT CONSULTÉS ──────────────────────────────────────────────── */}
      {recentlyViewed.length > 0 && (
        <section className="py-14 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <FadeIn className="flex items-end justify-between mb-10">
              <div>
                <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
                  Vos dernières visites
                </p>
                <h2 className="text-4xl font-serif font-light text-stone-900">
                  Récemment consultés
                </h2>
              </div>
            </FadeIn>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-5 gap-y-12">
              {recentlyViewed.slice(0, 4).map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </div>
          </div>
        </section>
      )}

      {recentlyViewed.length > 0 && <div className="h-px bg-stone-100" />}

      {/* ── NEWSLETTER ──────────────────────────────────────────────────────── */}
      <section className="bg-stone-900 py-16 sm:py-24 px-4 sm:px-6">
        <FadeIn className="max-w-xl mx-auto text-center">
          <p className="text-[11px] tracking-[0.4em] uppercase text-accent-400 mb-4">
            Rejoignez-nous
          </p>
          <h2 className="text-4xl font-serif font-light text-white mb-3">Restez inspiré(e)</h2>
          <p className="text-stone-400 text-sm mb-10 leading-relaxed">
            Recevez en avant-première nos nouvelles collections, offres exclusives et
            sélections de la semaine.
          </p>
          <div className="flex max-w-sm mx-auto rounded-full border border-stone-700 bg-white/5 overflow-hidden backdrop-blur-sm">
            <input
              type="email"
              placeholder="Votre adresse e-mail"
              className="flex-1 bg-transparent text-white placeholder-stone-500 px-5 py-3 text-sm focus:outline-none transition-colors"
            />
            <button className="bg-accent-500 text-white px-6 py-3 text-xs font-medium tracking-[0.15em] uppercase rounded-full m-0.5 hover:bg-accent-600 transition-colors whitespace-nowrap">
              S'inscrire
            </button>
          </div>
          <p className="text-stone-600 text-[11px] mt-4">
            Aucun spam. Désabonnement en un clic.
          </p>
        </FadeIn>
      </section>

    </div>
  );
}
