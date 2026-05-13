import LoginForm from "../components/LoginForm";

export default function LoginPage() {
  return (
    <div className="auth-card">

      <span className="auth-logo">MultiShop</span>

      <h1 className="auth-title">Connexion</h1>
      <p className="auth-subtitle">
        Accédez à votre compte et à toutes vos boutiques.
      </p>

      <LoginForm />

      <p className="auth-legal">
        Vos informations sont protégées conformément à notre{" "}
        <a href="/politique-confidentialite">Politique de confidentialité</a>.
      </p>

    </div>
  );
}
