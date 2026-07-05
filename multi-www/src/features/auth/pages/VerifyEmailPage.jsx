import VerifyEmailForm from "../components/VerifyEmailForm";

export default function VerifyEmailPage() {
  return (
    <div className="auth-card">
      <span className="auth-logo">MultiShop</span>
      <h1 className="auth-title">Vérification de l'adresse e-mail</h1>
      <p className="auth-subtitle">
        Un code à 8 caractères a été envoyé à votre adresse e-mail.
      </p>
      <VerifyEmailForm />
    </div>
  );
}
