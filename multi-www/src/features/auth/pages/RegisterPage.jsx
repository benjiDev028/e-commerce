import RegisterForm from "../components/RegisterForm";

export default function RegisterPage() {
  return (
    <div className="auth-page">
      <div className="auth-card">

        {/* Logo */}
        <span className="auth-logo">MultiShop</span>

        {/* Titre */}
        <h1 className="auth-title">Créer votre identifiant MultiShop</h1>
        <p className="auth-subtitle">
          Un compte pour accéder à toutes les boutiques,<br />
          vos commandes et votre espace personnel.
        </p>

        {/* Formulaire */}
        <RegisterForm />

        {/* Mentions légales */}
        <p className="auth-legal">
          En créant un compte, vous acceptez nos{" "}
          <a href="#">Conditions d'utilisation</a> et notre{" "}
          <a href="#">Politique de confidentialité</a>.
        </p>

      </div>
    </div>
  );
}
