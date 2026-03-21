import { Card, CardHeader, CardBody } from "../../../components/ui/Card";
import LoginForm from "../components/LoginForm";

export default function LoginPage() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <h1 className="text-2xl font-bold text-gray-900">Connexion</h1>
        <p className="text-sm text-gray-500 mt-1">
          Accédez à votre espace vendeur
        </p>
      </CardHeader>
      <CardBody>
        <LoginForm />
      </CardBody>
    </Card>
  );
}
