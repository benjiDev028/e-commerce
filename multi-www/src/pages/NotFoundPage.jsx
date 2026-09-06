import { Link, useNavigate } from "react-router-dom";

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center px-4 text-center">
      <p className="text-[96px] font-light text-stone-200 leading-none select-none tracking-tight">
        404
      </p>
      <h1 className="text-xl font-medium text-stone-900 mt-3">Page introuvable</h1>
      <p className="text-sm text-stone-400 mt-2 max-w-xs leading-relaxed">
        La page que vous cherchez n'existe pas ou a été déplacée.
      </p>
      <div className="flex items-center gap-3 mt-8">
        <button
          onClick={() => navigate(-1)}
          className="text-xs text-stone-500 hover:text-stone-900 transition-colors border border-stone-200 px-5 py-2.5 rounded-full"
        >
          ← Retour
        </button>
        <Link
          to="/"
          className="text-xs font-medium bg-stone-900 text-white px-6 py-2.5 rounded-full hover:bg-stone-700 transition-colors"
        >
          Accueil
        </Link>
      </div>
    </div>
  );
}
