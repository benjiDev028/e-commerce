import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useRegister } from "../hooks/useRegister";
import { ROUTES } from "../../../constants/routes";
import PasswordStrength from "../../../components/Passwordstrength";

// ─── Validation Schema ────────────────────────────────────────────────────────


const registerSchema = z
  .object({
    first_name: z.string().min(2, "Prénom requis (min. 2 caractères)"),
    last_name: z.string().min(2, "Nom requis (min. 2 caractères)"),
    email: z.string().email("Adresse e-mail invalide"),
    password: z.string().min(8, "Minimum 8 caractères requis"),
    confirm_password: z.string(),
    number_phone: z.string().min(10, "Numéro de téléphone requis"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
  });

// ─── Field wrapper ────────────────────────────────────────────────────────────
function Field({ label, id, error, children }) {
  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-field__label">
        {label}
      </label>
      {children}
      {error && <p className="auth-field__error">{error}</p>}
    </div>
  );
}


// ─── Main Form ────────────────────────────────────────────────────────────────
export default function RegisterForm() {
  const navigate = useNavigate();
  const { mutate: registerUser, isPending, error } = useRegister();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm]   = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(registerSchema) });

  const passwordValue = watch("password", "");

  const onSubmit = (data) => {
    const { confirm_password, ...payload } = data;
    registerUser(payload, {
      onSuccess: (response) => {
        // Stocker l'utilisateur en session/store avant redirect
        // ex: setUser(response.user)  ou  queryClient.setQueryData(...)
        navigate(ROUTES.HOME, {
          state: {
            user: {
              first_name: payload.first_name,
              last_name: payload.last_name,
              email: payload.email,
            },
          },
        });
      },
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="auth-form" noValidate>

      {/* Prénom + Nom */}
      <div className="auth-row">
        <Field label="Prénom" id="first_name" error={errors.first_name?.message}>
          <input
            id="first_name"
            placeholder="Jean"
            autoComplete="given-name"
            className={`auth-field__input${errors.first_name ? " auth-field__input--error" : ""}`}
            {...register("first_name")}
          />
        </Field>
        <Field label="Nom" id="last_name" error={errors.last_name?.message}>
          <input
            id="last_name"
            placeholder="Dupont"
            autoComplete="family-name"
            className={`auth-field__input${errors.last_name ? " auth-field__input--error" : ""}`}
            {...register("last_name")}
          />
        </Field>
      </div>

      {/* Email */}
      <Field label="Adresse e-mail" id="email" error={errors.email?.message}>
        <input
          id="email"
          type="email"
          placeholder="exemple@domaine.com"
          autoComplete="email"
          className={`auth-field__input${errors.email ? " auth-field__input--error" : ""}`}
          {...register("email")}
        />
      </Field>

      {/* number phone  */}
      <Field label="Numéro de téléphone" id="number_phone" error={errors.number_phone?.message}>
        <input
          id="number_phone"
          type="tel"
          placeholder="+5142342121"
          autoComplete="tel"
          inputMode="tel"
          className={`auth-field__input${errors.number_phone ? " auth-field__input--error" : ""}`}
          {...register("number_phone")}
        />
      </Field>

      {/* Mot de passe */}
      <Field label="Mot de passe" id="password" error={errors.password?.message}>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Minimum 8 caractères"
            autoComplete="new-password"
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
        {passwordValue && <PasswordStrength value={passwordValue} />}
      </Field>

      {/* Confirmer */}
      <Field
        label="Confirmer le mot de passe"
        id="confirm_password"
        error={errors.confirm_password?.message}
      >
        <div className="relative">
          <input
            id="confirm_password"
            type={showConfirm ? "text" : "password"}
            placeholder="••••••••"
            autoComplete="new-password"
            className={`auth-field__input${errors.confirm_password ? " auth-field__input--error" : ""}`}
            {...register("confirm_password")}
          />
          <button
            type="button"
            onClick={() => setShowConfirm((v) => !v)}
            aria-label={showConfirm ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors"
          >
            {showConfirm ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
          </button>
        </div>
      </Field>

      {/* Erreur API */}
      {error && (
        <p className="auth-error">
          {Array.isArray(error.response?.data?.detail)
            ? error.response.data.detail.map((e) => e.msg).join(", ")
            : error.response?.data?.detail || "Une erreur est survenue. Réessayez."}
      
        </p>
      )}

      {/* Bouton */}
      <button type="submit" disabled={isPending} className="auth-submit">
        {isPending ? "Création en cours…" : "Créer mon compte"}
      </button>

      {/* Lien connexion */}
      <p className="auth-footer">
        Vous avez déjà un compte ?{" "}
        <Link to={ROUTES.LOGIN}>Se connecter</Link>
      </p>
    </form>
  );
}