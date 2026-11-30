import { Link } from "react-router-dom";
import { ROUTES } from "../constants/routes";
import { Mail, MapPin, ShieldCheck, Truck } from "lucide-react";
import { FooterBrand } from "../components/common/Brand";
import SocialIcon from "../components/common/SocialIcon";
import { CONTACT, SOCIAL } from "../constants/contact";

const SOCIAL_LINKS = SOCIAL.filter((s) => s.url);

const NAV = [
  {
    title: "Découvrir",
    links: [
      { label: "Accueil",           to: ROUTES.HOME },
      { label: "Toutes les boutiques", to: ROUTES.SHOPS },
      { label: "Mon panier",        to: ROUTES.CART },
    ],
  },
  {
    title: "Mon compte",
    links: [
      { label: "Profil",            to: ROUTES.ACCOUNT_PROFILE },
      { label: "Mes commandes",     to: ROUTES.ACCOUNT_ORDERS },
      { label: "Suivre une commande", to: "/orders/track" },
      { label: "Mes adresses",      to: ROUTES.ACCOUNT_ADDRESSES },
      { label: "Mes favoris",       to: ROUTES.ACCOUNT_WISHLIST },
    ],
  },
  {
    title: "Vendeurs",
    links: [
      { label: "Ouvrir ma boutique", to: ROUTES.BECOME_SELLER },
      { label: "Espace vendeur",    to: ROUTES.DASHBOARD },
      { label: "Conditions vendeur", to: "/conditions-vendeur" },
    ],
  },
  {
    title: "Légal",
    links: [
      { label: "Conditions générales", to: "/conditions-utilisation" },
      { label: "Confidentialité",   to: "/politique-confidentialite" },
      { label: "Cookies",           to: "/politique-confidentialite#cookies" },
      { label: "Mentions légales",  to: "/mentions-legales" },
      { label: "Nous contacter",    to: "/mentions-legales#contact" },
    ],
  },
];

const GUARANTEES = [
  { icon: Truck,        label: "Livraison rapide",     sub: "Partout à Kinshasa" },
  { icon: ShieldCheck,  label: "Paiement sécurisé",    sub: "Mobile Money ou à la livraison" },
  { icon: Mail,         label: "Support 7j/7",         sub: "Réponse en 24h" },
];

export default function Footer() {
  return (
    <footer className="bg-stone-900 text-white mt-auto">

      {/* ── Bande accent ─────────────────────────────────────────────── */}
      <div className="h-0.5 bg-accent-500" />

      {/* ── Garanties ────────────────────────────────────────────────── */}
      <div className="border-b border-stone-800">
        <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
          {GUARANTEES.map(({ icon: Icon, label, sub }) => (
            <div key={label} className="flex items-start gap-3">
              <Icon size={16} strokeWidth={1.5} className="text-accent-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-white">{label}</p>
                <p className="text-[11px] text-stone-500 mt-0.5">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Navigation ───────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-10">

          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 mb-1">
              <FooterBrand href={ROUTES.HOME} />
            </div>
            <p className="text-[11px] text-stone-500 leading-relaxed mt-3 max-w-[160px]">
              La marketplace des boutiques indépendantes au Congo.
            </p>
            <div className="flex items-center gap-1.5 mt-5">
              <MapPin size={11} strokeWidth={1.5} className="text-stone-600 shrink-0" />
              <p className="text-[11px] text-stone-600">Congo Kinshasa</p>
            </div>
            <ul className="mt-5 space-y-1.5">
              {[
                { label: "Clients", email: CONTACT.support },
                { label: "Remboursements", email: CONTACT.refunds },
                { label: "Vendeurs", email: CONTACT.sellers },
              ].map(({ label, email }) => (
                <li key={email} className="text-[11px] text-stone-500">
                  {label} :{" "}
                  <a href={`mailto:${email}`} className="text-stone-400 hover:text-white transition-colors break-all">
                    {email}
                  </a>
                </li>
              ))}
            </ul>
            {SOCIAL_LINKS.length > 0 && (
              <div className="flex items-center gap-3 mt-5">
                {SOCIAL_LINKS.map((s) => (
                  <a
                    key={s.key}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    title={s.label}
                    className="text-stone-500 hover:text-white transition-colors"
                  >
                    <SocialIcon name={s.key} />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Colonnes nav */}
          {NAV.map(({ title, links }) => (
            <div key={title}>
              <p className="text-[10px] font-medium text-stone-500 uppercase tracking-widest mb-4">
                {title}
              </p>
              <ul className="space-y-2.5">
                {links.map(({ label, to }) => (
                  <li key={label}>
                    <Link
                      to={to}
                      className="text-xs text-stone-400 hover:text-white transition-colors"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* ── Bottom bar ─────────────────────────────────────────────── */}
        <div className="border-t border-stone-800 mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-[11px] text-stone-600">
            © {new Date().getFullYear()} Core Technologies . Tous droits réservés.
          </p>
          <div className="flex items-center gap-4">
            <p className="text-[11px] text-stone-700">Mobile Money · Visa · Mastercard · Paiement à la livraison</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
