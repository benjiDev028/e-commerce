import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { Input } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";
import { useRegister } from "../hooks/useRegister";
import { ROUTES } from "../../../constants/routes";

const registerSchema = z
  .object({
    first_name: z.string().min(2, "Prénom requis"),
    last_name: z.string().min(2, "Nom requis"),
    email: z.string().email("Email invalide"),
    password: z.string().min(6, "Minimum 6 caractères"),
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
  });

export default function RegisterForm() {
  const { mutate: register: registerUser, isPending, error } = useRegister();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(registerSchema) });

  const onSubmit = (data) => {
    const { confirm_password, ...payload } = data;
    registerUser(payload);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="first_name"
          label="Prénom"
          placeholder="Jean"
          error={errors.first_name?.message}
          {...register("first_name")}
        />
        <Input
          id="last_name"
          label="Nom"
          placeholder="Dupont"
          error={errors.last_name?.message}
          {...register("last_name")}
        />
      </div>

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
      <Input
        id="confirm_password"
        label="Confirmer le mot de passe"
        type="password"
        placeholder="••••••••"
        error={errors.confirm_password?.message}
        {...register("confirm_password")}
      />

      {error && (
        <p className="text-sm text-red-500">
          {error.response?.data?.detail || "Une erreur est survenue."}
        </p>
      )}

      <Button type="submit" disabled={isPending} className="w-full mt-2">
        {isPending ? "Création du compte..." : "Créer mon compte"}
      </Button>

      <p className="text-sm text-center text-gray-500">
        Déjà un compte ?{" "}
        <Link to={ROUTES.LOGIN} className="text-primary-600 hover:underline">
          Se connecter
        </Link>
      </p>
    </form>
  );
}
