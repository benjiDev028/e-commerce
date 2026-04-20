import { Link } from "react-router-dom";
import { ROUTES } from "../constants/routes";

const NAV = [
  {
    title: "Découvrir",
    links: [
      { label: "Accueil", to: ROUTES.HOME },
      { label: "Boutiques", to: ROUTES.SHOPS },
      { label: "Panier", to: ROUTES.CART },
    ],
  },
  {
    title: "Mon compte",
    links: [
      { label: "Profil", to: ROUTES.ACCOUNT_PROFILE },
      { label: "Mes commandes", to: ROUTES.ACCOUNT_ORDERS },
      { label: "Mes favoris", to: ROUTES.ACCOUNT_WISHLIST },
    ],
  },
  {
    title: "Légal",
    links: [
      { label: "Conditions générales", to: "/" },
      { label: "Confidentialité", to: "/" },
      { label: "Cookies", to: "/" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="bg-stone-900 text-white mt-auto">
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <p className="text-sm font-semibold tracking-[0.2em] uppercase mb-3">Multi</p>
            <p className="text-xs text-stone-400 leading-relaxed max-w-[180px]">
              La marketplace des boutiques indépendantes en Afrique .
            </p>
          </div>

          {/* Nav columns */}
          {NAV.map(({ title, links }) => (
            <div key={title}>
              <p className="text-[10px] font-medium text-stone-500 uppercase tracking-widest mb-4">
                {title}
              </p>
              <ul className="space-y-2.5">
                {links.map(({ label, to }) => (
                  <li key={label}>
                    <Link
                      to={to}
                      className="text-xs text-stone-400 hover:text-white transition-colors"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-stone-800 mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-[11px] text-stone-600">
            © {new Date().getFullYear()} Core technologies. Tous droits réservés.
          </p>
          <p className="text-[11px] text-stone-700">Fait au Québec 🍁</p>
        </div>
      </div>
    </footer>
  );
}
