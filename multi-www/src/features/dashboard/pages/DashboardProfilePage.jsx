import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { getPasswordStrength } from "../../../utils/validators";
import { apiErrorMessage } from "../../../utils/apiErrors";
import { cn } from "../../../utils/cn";

// ─── Validation ───────────────────────────────────────────────────────────────

const schema = z
  .object({
    current_password: z.string().min(1, "Requis"),
    new_password: z
      .string()
      .min(8, "8 caractères minimum")
      .regex(/[A-Z]/, "Au moins 1 majuscule")
      .regex(/[0-9]/, "Au moins 1 chiffre"),
    confirm_password: z.string().min(1, "Requis"),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
  });

// ─── Indicateur de force ──────────────────────────────────────────────────────

const STRENGTH_CONFIG = {
  weak:   { label: "Faible",  bars: 1, color: "bg-red-400" },
  medium: { label: "Moyen",   bars: 2, color: "bg-amber-400" },
  strong: { label: "Fort",    bars: 4, color: "bg-green-500" },
};

function PasswordStrengthBar({ value }) {
  if (!value) return null;
  const level = getPasswordStrength(value);
  const cfg   = STRENGTH_CONFIG[level];

  return (
    <div className="flex items-center gap-2 mt-1.5">
      <div className="flex gap-1 flex-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              "h-1 flex-1 transition-colors",
              i < cfg.bars ? cfg.color : "bg-stone-100"
            )}
          />
        ))}
      </div>
      <span className={cn(
        "text-[10px] font-medium",
        level === "weak"   && "text-red-500",
        level === "medium" && "text-amber-500",
        level === "strong" && "text-green-600",
      )}>
        {cfg.label}
      </span>
    </div>
  );
}

// ─── Champ mot de passe avec toggle ──────────────────────────────────────────

function PasswordField({ label, id, error, register: reg, watch: watchValue }) {
  const [show, setShow] = useState(false);
  const isNew = id === "new_password";

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-stone-700">
        {label}<span className="text-red-400 ml-0.5">*</span>
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          autoComplete={id === "current_password" ? "current-password" : "new-password"}
          className={cn(
            "w-full border px-4 py-3 pr-10 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors",
            error ? "border-red-400" : "border-stone-200"
          )}
          {...reg(id)}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors"
        >
          {show
            ? <EyeOff size={14} strokeWidth={1.5} />
            : <Eye size={14} strokeWidth={1.5} />}
        </button>
      </div>
      {isNew && watchValue && <PasswordStrengthBar value={watchValue} />}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardProfilePage() {
  const user = useAuthStore((s) => s.user);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isValid },
  } = useForm({
    resolver: zodResolver(schema),
    mode: "onChange",
  });

  const newPasswordValue = watch("new_password") ?? "";

  const { mutate: changePassword, isPending: saving } = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: () => {
      toast.success("Mot de passe mis à jour");
      reset();
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors du changement de mot de passe"));
    },
  });

  const onSubmit = (data) => {
    changePassword({ current_password: data.current_password, new_password: data.new_password });
  };

  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString("fr-FR", {
        day: "numeric", month: "long", year: "numeric",
      })
    : "—";

  return (
    <div className="flex flex-col gap-8 max-w-xl">

      {/* Titre */}
      <div>
        <h1 className="text-2xl font-light text-stone-900 tracking-wide">Profil</h1>
        <p className="text-sm text-stone-400 mt-1">Informations de votre compte.</p>
      </div>

      {/* ── Informations du compte (read-only) ───────────────────────── */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Informations du compte</h2>
        </div>
        <div className="px-6 py-5 grid grid-cols-2 gap-x-8 gap-y-5">

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Prénom</span>
            <span className="text-sm text-stone-900">{user?.first_name ?? "—"}</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Nom</span>
            <span className="text-sm text-stone-900">{user?.last_name ?? "—"}</span>
          </div>

          <div className="flex flex-col gap-1 col-span-2">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Email</span>
            <span className="text-sm text-stone-900">{user?.email ?? "—"}</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Rôle</span>
            <span className="inline-flex">
              <span className="text-xs bg-stone-900 text-white px-2.5 py-0.5 font-medium tracking-wide uppercase">
                Owner
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Membre depuis</span>
            <span className="text-sm text-stone-900">{memberSince}</span>
          </div>

        </div>
      </div>

      {/* ── Changer le mot de passe ───────────────────────────────────── */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
          <ShieldCheck size={15} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Changer le mot de passe</h2>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="px-6 py-6 flex flex-col gap-5">

          <PasswordField
            label="Mot de passe actuel"
            id="current_password"
            error={errors.current_password?.message}
            register={register}
          />

          <div className="border-t border-stone-50 pt-5 flex flex-col gap-5">
            <PasswordField
              label="Nouveau mot de passe"
              id="new_password"
              error={errors.new_password?.message}
              register={register}
              watch={newPasswordValue}
            />

            <PasswordField
              label="Confirmer le nouveau mot de passe"
              id="confirm_password"
              error={errors.confirm_password?.message}
              register={register}
            />
          </div>

          <div className="flex items-center gap-3 pt-2 border-t border-stone-50">
            <button
              type="submit"
              disabled={saving || !isValid}
              className="bg-stone-900 text-white px-6 py-2.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 flex items-center gap-2"
            >
              {saving && (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              Mettre à jour
            </button>
          </div>

        </form>
      </div>

    </div>
  );
}
