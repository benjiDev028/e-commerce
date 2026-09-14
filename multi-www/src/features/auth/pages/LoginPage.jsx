import AuthLayout from "../components/AuthLayout";
import LoginForm from "../components/LoginForm";

const FEATURES = [
  { icon: "🛍️", label: "Retrouvez toutes vos boutiques préférées" },
  { icon: "📦", label: "Suivez vos commandes en temps réel" },
  { icon: "🛡️", label: "Paiements sécurisés et protégés" },
];

export default function LoginPage() {
  return (
    <AuthLayout
      title={
        <>
          Vos boutiques, <strong>un seul compte.</strong>
        </>
      }
      subtitle="Connectez-vous pour accéder à vos commandes, vos favoris et des milliers de boutiques indépendantes."
      features={FEATURES}
      cardTitle="Connexion"
      cardSubtitle="Accédez à votre compte et à toutes vos boutiques."
      legal={
        <>
          Vos informations sont protégées conformément à notre{" "}
          <a href="/politique-confidentialite">Politique de confidentialité</a>.
        </>
      }
    >
      <LoginForm />
    </AuthLayout>
  );
}