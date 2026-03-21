import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag, User } from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { useCartStore } from "../../store/cartStore";
import { ROUTES } from "../../constants/routes";

export default function Header() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const cartCount = useCartStore((s) =>
    s.items.reduce((acc, i) => acc + i.quantity, 0)
  );

  const handleLogout = () => {
    logout();
    navigate(ROUTES.LOGIN);
  };

  return (
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link to={ROUTES.HOME} className="text-lg font-semibold text-gray-900 tracking-tight">
          MultiShop
        </Link>

        {/* Nav centrale */}
        <nav className="hidden md:flex items-center gap-8">
          <Link to={ROUTES.SHOPS} className="text-sm text-gray-500 hover:text-gray-900 transition-colors">
            Boutiques
          </Link>
        </nav>

        {/* Actions droite */}
        <div className="flex items-center gap-5">
          {/* Panier */}
          <Link to={ROUTES.CART} className="relative text-gray-600 hover:text-gray-900 transition-colors">
            <ShoppingBag size={22} strokeWidth={1.5} />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-gray-900 text-white text-[10px] font-medium flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Compte */}
          {user ? (
            <div className="relative group">
              <button className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors">
                <User size={22} strokeWidth={1.5} />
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
            <Link
              to={ROUTES.LOGIN}
              className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors"
            >
              Connexion
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
