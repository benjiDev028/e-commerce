import { ChevronDown, Loader2 } from "lucide-react";
import { SORT_OPTIONS } from "../../hooks/useProductListing";

export function SortSelect({ value, onChange, options = SORT_OPTIONS }) {
  return (
    <label className="relative inline-flex items-center gap-2 text-xs text-stone-500">
      <span className="hidden sm:inline">Trier par</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none bg-white border border-stone-200 rounded-full pl-4 pr-9 py-2 text-xs font-medium text-stone-900 focus:outline-none focus:border-stone-900 cursor-pointer"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown size={13} strokeWidth={1.5} className="absolute right-3 pointer-events-none text-stone-500" />
    </label>
  );
}

export function LoadMoreButton({ shown, total, hasMore, isLoading, onClick }) {
  if (!total) return null;
  return (
    <div className="mt-14 flex flex-col items-center gap-4">
      <p className="text-xs text-stone-400">
        {shown} sur {total} produit{total > 1 ? "s" : ""}
      </p>
      <div className="w-40 h-0.5 bg-stone-100 rounded-full overflow-hidden">
        <div className="h-full bg-stone-900 rounded-full transition-all duration-500" style={{ width: `${Math.min(100, (shown / total) * 100)}%` }} />
      </div>
      {hasMore && (
        <button
          onClick={() => onClick()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 border border-stone-900 text-stone-900 px-8 py-3 text-xs font-medium tracking-[0.2em] uppercase rounded-full hover:bg-stone-900 hover:text-white transition-colors disabled:opacity-60"
        >
          {isLoading && <Loader2 size={13} className="animate-spin" />}
          Voir plus
        </button>
      )}
    </div>
  );
}
