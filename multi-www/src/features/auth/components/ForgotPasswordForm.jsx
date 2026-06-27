import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { useForgotPassword } from "../hooks/useForgotPassword";
import { ROUTES } from "../../../constants/routes";

const schema = z.object({
  email: z.string().email("Adresse email invalide"),
});

const RESEND_DELAY = 60;

export default function ForgotPasswordForm() {
  const navigate = useNavigate();
  const { mutate, isPending, isSuccess, error, reset: resetMutation } = useForgotPassword();
  const [sentEmail, setSentEmail] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const timerRef = useRef(null);

  const { register, handleSubmit, getValues, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
  });

  // Démarre le timer quand le code est envoyé
  useEffect(() => {
    if (!isSuccess) return;
    setResendSeconds(RESEND_DELAY);
    timerRef.current = setInterval(() => {
      setResendSeconds((s) => {
        if (s <= 1) { clearInterval(timerRef.current); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [isSuccess]);

  const onSubmit = (d) => {
    setSentEmail(d.email);
    mutate(d);
  };

  if (isSuccess) {
    return (
      <div className="auth-form">
        <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-center">
          <p className="text-sm text-green-800 font-medium">Code envoyé !</p>
          <p className="text-sm text-green-700 mt-1">
            Si ce compte existe, vous recevrez un code par email (et SMS si un numéro est associé).
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate(ROUTES.RESET_PASSWORD, { state: { email: sentEmail } })}
          className="auth-submit block text-center mt-4 w-full"
        >
          Entrer mon code →
        </button>

        <p className="auth-footer text-center mt-3">
          {resendSeconds > 0 ? (
            <span className="text-stone-400">
              Renvoyer un code dans {resendSeconds}s
            </span>
          ) : (
            <button
              type="button"
              className="underline text-stone-500 hover:text-stone-900 transition-colors"
              onClick={() => {
                clearInterval(timerRef.current);
                setResendSeconds(0);
                setSentEmail("");
                resetMutation();
              }}
            >
              Renvoyer un code
            </button>
          )}
        </p>

        <p className="auth-footer">
          <Link to={ROUTES.LOGIN}>Retour à la connexion</Link>
        </p>
      </div>
    );
  }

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
