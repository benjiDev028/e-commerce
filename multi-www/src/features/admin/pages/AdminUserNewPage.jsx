import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Eye, EyeOff, Info, UserCheck } from "lucide-react";
import { adminUserApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import { authErrorMessage } from "../../../utils/authErrors";
import DrcPhoneInput from "../../../components/ui/DrcPhoneInput";
import {
  DRC_PHONE_ERROR, isValidDrcMobile, liveFormat, normalizeDrcMobile, normalizeEmail, titleName, titleNameLive,
} from "../../../utils/identity";

const schema = z.object({
  first_name:   z.string().transform(titleName).pipe(z.string().max(50, "50 caractères maximum").refine((v) => !v || v.length >= 2, "Minimum 2 caractères")),
  last_name:    z.string().transform(titleName).pipe(z.string().max(50, "50 caractères maximum").refine((v) => !v || v.length >= 2, "Minimum 2 caractères")),
  email:        z.string().transform(normalizeEmail).pipe(z.string().email("Email invalide")),
  password:     z.string().min(8, "Minimum 8 caractères"),
  phone_number: z.string().optional().refine((v) => !v || isValidDrcMobile(v), DRC_PHONE_ERROR).transform(normalizeDrcMobile),
  role:         z.enum(["customer", "owner", "admin"]).default("customer"),
});

function Field({ label, error, hint, optional, children }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <label className="block text-xs font-medium text-stone-700">{label}</label>
        {optional && <span className="text-[10px] text-stone-400">— optionnel</span>}
      </div>
      {children}
      {hint && !error && <p className="text-[11px] text-stone-400">{hint}</p>}
      {error && <p className="text-[11px] text-red-500">{error}</p>}
    </div>
  );
}

const inputCls = (err) => cn(
  "w-full border text-sm px-3 py-2.5 outline-none transition-colors bg-white",
  err ? "border-red-300 focus:border-red-500" : "border-stone-200 focus:border-stone-900"
);

export default function AdminUserNewPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [showPw, setShowPw] = useState(false);

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { role: "customer", phone_number: "" },
  });

  const mutation = useMutation({
    mutationFn: (data) => adminUserApi.create({
      ...data,
      first_name:   data.first_name   || undefined,
      last_name:    data.last_name    || undefined,
      phone_number: data.phone_number ?? undefined,
      role:         data.role,
    }),
    onSuccess: () => {
      toast.success("Utilisateur créé avec succès");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      navigate(ROUTES.ADMIN_USERS);
    },
    onError: (err) => toast.error(authErrorMessage(err, "Erreur lors de la création")),
  });

  return (
    <div className="space-y-6">
      <Link to={ROUTES.ADMIN_USERS} className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors">
        <ArrowLeft size={13} strokeWidth={1.5} /> Retour aux utilisateurs
      </Link>

      <div>
        <h1 className="text-lg font-semibold text-stone-900">Nouvel utilisateur</h1>
        <p className="text-xs text-stone-400 mt-0.5">Créer un compte client — puis promouvoir si nécessaire</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Formulaire */}
        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="lg:col-span-2 bg-white border border-stone-100 p-6 space-y-5">

          <div className="grid grid-cols-2 gap-4">
            <Field label="Prénom" optional error={errors.first_name?.message}>
              <input {...liveFormat(register("first_name"), titleNameLive)} placeholder="Marie" className={inputCls(errors.first_name)} />
            </Field>
            <Field label="Nom" optional error={errors.last_name?.message}>
              <input {...liveFormat(register("last_name"), titleNameLive)} placeholder="Kabila" className={inputCls(errors.last_name)} />
            </Field>
          </div>

          <Field label="Adresse email" error={errors.email?.message}>
            <input {...liveFormat(register("email"), (v) => v.toLowerCase())} type="email" placeholder="marie@exemple.com" className={inputCls(errors.email)} />
          </Field>

          <Field label="Téléphone" optional error={errors.phone_number?.message} hint="Mobile RDC, ex. 0812345678">
            <DrcPhoneInput
              value={watch("phone_number")}
              onChange={(v) => setValue("phone_number", v, { shouldValidate: !!errors.phone_number })}
              invalid={!!errors.phone_number}
              showOperator
            />
          </Field>

          <Field label="Rôle" error={errors.role?.message}>
            <select {...register("role")} className={inputCls(errors.role)}>
              <option value="customer">Client</option>
              <option value="owner">Vendeur (Owner)</option>
              <option value="admin">Administrateur</option>
            </select>
          </Field>

          <Field label="Mot de passe" error={errors.password?.message} hint="Minimum 8 caractères">
            <div className="relative">
              <input {...register("password")} type={showPw ? "text" : "password"}
                placeholder="••••••••" className={cn(inputCls(errors.password), "pr-10")} />
              <button type="button" onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 transition-colors">
                {showPw ? <EyeOff size={14} strokeWidth={1.5} /> : <Eye size={14} strokeWidth={1.5} />}
              </button>
            </div>
          </Field>

          <div className="flex items-center gap-3 pt-2 border-t border-stone-100">
            <button type="submit" disabled={mutation.isPending}
              className="bg-stone-900 text-white text-xs px-5 py-2.5 hover:bg-stone-700 transition-colors disabled:opacity-50">
              {mutation.isPending ? "Création…" : "Créer l'utilisateur"}
            </button>
            <Link to={ROUTES.ADMIN_USERS} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</Link>
          </div>
        </form>

        {/* Notes */}
        <div className="space-y-4">
          <div className="bg-white border border-stone-100 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Info size={13} strokeWidth={1.5} className="text-stone-400" />
              <span className="text-xs font-medium text-stone-700">Informations</span>
            </div>
            <p className="text-[11px] text-stone-500 leading-relaxed">
              Choisissez le rôle approprié lors de la création. Vous pouvez également le modifier depuis la page de détail après création.
            </p>
            <div className="border-t border-stone-100 pt-3 flex items-start gap-2">
              <UserCheck size={13} strokeWidth={1.5} className="text-indigo-500 mt-0.5 shrink-0" />
              <p className="text-[11px] text-stone-500 leading-relaxed">
                <strong>Admin</strong> : accès complet au back-office. <strong>Vendeur</strong> : peut gérer une boutique. <strong>Client</strong> : rôle standard.
              </p>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-100 p-4">
            <p className="text-[11px] text-amber-800 leading-relaxed">
              L'utilisateur pourra réinitialiser son mot de passe depuis l'écran de connexion.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
