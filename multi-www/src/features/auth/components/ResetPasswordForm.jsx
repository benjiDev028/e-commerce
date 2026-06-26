import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useResetPassword } from "../hooks/useResetPassword";
import { ROUTES } from "../../../constants/routes";

const schema = z
  .object({
    email: z.string().email("Adresse email invalide"),
    code: z.string().length(6, "Le code doit contenir 6 chiffres"),
    new_password: z.string().min(8, "Minimum 8 caractères"),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
  });

export default function ResetPasswordForm() {
  const { mutate, isPending, error } = useResetPassword();
  const [showPassword, setShowPassword] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
  });

  const onSubmit = ({ email, code, new_password }) =>
    mutate({ email, code, new_password });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="auth-form">

      <div className="auth-field">
        <label htmlFor="email" className="auth-field__label">Adresse e-mail</label>
        <input
          id="email"
          type="email"
          placeholder="exemple@domaine.com"
          autoComplete="email"
          className={`auth-field__input${errors.email ? " auth-field__input--error" : ""}`}
          {...register("email")}
        />
        {errors.email && <p className="auth-field__error">{errors.email.message}</p>}
      </div>

      <div className="auth-field">
        <label htmlFor="code" className="auth-field__label">Code reçu (6 chiffres)</label>
        <input
          id="code"
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          autoComplete="one-time-code"
          className={`auth-field__input tracking-widest text-center${errors.code ? " auth-field__input--error" : ""}`}
          {...register("code")}
        />
        {errors.code && <p className="auth-field__error">{errors.code.message}</p>}
      </div>

      <div className="auth-field">
        <label htmlFor="new_password" className="auth-field__label">Nouveau mot de passe</label>
        <div className="relative">
          <input
            id="new_password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            autoComplete="new-password"
            className={`auth-field__input${errors.new_password ? " auth-field__input--error" : ""}`}
            {...register("new_password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Masquer" : "Afficher"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors"
          >
            {showPassword ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
          </button>
        </div>
        {errors.new_password && <p className="auth-field__error">{errors.new_password.message}</p>}
      </div>

      <div className="auth-field">
        <label htmlFor="confirm_password" className="auth-field__label">Confirmer le mot de passe</label>
        <input
          id="confirm_password"
          type={showPassword ? "text" : "password"}
          placeholder="••••••••"
          autoComplete="new-password"
          className={`auth-field__input${errors.confirm_password ? " auth-field__input--error" : ""}`}
          {...register("confirm_password")}
        />
        {errors.confirm_password && (
          <p className="auth-field__error">{errors.confirm_password.message}</p>
        )}
      </div>

      {error && (
        <p className="auth-error">
          {error.response?.data?.detail || "Code invalide ou expiré."}
        </p>
      )}

      <button type="submit" disabled={isPending} className="auth-submit">
        {isPending ? "Modification en cours…" : "Modifier mon mot de passe"}
      </button>

      <p className="auth-footer">
        Pas encore de code ?{" "}
        <Link to={ROUTES.FORGOT_PASSWORD}>Renvoyer un code</Link>
      </p>
    </form>
  );
}
