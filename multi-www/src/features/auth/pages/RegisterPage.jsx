import { Card, CardHeader, CardBody } from "../../../components/ui/Card";
import RegisterForm from "../components/RegisterForm";

export default function RegisterPage() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <h1 className="text-2xl font-bold text-gray-900">Créer un compte</h1>
        <p className="text-sm text-gray-500 mt-1">
          Rejoignez MultiShop et ouvrez votre boutique
        </p>
      </CardHeader>
      <CardBody>
        <RegisterForm />
      </CardBody>
    </Card>
  );
}
