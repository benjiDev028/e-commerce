import { Heart, Package } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useWishlistStore } from "../../store/wishlistStore";
import { ROUTES } from "../../constants/routes";
import { cn } from "../../utils/cn";

function WishlistToast({ items, added }) {
  return (
    <div className="w-72 bg-white border border-stone-100 shadow-lg p-4">
      <p className="text-xs font-medium text-stone-900 mb-3">
        {added ? "Ajouté aux favoris" : "Retiré des favoris"} ·{" "}
        <span className="text-stone-400">{items.length} produit{items.length > 1 ? "s" : ""}</span>
      </p>

      {items.length === 0 ? (
        <p className="text-xs text-stone-400 mb-3">Votre liste est vide.</p>
      ) : (
        <ul className="space-y-2 mb-3">
          {items.slice(0, 3).map((p) => (
            <li key={p.id} className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-stone-100 shrink-0 overflow-hidden">
                {p.main_image ? (
                  <img src={p.main_image} alt={p.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={12} strokeWidth={1} className="text-stone-300" />
                  </div>
                )}
              </div>
              <span className="text-xs text-stone-700 truncate">{p.title}</span>
            </li>
          ))}
          {items.length > 3 && (
            <li className="text-[10px] text-stone-400">+{items.length - 3} autre{items.length - 3 > 1 ? "s" : ""}</li>
          )}
        </ul>
      )}

      <Link
        to={ROUTES.ACCOUNT_WISHLIST}
        className="block text-center text-[11px] text-stone-900 border border-stone-900 py-1.5 hover:bg-stone-900 hover:text-white transition-colors"
        onClick={() => toast.dismiss()}
      >
        Voir mes favoris
      </Link>
    </div>
  );
}

export default function WishlistButton({ product, className }) {
  const { isInWishlist, toggleItem, items } = useWishlistStore();
  const active = isInWishlist(product.id);

  const handleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleItem(product);
    const nextItems = active
      ? items.filter((p) => p.id !== product.id)
      : [...items, product];
    toast.custom(() => <WishlistToast items={nextItems} added={!active} />, {
      duration: 3000,
      id: "wishlist-toast",
    });
  };

  return (
    <button
      type="button"
      aria-label={active ? "Retirer des favoris" : "Ajouter aux favoris"}
      aria-pressed={active}
      onClick={handleClick}
      className={cn(
        "flex items-center justify-center w-8 h-8 bg-white/90 backdrop-blur-sm transition-colors hover:bg-white",
        className
      )}
    >
      <Heart
        size={14}
        strokeWidth={1.5}
        className={cn(
          "transition-colors",
          active ? "fill-accent-500 stroke-accent-500" : "stroke-stone-500"
        )}
      />
    </button>
  );
}
