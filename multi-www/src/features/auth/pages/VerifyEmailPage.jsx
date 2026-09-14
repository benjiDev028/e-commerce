import AuthLayout from "../components/AuthLayout";
import VerifyEmailForm from "../components/VerifyEmailForm";

const FEATURES = [
  { icon: "📬", label: "Confirmez votre adresse e-mail" },
  { icon: "🔐", label: "Activez les protections de votre compte" },
  { icon: "🎉", label: "Débloquez l'expérience Zariha complète" },
];

export default function VerifyEmailPage() {
  return (
    <AuthLayout
      title={
        <>
          Vérifiez votre <strong>adresse e-mail.</strong>
        </>
      }
      subtitle="Une dernière étape pour sécuriser votre compte et activer toutes ses fonctionnalités."
      features={FEATURES}
      cardTitle="Vérification de l'adresse e-mail"
      cardSubtitle="Un code à 8 caractères a été envoyé à votre adresse e-mail."
    >
      <VerifyEmailForm />
    </AuthLayout>
  );
}