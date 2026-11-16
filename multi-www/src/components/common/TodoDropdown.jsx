import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCircle, ChevronRight } from "lucide-react";
import { cn } from "../../utils/cn";

const TONE = {
  indigo: "bg-indigo-500", amber: "bg-amber-500", green: "bg-green-500",
  red: "bg-red-500", blue: "bg-blue-500",
};

/**
 * Cloche « À faire » : liste ce qui attend une action (calculé en direct).
 * Une ligne disparaît d'elle-même une fois la chose traitée.
 */
export default function TodoDropdown({ attention, title = "À faire" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const { items, total } = attention;

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={total ? `${title} : ${total}` : title}
        aria-haspopup="true"
        aria-expanded={open}
        className="relative p-2 text-stone-400 hover:text-stone-900 transition-colors rounded-lg hover:bg-stone-100"
      >
        <Bell size={20} strokeWidth={1.5} />
        {total > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-5 bg-red-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full px-1.5 leading-none">
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[min(24rem,calc(100vw-2rem))] bg-white border border-stone-200 shadow-xl z-50 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-100 bg-stone-50/50">
            <span className="text-sm font-semibold text-stone-900">{title}</span>
          </div>
          {items.length === 0 ? (
            <div className="flex flex-col items-center py-10 px-6 text-center">
              <CheckCircle className="w-10 h-10 text-green-500 mb-3" strokeWidth={1.25} />
              <p className="text-stone-500 text-sm">Rien à traiter pour le moment</p>
            </div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {items.map((item) => (
                <li key={item.key}>
                  <button
                    onClick={() => { setOpen(false); navigate(item.to); }}
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-stone-50 transition-colors"
                  >
                    <span className={cn("w-2 h-2 rounded-full shrink-0", TONE[item.tone] ?? "bg-stone-400")} />
                    <span className="flex-1 text-sm text-stone-800">{item.label}</span>
                    <ChevronRight size={14} className="text-stone-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
