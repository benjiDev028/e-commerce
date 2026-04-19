import { NavLink, Outlet } from "react-router-dom";
import { Store } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { useAuthStore } from "../../../store/authStore";
import { cn } from "../../../utils/cn";

const BASE_NAV = [
  { label: "Profil", to: ROUTES.ACCOUNT_PROFILE },
  { label: "Adresses", to: ROUTES.ACCOUNT_ADDRESSES },
  { label: "Commandes", to: ROUTES.ACCOUNT_ORDERS },
  { label: "Favoris", to: ROUTES.ACCOUNT_WISHLIST },
];

export default function AccountLayout() {
  const user = useAuthStore((s) => s.user);
  const isCustomer = user?.role === "customer";

  return (
    <div className="max-w-5xl mx-auto px-6 py-16">
      <h1 className="text-2xl font-light text-stone-900 mb-10 tracking-wide">
        Mon compte
      </h1>
      <div className="flex gap-12">
        {/* Sidebar */}
        <nav className="flex flex-col gap-0.5 w-48 shrink-0">
          {BASE_NAV.map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "px-4 py-2.5 text-sm transition-colors",
                  isActive
                    ? "bg-stone-900 text-white font-medium"
                    : "text-stone-500 hover:text-stone-900 hover:bg-stone-50"
                )
              }
            >
              {label}
            </NavLink>
          ))}

          {isCustomer && (
            <>
              <div className="my-3 border-t border-stone-100" />
              <NavLink
                to={ROUTES.BECOME_SELLER}
                className={({ isActive }) =>
                  cn(
                    "px-4 py-2.5 text-sm transition-colors flex items-center gap-2",
                    isActive
                      ? "bg-stone-900 text-white font-medium"
                      : "text-stone-500 hover:text-stone-900 hover:bg-stone-50"
                  )
                }
              >
                <Store size={14} strokeWidth={1.5} />
                Devenir vendeur
              </NavLink>
            </>
          )}
        </nav>

        {/* Contenu */}
        <div className="flex-1 min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
