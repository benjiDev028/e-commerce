import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { Link, useLocation, Navigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, ShieldCheck } from "lucide-react";
import { useResetPassword } from "../hooks/useResetPassword";
import { ROUTES } from "../../../constants/routes";
import { authErrorMessage } from "../../../utils/authErrors";

const schema = z
  .object({
    code: z.string().length(8, "Le code doit contenir 8 caractères").regex(/^[A-Z0-9]+$/i, "Code invalide"),
    new_password: z.string().min(8, "Minimum 8 caractères").max(1024, "Mot de passe trop long"),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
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

export default function ResetPasswordForm() {
  const location = useLocation();
  const email = location.state?.email ?? "";
  const { mutate, isPending, error } = useResetPassword();
  const [showPassword, setShowPassword] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
  });

  // Guard : si pas d'email en state, renvoyer à l'étape 1
  if (!email) {
    return <Navigate to={ROUTES.FORGOT_PASSWORD} replace />;
  }

  const onSubmit = ({ code, new_password }) =>
    mutate({ email, code: code.trim().toUpperCase(), new_password });

  return (
    <motion.form
      onSubmit={handleSubmit(onSubmit)}
      className="auth-form"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.18, duration: 0.45 }}
    >
      {/* Email — affiché en lecture seule */}
      {email && (
        <div className="auth-field">
          <p className="auth-field__label">Code envoyé à</p>
          <p className="text-sm text-stone-500 bg-stone-100 border border-stone-200 rounded-xl px-3.5 py-2.5 truncate">
            {email}
          </p>
        </div>
      )}

      {/* Étape 1 sur 2 */}
      <div className="flex items-center gap-2 mb-1">
        <div className="flex gap-1">
          <span className="h-1 w-6 bg-stone-300 rounded-full" />
          <span className="h-1 w-6 bg-stone-900 rounded-full" />
        </div>
        <span className="text-[11px] text-stone-400">Étape 2 sur 2</span>
      </div>

      <div className="auth-field">
        <label htmlFor="code" className="auth-field__label">Code reçu par e-mail (8 caractères)</label>
        <input
          id="code"
          type="text"
          maxLength={8}
          placeholder="AB12CD34"
          autoComplete="one-time-code"
          className={`auth-field__input tracking-widest text-center uppercase${errors.code ? " auth-field__input--error" : ""}`}
          {...register("code")}
        />
        {errors.code && <p className="auth-field__error">{errors.code.message}</p>}
      </div>

      <Field
        label="Nouveau mot de passe"
        id="new_password"
        error={errors.new_password?.message}
        icon={Lock}
      >
        <input
          id="new_password"
          type={showPassword ? "text" : "password"}
          placeholder="Minimum 8 caractères"
          autoComplete="new-password"
          className={`auth-field__input auth-field__input--icon${errors.new_password ? " auth-field__input--error" : ""}`}
          {...register("new_password")}
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "Masquer" : "Afficher"}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 transition-colors"
        >
          {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
        </button>
      </Field>

      <Field
        label="Confirmer le mot de passe"
        id="confirm_password"
        error={errors.confirm_password?.message}
        icon={ShieldCheck}
      >
        <input
          id="confirm_password"
          type={showPassword ? "text" : "password"}
          placeholder="••••••••"
          autoComplete="new-password"
          className={`auth-field__input auth-field__input--icon${errors.confirm_password ? " auth-field__input--error" : ""}`}
          {...register("confirm_password")}
        />
      </Field>

      {error && (
        <p className="auth-error">
          {authErrorMessage(error, "Code invalide ou expiré.")}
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
            Modification en cours…
            <Loader2 size={16} strokeWidth={2} className="animate-spin" />
          </>
        ) : (
          <>
            Modifier mon mot de passe
            <ArrowRight size={16} strokeWidth={2} className="auth-submit__arrow" />
          </>
        )}
      </motion.button>

      <p className="auth-footer">
        Pas reçu le code ?{" "}
        <Link to={ROUTES.FORGOT_PASSWORD}>Renvoyer un code</Link>
      </p>
    </motion.form>
  );
}