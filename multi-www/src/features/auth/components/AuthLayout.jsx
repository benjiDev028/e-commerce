import { motion } from "framer-motion";
import { Navbar } from "../../../components/common/Navbar";
import { AuthHeroBrand, AuthCardBrand } from "../../../components/common/Brand";

// ─── Variants d'entrée (stagger MG FOOD) ──────────────────────────────────────
const heroContainer = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } },
};

const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
};

/**
 * Gabarit commun des pages auth (login, register, mot de passe, vérification).
 * Colonne gauche = hero éditorial, colonne droite = carte vitrée avec le formulaire.
 */
export default function AuthLayout({
  title,
  subtitle,
  features = [],
  cardTitle,
  cardSubtitle,
  legal,
  children,
}) {
  return (
    <div className="auth-page">
      <Navbar />

      <div className="auth-layout">
        <div className="auth-grid">
          {/* ── Colonne gauche — Hero ─────────────────────────────────────── */}
          <div className="auth-hero">
            <motion.div
              variants={heroContainer}
              initial="hidden"
              animate="visible"
            >
              <motion.span variants={fadeUp} className="auth-hero__brand">
                <AuthHeroBrand />
              </motion.span>

              <motion.h2 variants={fadeUp} className="auth-hero__title">
                {title}
              </motion.h2>

              {subtitle && (
                <motion.p variants={fadeUp} className="auth-hero__subtitle">
                  {subtitle}
                </motion.p>
              )}

              {features.length > 0 && (
                <motion.ul variants={fadeUp} className="auth-hero__features">
                  {features.map((f) => (
                    <li key={f.label} className="auth-hero__feature">
                      <span className="auth-hero__feature-icon">{f.icon}</span>
                      <span>{f.label}</span>
                    </li>
                  ))}
                </motion.ul>
              )}
            </motion.div>
          </div>

          {/* ── Colonne droite — Carte ────────────────────────────────────── */}
          <div className="auth-panel">
            <motion.div
              className="auth-card"
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <AuthCardBrand />

              <h1 className="auth-title">{cardTitle}</h1>

              {cardSubtitle && (
                <p className="auth-subtitle">{cardSubtitle}</p>
              )}

              {children}

              {legal && <p className="auth-legal">{legal}</p>}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}