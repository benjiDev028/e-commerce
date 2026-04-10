import { Link } from "react-router-dom";
import RegisterForm from "../components/RegisterForm";
import { ROUTES } from "../../../constants/routes";

const FEATURES = [
  { icon: "⚡", label: "Mise en ligne en moins de 5 minutes" },
  { icon: "🔒", label: "Paiements sécurisés et conformes" },
  { icon: "📊", label: "Tableau de bord en temps réel" },
];

export default function RegisterPage() {
  return (
    <>
      {/* Navbar */}
      <nav className="auth-navbar">
        <Link to={ROUTES.LOGIN} className="auth-navbar__login">
          Se connecter
        </Link>
        <Link to={ROUTES.REGISTER} className="auth-navbar__register">
          Créer un compte
        </Link>
      </nav>

      {/* Layout 2 colonnes */}
      <div className="auth-page" style={{ paddingTop: "3.5rem" }}>

        {/* Colonne gauche — Hero */}
        <div className="auth-hero">
          <span className="auth-hero__brand">MultiShop</span>
          <h1 className="auth-hero__title">
            Votre boutique,{" "}
            <strong>en quelques clics.</strong>
          </h1>
          <p className="auth-hero__subtitle">
            Rejoignez des milliers de commerçants qui font confiance à
            MultiShop pour gérer et développer leur activité en ligne.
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
              Rejoignez MultiShop et ouvrez votre boutique.
            </p>

            <RegisterForm />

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