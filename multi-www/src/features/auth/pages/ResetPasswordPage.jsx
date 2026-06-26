import ResetPasswordForm from "../components/ResetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <div className="auth-card">
      <span className="auth-logo">MultiShop</span>
      <h1 className="auth-title">Nouveau mot de passe</h1>
      <p className="auth-subtitle">
        Entrez le code reçu par e-mail et choisissez un nouveau mot de passe.
      </p>
      <ResetPasswordForm />
    </div>
  );
}
