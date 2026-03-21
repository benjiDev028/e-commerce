import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { Input } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";
import { useLogin } from "../hooks/useLogin";
import { ROUTES } from "../../../constants/routes";

const loginSchema = z.object({
  email: z.string().email("Email invalide"),
  password: z.string().min(6, "Minimum 6 caractères"),
});

export default function LoginForm() {
  const { mutate: login, isPending, error } = useLogin();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(loginSchema) });

  const onSubmit = (data) => login(data);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <Input
        id="email"
        label="Email"
        type="email"
        placeholder="vous@exemple.com"
        error={errors.email?.message}
        {...register("email")}
      />
      <Input
        id="password"
        label="Mot de passe"
        type="password"
        placeholder="••••••••"
        error={errors.password?.message}
        {...register("password")}
      />

      {error && (
        <p className="text-sm text-red-500">
          {error.response?.data?.detail || "Identifiants incorrects."}
        </p>
      )}

      <Button type="submit" disabled={isPending} className="w-full mt-2">
        {isPending ? "Connexion..." : "Se connecter"}
      </Button>

      <p className="text-sm text-center text-gray-500">
        Pas encore de compte ?{" "}
        <Link to={ROUTES.REGISTER} className="text-primary-600 hover:underline">
          S'inscrire
        </Link>
      </p>
    </form>
  );
}
