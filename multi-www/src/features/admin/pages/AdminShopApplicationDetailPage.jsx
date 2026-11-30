import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle, XCircle, User, Building2, Globe, Phone, ShieldCheck, FileText } from "lucide-react";
import { adminApplicationApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import { apiErrorMessage } from "../../../utils/apiErrors";

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

const STATUS_LABEL = {
  pending:  "En attente",
  approved: "Approuvée",
  rejected: "Refusée",
};

const STATUS_STYLE = {
  pending:  "bg-amber-50 text-amber-700 border-amber-200",
  approved: "bg-green-50 text-green-700 border-green-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

const BUSINESS_TYPE_LABEL = {
  individual: "Particulier",
  company: "Entreprise",
};

const ID_DOCUMENT_LABEL = {
  voter_card: "Carte d'électeur",
  national_id: "Carte d'identité",
  passport: "Passeport",
  driver_license: "Permis de conduire",
};

const SIDE_LABEL = { front: "Recto", back: "Verso" };

// Charge une face de la pièce (endpoint admin authentifié) en URL locale.
function DocumentPreview({ appId, side }) {
  const { data: blob, isLoading, isError } = useQuery({
    queryKey: ["admin-application-document", appId, side],
    queryFn: () => adminApplicationApi.getDocument(appId, side),
    staleTime: Infinity,
    retry: false,
  });
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!blob) return undefined;
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] uppercase tracking-wide text-stone-400">{SIDE_LABEL[side]}</span>
      {isLoading ? (
        <div className="h-40 bg-stone-50 animate-pulse" />
      ) : isError || !url ? (
        <p className="text-xs text-red-600 h-40 flex items-center justify-center bg-red-50">Document indisponible</p>
      ) : blob.type === "application/pdf" ? (
        <a href={url} target="_blank" rel="noopener noreferrer"
          className="h-40 flex flex-col items-center justify-center gap-2 border border-stone-100 text-xs text-stone-600 hover:bg-stone-50">
          <FileText size={22} strokeWidth={1.5} className="text-stone-400" />
          Ouvrir le PDF
        </a>
      ) : (
        <a href={url} target="_blank" rel="noopener noreferrer">
          <img src={url} alt={`Pièce d'identité — ${SIDE_LABEL[side]}`}
            className="h-40 w-full object-contain bg-stone-50 border border-stone-100" />
        </a>
      )}
    </div>
  );
}

function InfoRow({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-4 py-3 border-b border-stone-50 last:border-0">
      <span className="text-xs text-stone-400 w-36 shrink-0 pt-0.5">{label}</span>
      <span className="text-sm text-stone-800 flex-1">{value}</span>
    </div>
  );
}

// ─── Modal refus ──────────────────────────────────────────────────────────────

