import AuthLayout from "../components/AuthLayout";
import RegisterForm from "../components/RegisterForm";

const FEATURES = [
  { icon: "🛍️", label: "Découvrez nos boutiques indépendantes" },
  { icon: "📦", label: "Suivez vos commandes en temps réel" },
  { icon: "💳", label: "Paiements sécurisés et protégés" },
];

export default function RegisterPage() {
  return (
    <AuthLayout
      title={
        <>
          Vos boutiques préférées, <strong>en un seul endroit.</strong>
        </>
      }
      subtitle="Créez votre compte client et découvrez nos boutiques indépendantes, gérez vos commandes et profitez d'une expérience shopping simplifiée."
      features={FEATURES}
      cardTitle="Créer un compte"
      cardSubtitle="Rejoignez Zariha et découvrez nos boutiques."
      legal={
        <>
          En créant un compte, vous acceptez nos{" "}
          <a href="/conditions-utilisation">Conditions d'utilisation</a> et notre{" "}
          <a href="/politique-confidentialite">Politique de confidentialité</a>.
        </>
      }
    >
      <RegisterForm />
    </AuthLayout>
  );
}