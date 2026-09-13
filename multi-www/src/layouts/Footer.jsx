import { Link } from "react-router-dom";
import { ROUTES } from "../constants/routes";
import { Instagram, Twitter, Facebook, Mail, MapPin, ShieldCheck, RefreshCw, Truck } from "lucide-react";
import { FooterBrand } from "../components/common/Brand";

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
      { label: "Conditions vendeur", to: "/" },
    ],
  },
  {
    title: "Légal",
    links: [
      { label: "Conditions générales", to: "/" },
      { label: "Confidentialité",   to: "/" },
      { label: "Cookies",           to: "/" },
      { label: "Nous contacter",    to: "/" },
    ],
  },
];

const GUARANTEES = [
  { icon: Truck,        label: "Livraison rapide",     sub: "Partout a kinshasa" },
  { icon: RefreshCw,    label: "Retours sous 30 jours", sub: "Sans frais cachés" },
  { icon: ShieldCheck,  label: "Paiement sécurisé",    sub: "Chiffrement SSL" },
  { icon: Mail,         label: "Support 7j/7",         sub: "Réponse en 24h" },
];

export default function Footer() {
  return (
    <footer className="bg-stone-900 text-white mt-auto">

      {/* ── Bande accent ─────────────────────────────────────────────── */}
      <div className="h-0.5 bg-accent-500" />

      {/* ── Garanties ────────────────────────────────────────────────── */}
      <div className="border-b border-stone-800">
        <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-2 md:grid-cols-4 gap-6">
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
            <div className="flex items-center gap-2.5 mt-5">
              <a
                href="/"
                aria-label="Instagram"
                className="w-9 h-9 flex items-center justify-center bg-white/10 text-stone-300 hover:text-white hover:bg-white/20 rounded-full ring-1 ring-white/10 hover:ring-white/20 transition-all duration-300 hover:-translate-y-0.5"
              >
                <Instagram size={15} strokeWidth={1.5} />
              </a>
              <a
                href="/"
                aria-label="Twitter"
                className="w-9 h-9 flex items-center justify-center bg-white/10 text-stone-300 hover:text-white hover:bg-white/20 rounded-full ring-1 ring-white/10 hover:ring-white/20 transition-all duration-300 hover:-translate-y-0.5"
              >
                <Twitter size={15} strokeWidth={1.5} />
              </a>
              <a
                href="/"
                aria-label="Facebook"
                className="w-9 h-9 flex items-center justify-center bg-white/10 text-stone-300 hover:text-white hover:bg-white/20 rounded-full ring-1 ring-white/10 hover:ring-white/20 transition-all duration-300 hover:-translate-y-0.5"
              >
                <Facebook size={15} strokeWidth={1.5} />
              </a>
            </div>
            <div className="flex items-center gap-1.5 mt-4">
              <MapPin size={11} strokeWidth={1.5} className="text-stone-600 shrink-0" />
              <p className="text-[11px] text-stone-600">Congo Kinshasa</p>
            </div>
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
            <p className="text-[11px] text-stone-700">Visa · Mastercard · PayPal · Mobile Money</p>
            <span className="text-stone-800">·</span>
            <p className="text-[11px] text-stone-700">SSL Sécurisé</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
