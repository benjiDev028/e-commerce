import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "../../utils/cn";

const FOCUSABLE_SELECTORS =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal — wrapper accessible pour toutes les modales de la plateforme.
 *
 * Fonctionnalités :
 *   - Fermeture sur ESC
 *   - Fermeture au clic sur l'overlay
 *   - Focus trap (Tab/Shift+Tab restent dans la modale)
 *   - Autofocus sur le premier élément focusable
 *   - Scroll lock du body
 *   - aria-modal, role="dialog", aria-labelledby
 *
 * Usage :
 *   <Modal title="Titre visible" onClose={fn} size="sm">
 *     ...contenu...
 *   </Modal>
 *
 * Props :
 *   title      — texte du titre (utilisé pour aria-labelledby)
 *   onClose    — callback de fermeture (ESC, overlay, bouton ×)
 *   size       — "sm" | "md" | "lg"  (défaut : "sm")
 *   showClose  — afficher le bouton × en haut à droite (défaut : false)
 *   children   — contenu de la modale
 */
export default function Modal({
  title,
  onClose,
  size = "sm",
  showClose = false,
  children,
}) {
  const overlayRef = useRef(null);
  const panelRef   = useRef(null);
  const titleId    = "modal-title";

  // ── Scroll lock ──────────────────────────────────────────────────────────
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  // ── ESC pour fermer ───────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  // ── Focus trap + autofocus ─────────────────────────────────────────────────
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const getFocusables = () =>
      Array.from(panel.querySelectorAll(FOCUSABLE_SELECTORS)).filter(
        (el) => !el.closest("[aria-hidden]")
      );

    // Autofocus sur le premier élément
    const focusables = getFocusables();
    if (focusables.length) focusables[0].focus();

    const trap = (e) => {
      if (e.key !== "Tab") return;
      const all   = getFocusables();
      const first = all[0];
      const last  = all[all.length - 1];
      if (!all.length) { e.preventDefault(); return; }

      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last)  { e.preventDefault(); first.focus(); }
      }
    };

    document.addEventListener("keydown", trap);
    return () => document.removeEventListener("keydown", trap);
  }, []);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 animate-fade-in"
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={cn(
          "bg-white shadow-xl w-full relative animate-scale-in",
          size === "sm" && "max-w-sm",
          size === "md" && "max-w-md",
          size === "lg" && "max-w-lg",
        )}
      >
        {/* Bouton fermer optionnel */}
        {showClose && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-stone-400 hover:text-stone-900 transition-colors"
            aria-label="Fermer"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        )}

        {/* Titre caché si non fourni (pour aria uniquement) */}
        {title && (
          <span id={titleId} className="sr-only">{title}</span>
        )}

        {children}
      </div>
    </div>
  );
}
