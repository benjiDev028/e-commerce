import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSendVerification } from "../hooks/useSendVerification";
import { useVerifyEmail } from "../hooks/useVerifyEmail";
import { ROUTES } from "../../../constants/routes";

const codeSchema = z.object({
  code: z
    .string()
    .length(8, "Le code doit contenir 8 caractères")
    .regex(/^[A-Z0-9]+$/i, "Code invalide"),
});

const RESEND_DELAY = 60;

export default function VerifyEmailForm() {
  const location = useLocation();
  const navigate = useNavigate();
  const email = location.state?.email ?? "";

  const sendMutation = useSendVerification();
  const verifyMutation = useVerifyEmail();

  const [resendSeconds, setResendSeconds] = useState(0);
  const timerRef = useRef(null);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(codeSchema),
  });

  // Envoi automatique du code à l'arrivée sur la page (si email présent)
  useEffect(() => {
    if (email) sendMutation.mutate({ email });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Timer resend
  useEffect(() => {
    if (!sendMutation.isSuccess) return;
    setResendSeconds(RESEND_DELAY);
    timerRef.current = setInterval(() => {
      setResendSeconds((s) => {
        if (s <= 1) { clearInterval(timerRef.current); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [sendMutation.isSuccess, sendMutation.submittedAt]);

  const onSubmit = ({ code }) => {
    verifyMutation.mutate(
      { email, code },
      {
        onSuccess: () =>
          navigate(ROUTES.LOGIN, {
            state: { verified: true },
            replace: true,
          }),
      }
    );
  };

  if (!email) {
    return (
      <div className="auth-form">
        <p className="text-sm text-stone-500 text-center">
          Accès invalide.{" "}
          <Link to={ROUTES.LOGIN} className="underline hover:text-stone-900">
            Retour à la connexion
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="auth-form">

      {/* Email en lecture seule */}
      <div className="auth-field">
        <p className="auth-field__label">Code envoyé à</p>
        <p className="text-sm text-stone-600 bg-stone-50 border border-stone-200 px-3 py-2.5 truncate">
          {email}
        </p>
      </div>

      {/* Code */}
      <div className="auth-field">
        <label htmlFor="code" className="auth-field__label">
          Code de vérification (8 caractères)
        </label>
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

      {verifyMutation.error && (
        <p className="auth-error">
          {verifyMutation.error.response?.data?.detail || "Code invalide ou expiré."}
        </p>
      )}

      <button
        type="submit"
        disabled={verifyMutation.isPending}
        className="auth-submit"
      >
        {verifyMutation.isPending ? "Vérification…" : "Vérifier mon adresse e-mail"}
      </button>

      <p className="auth-footer text-center">
        {resendSeconds > 0 ? (
          <span className="text-stone-400">Renvoyer dans {resendSeconds}s</span>
        ) : (
          <button
            type="button"
            className="underline text-stone-500 hover:text-stone-900 transition-colors"
            onClick={() => sendMutation.mutate({ email })}
            disabled={sendMutation.isPending}
          >
            Renvoyer le code
          </button>
        )}
      </p>

      <p className="auth-footer">
        <Link to={ROUTES.LOGIN}>Retour à la connexion</Link>
      </p>
    </form>
  );
}
