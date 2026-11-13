import { useEffect, useRef, useState } from "react";
import { Share2, Link2, Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../../utils/cn";

// Logo WhatsApp (couleur de marque)
function WhatsAppIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="#25D366">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.04 21.8h-.01a9.8 9.8 0 0 1-4.99-1.37l-.36-.21-3.71.97.99-3.62-.23-.37a9.8 9.8 0 0 1-1.5-5.23c0-5.42 4.41-9.83 9.84-9.83 2.63 0 5.1 1.03 6.95 2.88a9.77 9.77 0 0 1 2.88 6.96c0 5.42-4.41 9.83-9.86 9.83zm8.37-18.2A11.76 11.76 0 0 0 12.04.13C5.5.13.18 5.45.18 11.98c0 2.09.55 4.13 1.59 5.93L.08 24l6.23-1.63a11.8 11.8 0 0 0 5.73 1.46h.01c6.54 0 11.86-5.32 11.86-11.86 0-3.17-1.23-6.15-3.47-8.39z" />
    </svg>
  );
}

const isTouchDevice = () =>
  typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

/**
 * Bouton « Partager » : sur téléphone, ouvre le menu de partage du système
 * (WhatsApp, iMessage, Instagram…) ; sur ordinateur, propose WhatsApp et
 * « Copier le lien ». L'aperçu (photo, titre) est fourni par le serveur.
 *
 * Props :
 *   path   string  adresse de la page (ex. /shops/12-mama-sarah)
 *   title  string  titre partagé
 *   text   string  phrase d'accompagnement (facultatif)
 */
export default function ShareButton({ path, title, text, className }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef(null);
  const url = `${window.location.origin}${path}`;
  const message = text || title;

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const handleClick = async () => {
    if (navigator.share && isTouchDevice()) {
      try {
        await navigator.share({ title, text: message, url });
      } catch (err) {
        if (err?.name !== "AbortError") setOpen(true);   // partage refusé → menu de secours
      }
      return;
    }
    setOpen((o) => !o);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Lien copié");
      setTimeout(() => { setCopied(false); setOpen(false); }, 1200);
    } catch {
      toast.error("Impossible de copier le lien");
    }
  };

  const itemCls = "flex w-full items-center gap-2.5 px-3 py-2 text-xs text-stone-700 hover:bg-stone-50 transition-colors";

  return (
    <div ref={ref} className={cn("relative inline-block", className)}>
      <button
        type="button"
        onClick={handleClick}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-stone-500 hover:text-stone-900 transition-colors"
      >
        <Share2 size={14} strokeWidth={1.5} />
        Partager
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-48 bg-white border border-stone-100 shadow-lg py-1">
          <a
            role="menuitem"
            href={`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className={itemCls}
          >
            <WhatsAppIcon />
            WhatsApp
          </a>
          <button role="menuitem" type="button" onClick={copyLink} className={itemCls}>
            {copied
              ? <Check size={14} strokeWidth={1.5} className="text-emerald-600" />
              : <Link2 size={14} strokeWidth={1.5} />}
            {copied ? "Lien copié" : "Copier le lien"}
          </button>
        </div>
      )}
    </div>
  );
}
