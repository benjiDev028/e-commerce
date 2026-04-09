import { Link } from "react-router-dom";
import CustomerRegisterForm from "../components/CustomerRegisterForm";
import { ROUTES } from "../../../constants/routes";

const FEATURES = [
  { icon: "🛍️", label: "Accédez à des milliers de boutiques" },
  { icon: "📦", label: "Suivez vos commandes en temps réel" },
  { icon: "💳", label: "Paiements sécurisés et protégés" },
];

export default function CustomerRegisterPage() {
  return (
    <>
      {/* Navbar */}
      <nav className="auth-navbar">
        <Link to={ROUTES.LOGIN} className="auth-navbar__login">
          Se connecter
        </Link>
        <Link to={ROUTES.CUSTOMER_REGISTER} className="auth-navbar__register">
          Créer un compte
        </Link>
      </nav>

      {/* Layout 2 colonnes */}
      <div className="auth-page" style={{ paddingTop: "3.5rem" }}>

        {/* Colonne gauche — Hero */}
        <div className="auth-hero">
          <span className="auth-hero__brand">MultiShop</span>
          <h1 className="auth-hero__title">
            Vos boutiques préférées,{" "}
            <strong>en un seul endroit.</strong>
          </h1>
          <p className="auth-hero__subtitle">
            Créez votre compte client et accédez à des milliers de boutiques,
            gérez vos commandes et profitez d'une expérience shopping simplifiée.
          </p>
          <ul className="auth-hero__features">
            {FEATURES.map((f) => (
              <li key={f.label} className="auth-hero__feature">
                <span className="auth-hero__feature-icon">{f.icon}</span>
                {f.label}
              </li>
            ))}
          </ul>
        </div>

        {/* Colonne droite — Formulaire */}
        <div className="auth-panel">
          <div className="auth-card">
            <h2 className="auth-title">Créer un compte</h2>
            <p className="auth-subtitle">
              Rejoignez MultiShop et découvrez nos boutiques.
            </p>

            <CustomerRegisterForm />

            <p className="auth-legal">
              En créant un compte, vous acceptez nos{" "}
              <a href="#">Conditions d'utilisation</a> et notre{" "}
              <a href="#">Politique de confidentialité</a>.
            </p>
          </div>
        </div>

      </div>
    </>
  );
}