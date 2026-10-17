import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { useRegister } from "../hooks/useRegister";
import { ROUTES } from "../../../constants/routes";
import PasswordStrength from "../../../components/Passwordstrength";
import GoogleSignInButton from "./GoogleSignInButton";
import PhoneInput from "../../../components/ui/PhoneInput";
import { authErrorMessage } from "../../../utils/authErrors";
import Honeypot, { useHoneypot } from "../../../components/common/Honeypot";
import {
  PHONE_ERROR, isValidPhone, liveFormat, normalizeEmail, normalizePhone, titleName, titleNameLive,
} from "../../../utils/identity";

// ─── Validation Schema ────────────────────────────────────────────────────────
const registerSchema = z
  .object({
    first_name: z.string().transform(titleName).pipe(z.string().min(2, "Prénom requis (min. 2 caractères)").max(50, "50 caractères maximum")),
    last_name: z.string().transform(titleName).pipe(z.string().min(2, "Nom requis (min. 2 caractères)").max(50, "50 caractères maximum")),
    email: z.string().transform(normalizeEmail).pipe(z.string().email("Adresse e-mail invalide")),
    password: z.string().min(8, "Minimum 8 caractères requis").max(1024, "Mot de passe trop long"),
    confirm_password: z.string(),
    number_phone: z
      .string()
      .trim()
      .min(1, "Numéro de téléphone requis")
      .refine(isValidPhone, PHONE_ERROR)
      .transform(normalizePhone),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
  });

// ─── Field wrapper ────────────────────────────────────────────────────────────
function Field({ label, id, error, icon: Icon, children }) {
  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-field__label">
        {label}
      </label>
      <div className="auth-field__wrapper">
        {Icon && <Icon size={16} strokeWidth={1.75} className="auth-field__icon" />}
        {children}
      </div>
      {error && <p className="auth-field__error">{error}</p>}
    </div>
  );
}

// ─── Main Form ────────────────────────────────────────────────────────────────
export default function RegisterForm() {
  const { mutate: registerUser, isPending, error } = useRegister();
  const trap = useHoneypot();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    control,
    formState: { errors },
  } = useForm({ resolver: zodResolver(registerSchema) });

  // Mise en forme pendant la saisie : « Jean-Paul », e-mail en minuscules
  const nameField = (name) => liveFormat(register(name), titleNameLive);
  const emailField = liveFormat(register("email"), (v) => v.toLowerCase());

  const passwordValue = watch("password", "");

  const onSubmit = (data) => {
    if (trap.isBot()) return;
    const { confirm_password, ...payload } = data;
    registerUser(payload); // redirection gérée par useRegister
  };

  return (
    <motion.form
      onSubmit={handleSubmit(onSubmit)}
      className="auth-form"
      noValidate
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.18, duration: 0.45 }}
    >
      <Honeypot trap={trap} />
      {/* Prénom + Nom */}
      <div className="auth-row">
        <Field label="Prénom" id="first_name" error={errors.first_name?.message} icon={User}>
          <input
            id="first_name"
            placeholder="Jean"
            autoComplete="given-name"
            className={`auth-field__input auth-field__input--icon${errors.first_name ? " auth-field__input--error" : ""}`}
            {...nameField("first_name")}
          />
        </Field>
        <Field label="Nom" id="last_name" error={errors.last_name?.message} icon={Users}>
          <input
            id="last_name"
            placeholder="Dupont"
            autoComplete="family-name"
            className={`auth-field__input auth-field__input--icon${errors.last_name ? " auth-field__input--error" : ""}`}
            {...nameField("last_name")}
          />
        </Field>
      </div>

      {/* Email */}
      <Field label="Adresse e-mail" id="email" error={errors.email?.message} icon={Mail}>
        <input
          id="email"
          type="email"
          placeholder="exemple@domaine.com"
          autoComplete="email"
          className={`auth-field__input auth-field__input--icon${errors.email ? " auth-field__input--error" : ""}`}
          {...emailField}
        />
      </Field>

      {/* Téléphone */}
      <Field label="Numéro de téléphone" id="number_phone" error={errors.number_phone?.message}>
        <Controller
          name="number_phone"
          control={control}
          defaultValue=""
          render={({ field }) => (
            <PhoneInput
              id="number_phone"
              variant="auth"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              invalid={!!errors.number_phone}
            />
          )}
        />
      </Field>

      {/* Mot de passe */}
      <Field label="Mot de passe" id="password" error={errors.password?.message} icon={Lock}>
        <input
          id="password"
          type={showPassword ? "text" : "password"}
          placeholder="Minimum 8 caractères"
          autoComplete="new-password"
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
        {passwordValue && <PasswordStrength value={passwordValue} />}
      </Field>

      {/* Confirmer le mot de passe */}
      <Field
        label="Confirmer le mot de passe"
        id="confirm_password"
        error={errors.confirm_password?.message}
        icon={ShieldCheck}
      >
        <input
          id="confirm_password"
          type={showConfirm ? "text" : "password"}
          placeholder="••••••••"
          autoComplete="new-password"
          className={`auth-field__input auth-field__input--icon${errors.confirm_password ? " auth-field__input--error" : ""}`}
          {...register("confirm_password")}
        />
        <button
          type="button"
          onClick={() => setShowConfirm((v) => !v)}
          aria-label={showConfirm ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 transition-colors"
        >
          {showConfirm ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
        </button>
      </Field>

      {/* Erreur API */}
      {error && (
        <p className="auth-error">
          {authErrorMessage(error)}
          {error.response?.status === 409 && (
            <>
              {" "}
              <Link to={ROUTES.LOGIN} className="underline">Se connecter</Link> ou{" "}
              <Link to={ROUTES.FORGOT_PASSWORD} className="underline">mot de passe oublié ?</Link>
            </>
          )}
        </p>
      )}

      {/* Bouton */}
      <motion.button
        type="submit"
        disabled={isPending}
        className="auth-submit"
        whileTap={{ scale: 0.98 }}
        whileHover={isPending ? undefined : { y: -1 }}
      >
        {isPending ? (
          <>
            Création en cours…
            <Loader2 size={16} strokeWidth={2} className="animate-spin" />
          </>
        ) : (
          <>
            Créer mon compte
            <ArrowRight size={16} strokeWidth={2} className="auth-submit__arrow" />
          </>
        )}
      </motion.button>

      <GoogleSignInButton text="signup_with" />

      {/* Lien connexion */}
      <p className="auth-footer">
        Vous avez déjà un compte ?{" "}
        <Link to={ROUTES.LOGIN}>Se connecter</Link>
      </p>
    </motion.form>
  );
}