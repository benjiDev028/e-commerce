import ForgotPasswordForm from "../components/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <div className="auth-card">
      <span className="auth-logo">MultiShop</span>
      <h1 className="auth-title">Mot de passe oublié</h1>
      <p className="auth-subtitle">
        Entrez votre email pour recevoir un code de réinitialisation.
      </p>
      <ForgotPasswordForm />
    </div>
  );
}
