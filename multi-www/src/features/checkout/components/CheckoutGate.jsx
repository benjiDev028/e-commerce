import { Link, useLocation, useNavigate } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";

export default function CheckoutGate({ children }) {
  const token = useAuthStore((s) => s.token);
  const location = useLocation();
  const navigate = useNavigate();

  if (token || location.state?.isGuest) return children;

  return (
    <div className="max-w-sm mx-auto px-6 py-20 text-center">
      <div className="inline-flex items-center justify-center w-14 h-14 bg-accent-50 mb-6">
        <ShoppingBag size={24} strokeWidth={1.5} className="text-accent-500" />
      </div>

      <h1 className="text-2xl font-serif font-light text-stone-900 mb-2">
        Presque là !
      </h1>
      <p className="text-sm text-stone-500 leading-relaxed mb-8">
        Connectez-vous, créez un compte ou continuez sans inscription.
        <br />
        Votre panier est sauvegardé.
      </p>

      <div className="space-y-3">
        <Link
          to={ROUTES.LOGIN}
          state={{ from: location }}
          className="block w-full py-3.5 bg-accent-500 text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-accent-600 transition-colors"
        >
          Se connecter
        </Link>
        <Link
          to={ROUTES.REGISTER}
          state={{ from: location }}
          className="block w-full py-3.5 border border-stone-200 text-stone-900 text-xs font-medium tracking-[0.18em] uppercase hover:bg-stone-50 transition-colors"
        >
          Créer un compte
        </Link>
        <button
          onClick={() => navigate(ROUTES.CHECKOUT, { state: { ...location.state, isGuest: true }, replace: true })}
          className="w-full py-3 text-stone-400 text-xs font-medium tracking-[0.18em] uppercase hover:text-stone-700 transition-colors"
        >
          Continuer sans compte →
        </button>
      </div>

      <p className="text-[11px] text-stone-400 mt-6">
        Création en 30 secondes · Suivi de commandes inclus
      </p>
    </div>
  );
}
