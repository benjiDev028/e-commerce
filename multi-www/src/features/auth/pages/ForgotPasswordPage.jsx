import AuthLayout from "../components/AuthLayout";
import ForgotPasswordForm from "../components/ForgotPasswordForm";

const FEATURES = [
  { icon: "🔐", label: "Récupérez l'accès à votre compte en toute sécurité" },
  { icon: "✉️", label: "Un code à 8 caractères envoyé par e-mail (et SMS)" },
  { icon: "⚡", label: "Réinitialisez votre mot de passe en 2 étapes" },
];

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title={
        <>
          Retrouvez l'accès <strong>à votre compte.</strong>
        </>
      }
      subtitle="Pas de panique : nous vous aidons à créer un nouveau mot de passe en quelques minutes."
      features={FEATURES}
      cardTitle="Mot de passe oublié"
      cardSubtitle="Entrez votre email pour recevoir un code de réinitialisation."
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}