import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useLogin } from "../hooks/useLogin";
import { ROUTES } from "../../../constants/routes";

const loginSchema = z.object({
  username: z.string().email("Email invalide"),
  password: z.string().min(6, "Minimum 6 caractères"),
});

function Field({ label, id, error, children }) {
  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-field__label">{label}</label>
      {children}
      {error && <p className="auth-field__error">{error}</p>}
    </div>
  );
}

export default function LoginForm() {
  const { mutate: login, isPending, error } = useLogin();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(loginSchema) });

  const onSubmit = (data) => login(data);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="auth-form">

      <Field label="Adresse e-mail" id="email" error={errors.username?.message}>
        <input
          id="email"
          type="email"
          placeholder="exemple@domaine.com"
          autoComplete="email"
          className={`auth-field__input${errors.username ? " auth-field__input--error" : ""}`}
          {...register("username")}
        />
      </Field>

      <Field label="Mot de passe" id="password" error={errors.password?.message}>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            autoComplete="current-password"
            className={`auth-field__input${errors.password ? " auth-field__input--error" : ""}`}
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors"
          >
            {showPassword ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
          </button>
        </div>
      </Field>

      <div className="flex justify-end -mt-1">
        <Link
          to={ROUTES.FORGOT_PASSWORD}
          className="text-xs text-stone-500 hover:text-stone-900 transition-colors"
        >
          Mot de passe oublié ?
        </Link>
      </div>

      {error && (
        <p className="auth-error">
          {Array.isArray(error.response?.data?.detail)
            ? error.response.data.detail.map((e) => e.msg).join(", ")
            : error.response?.data?.detail || "Email ou mot de passe incorrect."}
        </p>
      )}

      <button type="submit" disabled={isPending} className="auth-submit">
        {isPending ? "Connexion en cours…" : "Se connecter"}
      </button>

      <p className="auth-footer">
        Pas encore de compte ?{" "}
        <Link to={ROUTES.REGISTER}>Créer un compte</Link>
      </p>

    </form>
  );
}
