import AuthLayout from "../components/AuthLayout";
import ResetPasswordForm from "../components/ResetPasswordForm";

const FEATURES = [
  { icon: "🔑", label: "Saisissez le code reçu par e-mail" },
  { icon: "🛡️", label: "Choisissez un nouveau mot de passe robuste" },
  { icon: "⚡", label: "Reprenez la main sur votre compte en quelques secondes" },
];

export default function ResetPasswordPage() {
  return (
    <AuthLayout
      title={
        <>
          Un nouveau départ <strong>en toute sécurité.</strong>
        </>
      }
      subtitle="Étape 2 sur 2 — définissez votre nouveau mot de passe et reprenez la main."
      features={FEATURES}
      cardTitle="Nouveau mot de passe"
      cardSubtitle="Entrez le code reçu par e-mail et choisissez un nouveau mot de passe."
    >
      <ResetPasswordForm />
    </AuthLayout>
  );
}