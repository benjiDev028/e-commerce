import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { Button } from "../ui/Button";
import { ROUTES } from "../../constants/routes";

export default function Header() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate(ROUTES.LOGIN);
  };

  return (
    <header className="h-16 border-b border-gray-200 bg-white px-6 flex items-center justify-between">
      <Link to={ROUTES.DASHBOARD} className="text-xl font-bold text-primary-600">
        MultiShop
      </Link>

      <nav className="flex items-center gap-4">
        {user ? (
          <>
            <span className="text-sm text-gray-600">{user.email}</span>
            <Button variant="outline" size="sm" onClick={handleLogout}>
              Déconnexion
            </Button>
          </>
        ) : (
          <>
            <Link to={ROUTES.LOGIN} className="text-sm text-gray-600 hover:text-gray-900">
              Connexion
            </Link>
            <Button size="sm" onClick={() => navigate(ROUTES.REGISTER)}>
              S'inscrire
            </Button>
          </>
        )}
      </nav>
    </header>
  );
}