function RejectModal({ onConfirm, onClose, isPending }) {
  const [notes, setNotes] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white w-full max-w-md mx-4 p-6">
        <h3 className="text-base font-medium text-stone-900 mb-1">Refuser la demande</h3>
        <p className="text-xs text-stone-400 mb-4">
          Les notes seront envoyées par email au candidat.
        </p>
        <label className="text-xs font-medium text-stone-700 block mb-1.5">
          Motif de refus <span className="text-red-500">*</span>
        </label>
        <textarea
          rows={4}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Expliquez pourquoi cette demande est refusée…"
          className="w-full border border-stone-200 px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 resize-none"
          autoFocus
        />
        <div className="flex items-center gap-3 mt-4">
          <button
            onClick={() => onConfirm(notes)}
            disabled={!notes.trim() || isPending}
            className="bg-red-600 text-white px-5 py-2.5 text-xs font-medium tracking-wide hover:bg-red-700 transition-colors disabled:opacity-40 flex items-center gap-2"
          >
            {isPending && (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            Confirmer le refus
          </button>
          <button
            onClick={onClose}
            disabled={isPending}
            className="px-5 py-2.5 text-xs text-stone-500 hover:text-stone-900 transition-colors"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminShopApplicationDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [identityChecked, setIdentityChecked] = useState(false);

  const { data: app, isLoading } = useQuery({
    queryKey: ["admin-application", id],
    queryFn: () => adminApplicationApi.getById(Number(id)),
  });

  const { mutate: review, isPending: reviewing } = useMutation({
    mutationFn: ({ status, admin_notes, identity_verified = false }) =>
      adminApplicationApi.review(Number(id), { status, admin_notes, identity_verified }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-application", id], updated);
      queryClient.invalidateQueries({ queryKey: ["admin-applications"] });
      queryClient.invalidateQueries({ queryKey: ["admin-application-stats"] });
      toast.success(
        updated.status === "approved"
          ? "Demande approuvée — boutique créée"
          : "Demande refusée"
      );
      setShowRejectModal(false);
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Une erreur est survenue"));
    },
  });

  const handleApprove = () => {
    if (!window.confirm("Approuver cette demande, créer la boutique et donner le rôle vendeur ?")) return;
    review({ status: "approved", admin_notes: null, identity_verified: true });
  };

  const handleReject = (notes) => {
    review({ status: "rejected", admin_notes: notes });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!app) {
    return (
      <div className="text-center py-16">
        <p className="text-sm text-stone-400">Demande introuvable</p>
        <Link to={ROUTES.ADMIN_APPLICATIONS} className="text-xs text-stone-500 underline mt-2 block">
          Retour aux demandes
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {showRejectModal && (
        <RejectModal
          onConfirm={handleReject}
          onClose={() => setShowRejectModal(false)}
          isPending={reviewing}
        />
      )}

      {/* Header */}
      <div>
        <Link
          to={ROUTES.ADMIN_APPLICATIONS}
          className="flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-700 transition-colors mb-4"
        >
          <ArrowLeft size={12} strokeWidth={1.5} />
          Retour aux demandes
        </Link>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-light text-stone-900">{app.shop_name}</h1>
            <p className="text-xs text-stone-400 mt-0.5">Demande #{app.id} · {fmtDate(app.created_at)}</p>
          </div>
          <span className={cn(
            "text-xs px-3 py-1.5 font-medium border shrink-0",
            STATUS_STYLE[app.status]
          )}>
            {STATUS_LABEL[app.status] ?? app.status}
          </span>
        </div>
      </div>

      {/* Infos candidat */}
      <div className="bg-white border border-stone-100">
        <div className="flex items-center gap-2 px-6 py-4 border-b border-stone-100">
          <User size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Candidat</h2>
        </div>
        <div className="px-6 py-2">
          <InfoRow label="User ID" value={String(app.user_id)} />
          <InfoRow
            label="Profil admin"
            value={
              <Link to={ROUTES.ADMIN_USER_DETAIL(app.user_id)} className="text-stone-500 underline underline-offset-2 hover:text-stone-900 text-xs">
                Voir le profil →
              </Link>
            }
          />
        </div>
      </div>

      {/* Infos demande */}
      <div className="bg-white border border-stone-100">
        <div className="flex items-center gap-2 px-6 py-4 border-b border-stone-100">
          <Building2 size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Informations boutique</h2>
        </div>
        <div className="px-6 py-2">
          <InfoRow label="Nom boutique" value={app.shop_name} />
          <InfoRow label="Description" value={app.description} />
          <InfoRow label="Type" value={BUSINESS_TYPE_LABEL[app.business_type] ?? app.business_type} />
          <div className="flex items-start gap-4 py-3 border-b border-stone-50">
            <span className="text-xs text-stone-400 w-36 shrink-0 pt-0.5">Catégories</span>
            <div className="flex flex-wrap gap-1.5">
              {app.categories?.map((cat) => (
                <span key={cat} className="text-[11px] bg-stone-100 text-stone-600 px-2 py-0.5">
                  {cat}
                </span>
              ))}
            </div>
          </div>
          {app.motivation && (
            <div className="flex items-start gap-4 py-3 border-b border-stone-50">
              <span className="text-xs text-stone-400 w-36 shrink-0 pt-0.5">Motivation</span>
              <p className="text-sm text-stone-800 flex-1 leading-relaxed">{app.motivation}</p>
            </div>
          )}
          {app.phone && (
            <div className="flex items-start gap-4 py-3 border-b border-stone-50">
              <span className="text-xs text-stone-400 w-36 shrink-0 pt-0.5">Téléphone</span>
              <span className="text-sm text-stone-800 flex items-center gap-1.5">
                <Phone size={12} strokeWidth={1.5} className="text-stone-400" />
                {app.phone}
              </span>
            </div>
          )}
          {app.website && (
            <div className="flex items-start gap-4 py-3">
              <span className="text-xs text-stone-400 w-36 shrink-0 pt-0.5">Site web</span>
              <a
                href={app.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-stone-500 underline underline-offset-2 hover:text-stone-900 flex items-center gap-1"
              >
                <Globe size={12} strokeWidth={1.5} />
                {app.website}
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Pièce d'identité */}
      <div className="bg-white border border-stone-100">
        <div className="flex items-center gap-2 px-6 py-4 border-b border-stone-100">
          <ShieldCheck size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Identité</h2>
          {app.identity_verified && (
            <span className="ml-auto text-[10px] font-medium bg-green-50 text-green-700 px-2 py-0.5">Vérifiée</span>
          )}
        </div>
        <div className="px-6 py-4 flex flex-col gap-4">
          <div className="text-sm text-stone-800">
            {ID_DOCUMENT_LABEL[app.id_document_type] ?? "Aucune pièce fournie"}
            {app.rccm_number && <span className="text-xs text-stone-500 ml-3">RCCM : {app.rccm_number}</span>}
          </div>
          {app.id_document_sides?.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {app.id_document_sides.map((side) => (
                <DocumentPreview key={side} appId={app.id} side={side} />
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-400">
              {app.status === "rejected"
                ? "Pièce supprimée après le refus."
                : "Candidature déposée avant l'obligation de pièce d'identité : refusez-la pour que le candidat en dépose une."}
            </p>
          )}
          {app.status === "pending" && app.id_document_sides?.length > 0 && (
            <label className="flex items-start gap-2.5 text-xs text-stone-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={identityChecked}
                onChange={(e) => setIdentityChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-stone-900"
              />
              J'ai vérifié que la pièce est lisible, valide et au nom du titulaire du compte.
            </label>
          )}
        </div>
      </div>

      {/* Décision (si traitée) */}
      {app.status !== "pending" && (
        <div className="bg-white border border-stone-100">
          <div className="flex items-center gap-2 px-6 py-4 border-b border-stone-100">
            {app.status === "approved"
              ? <CheckCircle size={14} strokeWidth={1.5} className="text-green-500" />
              : <XCircle size={14} strokeWidth={1.5} className="text-red-500" />
            }
            <h2 className="text-sm font-medium text-stone-900">Décision</h2>
          </div>
          <div className="px-6 py-2">
            <InfoRow label="Décision" value={STATUS_LABEL[app.status]} />
            <InfoRow label="Traitée le" value={fmtDate(app.reviewed_at)} />
            {app.admin_notes && <InfoRow label="Notes admin" value={app.admin_notes} />}
            {app.tenant_id && (
              <InfoRow
                label="Boutique créée"
                value={
                  <Link to={ROUTES.ADMIN_TENANT_DETAIL(app.tenant_id)} className="text-stone-500 underline underline-offset-2 hover:text-stone-900 text-xs">
                    Voir la boutique #{app.tenant_id} →
                  </Link>
                }
              />
            )}
          </div>
        </div>
      )}

      {/* Actions (si pending) */}
      {app.status === "pending" && (
        <div className="flex items-center gap-3">
          <button
            onClick={handleApprove}
            disabled={reviewing || !identityChecked}
            title={!identityChecked ? "Vérifiez d'abord la pièce d'identité" : undefined}
            className="flex items-center gap-2 bg-stone-900 text-white px-6 py-2.5 text-xs font-medium tracking-wide hover:bg-stone-800 transition-colors disabled:opacity-40"
          >
            {reviewing
              ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <CheckCircle size={13} strokeWidth={1.5} />
            }
            Approuver
          </button>
          <button
            onClick={() => setShowRejectModal(true)}
            disabled={reviewing}
            className="flex items-center gap-2 border border-red-300 text-red-600 px-6 py-2.5 text-xs font-medium hover:bg-red-50 transition-colors disabled:opacity-40"
          >
            <XCircle size={13} strokeWidth={1.5} />
            Refuser
          </button>
        </div>
      )}
    </div>
  );
}
