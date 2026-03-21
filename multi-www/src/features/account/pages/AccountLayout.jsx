import { NavLink, Outlet } from "react-router-dom";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../lib/utils";

const NAV = [
  { label: "Profil", to: ROUTES.ACCOUNT_PROFILE },
  { label: "Adresses", to: ROUTES.ACCOUNT_ADDRESSES },
  { label: "Commandes", to: ROUTES.ACCOUNT_ORDERS },
];

export default function AccountLayout() {
  return (
    <div className="max-w-5xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-semibold text-gray-900 mb-10">Mon compte</h1>
      <div className="flex gap-12">
        {/* Sidebar */}
        <nav className="flex flex-col gap-1 w-48 shrink-0">
          {NAV.map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "px-4 py-2 rounded-lg text-sm font-medium transition-colors",
                  isActive
                    ? "bg-gray-900 text-white"
                    : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Contenu */}
        <div className="flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
