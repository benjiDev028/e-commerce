import { cva } from "class-variance-authority";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag, User } from "lucide-react";
import { cn } from "../../utils/cn";
import { useAuthStore } from "../../store/authStore";
import { useCartStore } from "../../store/cartStore";
import { ROUTES } from "../../constants/routes";
import { authApi } from "../../lib/api/auth.api";

// ─── Variantes CVA ────────────────────────────────────────────────────────────

const navbarVariants = cva(
  // Base commune à toutes les variantes — blur conservé sur toutes
  "sticky top-0 z-50 w-full backdrop-blur-md transition-colors duration-300",
  {
    variants: {
      variant: {
        // Fond blanc flou — page standard
        default: "bg-white/80 border-b border-gray-100",
        // Transparent flou — à poser sur un hero image (texte blanc)
        transparent: "bg-white/10 border-transparent",
        // Fond sombre flou — page dark ou section colorée
        dark: "bg-gray-900/90 border-b border-gray-800",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const logoVariants = cva("text-lg font-semibold tracking-tight", {
  variants: {
    variant: {
      default:     "text-gray-900",
      transparent: "text-white",
      dark:        "text-white",
    },
  },
  defaultVariants: { variant: "default" },
});

const linkVariants = cva("text-sm transition-colors", {
  variants: {
    variant: {
      default:     "text-gray-500 hover:text-gray-900",
      transparent: "text-white/80 hover:text-white",
      dark:        "text-gray-400 hover:text-white",
    },
  },
  defaultVariants: { variant: "default" },
});

const iconVariants = cva("transition-colors", {
  variants: {
    variant: {
      default:     "text-gray-600 hover:text-gray-900",
      transparent: "text-white/80 hover:text-white",
      dark:        "text-gray-400 hover:text-white",
    },
  },
  defaultVariants: { variant: "default" },
});

const badgeVariants = cva(
  "absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full text-[10px] font-medium flex items-center justify-center",
  {
    variants: {
      variant: {
        default:     "bg-gray-900 text-white",
        transparent: "bg-white text-gray-900",
        dark:        "bg-white text-gray-900",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

// ─── Composant ────────────────────────────────────────────────────────────────

/**
 * Navbar réutilisable avec variantes CVA.
 *
 * @param {"default"|"transparent"|"dark"} variant
 * @param {Array<{label: string, to: string}>} links - liens de navigation centrale (optionnel)
 * @param {string} className - classes supplémentaires
 */
export function Navbar({ variant = "default", links = [], className }) {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const cartCount = useCartStore((s) =>
    s.items.reduce((acc, i) => acc + i.quantity, 0)
  );

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    if (refreshToken) {
      await authApi.logout(refreshToken).catch(() => {});
    }
    logout();
    navigate(ROUTES.LOGIN);
  };

  const defaultLinks = [
    { label: "Boutiques", to: ROUTES.SHOPS },
  ];

  const navLinks = links.length > 0 ? links : defaultLinks;

  return (
    <header className={cn(navbarVariants({ variant }), className)}>
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">

        {/* Logo */}
        <Link to={ROUTES.HOME} className={logoVariants({ variant })}>
          MultiShop
        </Link>

        {/* Nav centrale */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map(({ label, to }) => (
            <Link key={to} to={to} className={linkVariants({ variant })}>
              {label}
            </Link>
          ))}
        </nav>

        {/* Actions droite */}
        <div className="flex items-center gap-5">

          {/* Panier */}
          <Link to={ROUTES.CART} className={cn("relative", iconVariants({ variant }))}>
            <ShoppingBag size={22} strokeWidth={1.5} />
            {cartCount > 0 && (
              <span className={badgeVariants({ variant })}>
                {cartCount}
              </span>
            )}
          </Link>

          {/* Compte */}
          {user ? (
            <div className="relative group">
              <button className={cn("flex items-center gap-1 text-sm font-medium", linkVariants({ variant }))}>
                {user.first_name}
              </button>
              <div className="absolute right-0 top-8 w-44 bg-white border border-gray-100 rounded-xl shadow-lg py-1 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                <Link
                  to={ROUTES.ACCOUNT_PROFILE}
                  className="block px-4 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                >
                  Mon compte
                </Link>
                <Link
                  to={ROUTES.ACCOUNT_ORDERS}
                  className="block px-4 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                >
                  Mes commandes
                </Link>
                <hr className="my-1 border-gray-100" />
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-gray-50"
                >
                  Déconnexion
                </button>
              </div>
            </div>
          ) : (
            <Link to={ROUTES.LOGIN} className={cn("font-medium", linkVariants({ variant }))}>
              Connexion
            </Link>
          )}
        </div>

      </div>
    </header>
  );
}
