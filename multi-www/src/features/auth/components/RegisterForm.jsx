import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { useRegister } from "../hooks/useRegister";
import { ROUTES } from "../../../constants/routes";

const registerSchema = z
  .object({
    first_name: z.string().min(2, "Prénom requis"),
    last_name: z.string().min(2, "Nom requis"),
    email: z.string().email("Email invalide"),
    password: z.string().min(8, "Minimum 8 caractères"),
    confirm_password: z.string(),
    number_phone: z.string().min(10, "Numéro de téléphone requis"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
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

export default function RegisterForm() {
  const { mutate: registerUser, isPending, error } = useRegister();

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
    <form onSubmit={handleSubmit(onSubmit)} className="auth-form">

      {/* Prénom + Nom */}
      <div className="auth-row">
        <Field label="Prénom" id="first_name" error={errors.first_name?.message}>
          <input
            id="first_name"
            placeholder="Jean"
            className={`auth-field__input${errors.first_name ? " auth-field__input--error" : ""}`}
            {...register("first_name")}
          />
        </Field>
        <Field label="Nom" id="last_name" error={errors.last_name?.message}>
          <input
            id="last_name"
            placeholder="Dupont"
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
          className={`auth-field__input${errors.number_phone ? " auth-field__input--error" : ""}`}
          {...register("number_phone")}
        />
      </Field>

      {/* Mot de passe */}
      <Field label="Mot de passe" id="password" error={errors.password?.message}>
        <input
          id="password"
          type="password"
          placeholder="Minimum 8 caractères"
          className={`auth-field__input${errors.password ? " auth-field__input--error" : ""}`}
          {...register("password")}
        />
      </Field>

    

      {/* Confirmer */}
      <Field label="Confirmer le mot de passe" id="confirm_password" error={errors.confirm_password?.message}>
        <input
          id="confirm_password"
          type="password"
          placeholder=""
          className={`auth-field__input${errors.confirm_password ? " auth-field__input--error" : ""}`}
          {...register("confirm_password")}
        />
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
