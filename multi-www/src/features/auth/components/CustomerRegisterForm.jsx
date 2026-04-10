import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { useCustomerRegister } from "../hooks/useCustomerRegister";
import { ROUTES } from "../../../constants/routes";
import PasswordStrength from "../../../components/Passwordstrength";

// ─── Validation Schema ────────────────────────────────────────────────────────
const customerRegisterSchema = z
  .object({
    first_name: z.string().min(2, "Prénom requis (min. 2 caractères)"),
    last_name: z.string().min(2, "Nom requis (min. 2 caractères)"),
    email: z.string().email("Adresse e-mail invalide"),
    password: z.string().min(8, "Minimum 8 caractères requis"),
    confirm_password: z.string(),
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
export default function CustomerRegisterForm() {
  const { mutate: registerCustomer, isPending, error } = useCustomerRegister();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(customerRegisterSchema) });

  const passwordValue = watch("password", "");

  const onSubmit = (data) => {
    const { confirm_password, ...payload } = data;
    registerCustomer(payload);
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
          placeholder="vous@exemple.com"
          autoComplete="email"
          className={`auth-field__input${errors.email ? " auth-field__input--error" : ""}`}
          {...register("email")}
        />
      </Field>

      {/* Mot de passe */}
      <Field label="Mot de passe" id="password" error={errors.password?.message}>
        <input
          id="password"
          type="password"
          placeholder="Minimum 8 caractères"
          autoComplete="new-password"
          className={`auth-field__input${errors.password ? " auth-field__input--error" : ""}`}
          {...register("password")}
        />
        {passwordValue && <PasswordStrength value={passwordValue} />}
      </Field>

      {/* Confirmer */}
      <Field
        label="Confirmer le mot de passe"
        id="confirm_password"
        error={errors.confirm_password?.message}
      >
        <input
          id="confirm_password"
          type="password"
          placeholder="••••••••"
          autoComplete="new-password"
          className={`auth-field__input${errors.confirm_password ? " auth-field__input--error" : ""}`}
          {...register("confirm_password")}
        />
      </Field>

      {/* Erreur API */}
      {error && (
        <p className="auth-error">
          {error.response?.data?.detail || "Une erreur est survenue. Réessayez."}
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