import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { useLogin } from "../hooks/useLogin";
import { ROUTES } from "../../../constants/routes";
import GoogleSignInButton from "./GoogleSignInButton";

const loginSchema = z.object({
  username: z.string().email("Email invalide"),
  password: z.string().min(6, "Minimum 6 caractères"),
});

function Field({ label, id, error, icon: Icon, children }) {
  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-field__label">{label}</label>
      <div className="auth-field__wrapper">
        {Icon && <Icon size={16} strokeWidth={1.75} className="auth-field__icon" />}
        {children}
      </div>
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
    <motion.form
      onSubmit={handleSubmit(onSubmit)}
      className="auth-form"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.18, duration: 0.45 }}
    >
      <Field label="Adresse e-mail" id="email" error={errors.username?.message} icon={Mail}>
        <input
          id="email"
          type="email"
          placeholder="exemple@domaine.com"
          autoComplete="email"
          className={`auth-field__input auth-field__input--icon${errors.username ? " auth-field__input--error" : ""}`}
          {...register("username")}
        />
      </Field>

      <Field label="Mot de passe" id="password" error={errors.password?.message} icon={Lock}>
        <input
          id="password"
          type={showPassword ? "text" : "password"}
          placeholder="••••••••"
          autoComplete="current-password"
          className={`auth-field__input auth-field__input--icon${errors.password ? " auth-field__input--error" : ""}`}
          {...register("password")}
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 transition-colors"
        >
          {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
        </button>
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

      <motion.button
        type="submit"
        disabled={isPending}
        className="auth-submit"
        whileTap={{ scale: 0.98 }}
        whileHover={isPending ? undefined : { y: -1 }}
      >
        {isPending ? (
          <>
            Connexion en cours…
            <Loader2 size={16} strokeWidth={2} className="animate-spin" />
          </>
        ) : (
          <>
            Se connecter
            <ArrowRight size={16} strokeWidth={2} className="auth-submit__arrow" />
          </>
        )}
      </motion.button>

      <GoogleSignInButton text="signin_with" />

      <p className="auth-footer">
        Pas encore de compte ?{" "}
        <Link to={ROUTES.REGISTER}>Créer un compte</Link>
      </p>
    </motion.form>
  );
}