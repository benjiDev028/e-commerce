import { Link } from "react-router-dom";
import { ROUTES } from "../constants/routes";
import { useAuthStore } from "../store/authStore";

export default function WelcomePage() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#f5f5f7] flex flex-col items-center justify-center px-6 py-16">

      {/* Salutation */}
      <p className="text-sm font-semibold tracking-widest text-gray-400 uppercase mb-4">
        Bienvenue
      </p>
      <h1 className="text-5xl md:text-6xl font-semibold text-[#1d1d1f] text-center leading-tight mb-3">
        {user ? `${user.first_name} ${user.last_name}` : "sur MultiShop"}
      </h1>
      <p className="text-lg text-[#6e6e73] text-center max-w-md mb-14">
        Votre compte est prêt. Explorez les boutiques ou gérez votre espace personnel.
      </p>

      {/* Actions rapides */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl">

        <Link
          to={ROUTES.SHOPS}
          className="group flex flex-col gap-2 bg-white rounded-2xl p-6 hover:shadow-md transition-shadow"
        >
          <span className="text-2xl">🛍️</span>
          <span className="font-semibold text-[#1d1d1f]">Boutiques</span>
          <span className="text-sm text-[#6e6e73]">Explorer les vendeurs</span>
        </Link>

        <Link
          to={ROUTES.ACCOUNT_ORDERS}
          className="group flex flex-col gap-2 bg-white rounded-2xl p-6 hover:shadow-md transition-shadow"
        >
          <span className="text-2xl">📦</span>
          <span className="font-semibold text-[#1d1d1f]">Commandes</span>
          <span className="text-sm text-[#6e6e73]">Suivre mes achats</span>
        </Link>

        <Link
          to={ROUTES.ACCOUNT_PROFILE}
          className="group flex flex-col gap-2 bg-white rounded-2xl p-6 hover:shadow-md transition-shadow"
        >
          <span className="text-2xl">👤</span>
          <span className="font-semibold text-[#1d1d1f]">Mon profil</span>
          <span className="text-sm text-[#6e6e73]">Gérer mon compte</span>
        </Link>

      </div>

    </div>
  );
}
