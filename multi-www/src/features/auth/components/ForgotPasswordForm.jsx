import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { useForgotPassword } from "../hooks/useForgotPassword";
import { ROUTES } from "../../../constants/routes";

const schema = z.object({
  email: z.string().email("Adresse email invalide"),
});

export default function ForgotPasswordForm() {
  const { mutate, isPending, isSuccess, error } = useForgotPassword();

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
  });

  if (isSuccess) {
    return (
      <div className="auth-form">
        <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-center">
          <p className="text-sm text-green-800 font-medium">Code envoyé !</p>
          <p className="text-sm text-green-700 mt-1">
            Si ce compte existe, vous recevrez un code par email et SMS.
          </p>
        </div>
        <Link
          to={ROUTES.RESET_PASSWORD}
          className="auth-submit block text-center mt-4"
        >
          Entrer mon code
        </Link>
        <p className="auth-footer">
          <Link to={ROUTES.LOGIN}>Retour à la connexion</Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit((d) => mutate(d))} className="auth-form">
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

      {error && (
        <p className="auth-error">
          {error.response?.data?.detail || "Une erreur est survenue."}
        </p>
      )}

      <button type="submit" disabled={isPending} className="auth-submit">
        {isPending ? "Envoi en cours…" : "Envoyer le code"}
      </button>

      <p className="auth-footer">
        <Link to={ROUTES.LOGIN}>Retour à la connexion</Link>
      </p>
    </form>
  );
}
