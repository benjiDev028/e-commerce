import { useState } from "react";
import { Link } from "react-router-dom";
import { Package, ShoppingBag, BarChart3, PlayCircle, ArrowRight } from "lucide-react";
import { ROUTES } from "../../../constants/routes";

/**
 * Tutoriels vidéo du dashboard vendeur.
 * Fichiers MP4 posés sur le serveur dans tutorials/ (à côté du
 * docker-compose), servis par nginx sous /tutorials/.
 */
const TUTORIALS = [
  {
    video: "/tutorials/1-produits.mp4",
    icon: Package,
    title: "Ajouter et gérer vos produits",
    description: "Créer un produit, ajouter les photos, fixer le prix et suivre votre stock.",
    link: { label: "Aller au catalogue", to: ROUTES.DASHBOARD_PRODUCTS },
  },
  {
    video: "/tutorials/2-commandes.mp4",
    icon: ShoppingBag,
    title: "Traiter vos commandes",
    description: "Confirmer, préparer et expédier une commande, du début à la livraison.",
    link: { label: "Voir mes commandes", to: ROUTES.DASHBOARD_ORDERS },
  },
  {
    video: "/tutorials/3-stats-parametres.mp4",
    icon: BarChart3,
    title: "Comprendre vos statistiques et régler votre boutique",
    description: "Lire vos stats et vos finances, et configurer les paramètres de votre boutique.",
    link: { label: "Voir mes statistiques", to: ROUTES.DASHBOARD_STATS },
  },
];

function VideoFrame({ src, title }) {
  const [missing, setMissing] = useState(false);

  if (missing) {
    return (
      <div className="aspect-video w-full rounded-xl bg-stone-100 flex flex-col items-center justify-center gap-2 text-stone-400">
        <PlayCircle size={32} strokeWidth={1.5} aria-hidden="true" />
        <span className="text-sm">Vidéo bientôt disponible</span>
      </div>
    );
  }
  return (
    <div className="aspect-video w-full rounded-xl overflow-hidden bg-stone-900">
      <video
        className="w-full h-full"
        src={src}
        title={title}
        controls
        playsInline
        preload="metadata"
        controlsList="nodownload"
        onError={() => setMissing(true)}
      />
    </div>
  );
}

export default function DashboardHelpPage() {
  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {/* Titre */}
      <div>
        <h1 className="text-2xl font-light text-stone-900 tracking-wide">Tutoriels</h1>
        <p className="text-sm text-stone-400 mt-1">
          Trois courtes vidéos pour prendre en main votre espace vendeur.
        </p>
      </div>

      {/* Vidéos */}
      <ol className="flex flex-col gap-6">
        {TUTORIALS.map(({ video, icon: Icon, title, description, link }, i) => (
          <li key={title} className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-stone-100 flex items-center justify-center" aria-hidden="true">
                <Icon size={18} strokeWidth={2} className="text-stone-600" />
              </div>
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-widest text-stone-400">Vidéo {i + 1}</p>
                <h2 className="text-base font-medium text-stone-900">{title}</h2>
                <p className="text-sm text-stone-500 mt-0.5">{description}</p>
              </div>
            </div>

            <VideoFrame src={video} title={title} />

            <Link
              to={link.to}
              className="self-start inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-stone-900 transition-colors"
            >
              {link.label}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
