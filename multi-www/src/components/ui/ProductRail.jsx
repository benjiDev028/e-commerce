import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "../../utils/cn";
import ProductCard from "./ProductCard";

function RailSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[3/4] bg-stone-100 mb-3" />
      <div className="h-2.5 bg-stone-100 rounded w-1/4 mb-2" />
      <div className="h-4 bg-stone-100 rounded w-3/4 mb-1.5" />
      <div className="h-3 bg-stone-100 rounded w-1/3" />
    </div>
  );
}

// Rangée de produits (recommandations, récemment consultés…) — rien si vide
export default function ProductRail({
  eyebrow,
  title,
  products = [],
  isLoading = false,
  count = 4,
  link,
  linkLabel = "Voir tout",
  compact = false,
  className,
}) {
  if (!isLoading && products.length === 0) return null;

  return (
    <section className={className}>
      <div className={cn("flex items-end justify-between", compact ? "mb-6" : "mb-10")}>
        <div>
          {eyebrow && (
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">{eyebrow}</p>
          )}
          <h2 className={cn("font-serif font-light text-stone-900", compact ? "text-2xl" : "text-3xl sm:text-4xl")}>
            {title}
          </h2>
        </div>
        {link && (
          <Link
            to={link}
            className="inline-flex items-center gap-2 text-xs text-stone-400 hover:text-gray-900 transition-colors tracking-wider uppercase shrink-0"
          >
            {linkLabel} <ArrowRight size={12} strokeWidth={1.5} />
          </Link>
        )}
      </div>

      <div className={cn("grid grid-cols-2 gap-x-5 gap-y-10", !compact && "md:grid-cols-4")}>
        {isLoading
          ? Array.from({ length: count }).map((_, i) => <RailSkeleton key={i} />)
          : products.slice(0, count).map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
      </div>
    </section>
  );
}
