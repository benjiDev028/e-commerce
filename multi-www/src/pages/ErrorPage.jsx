import { useRouteError, Link, useNavigate } from "react-router-dom";

export default function ErrorPage() {
  const error = useRouteError();
  const navigate = useNavigate();

  const status = error?.status ?? 500;
  const is404 = status === 404;

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center px-4 text-center">
      <p className="text-[96px] font-light text-stone-200 leading-none select-none tracking-tight">
        {status}
      </p>
      <h1 className="text-xl font-medium text-stone-900 mt-3">
        {is404 ? "Page introuvable" : "Une erreur est survenue"}
      </h1>
      <p className="text-sm text-stone-400 mt-2 max-w-xs leading-relaxed">
        {is404
          ? "La page que vous cherchez n'existe pas ou a été déplacée."
          : "Une erreur inattendue s'est produite. Veuillez réessayer ou revenir à l'accueil."}
      </p>
      <div className="flex items-center gap-3 mt-8">
        {is404 ? (
          <button
            onClick={() => navigate(-1)}
            className="text-xs text-stone-500 hover:text-stone-900 transition-colors border border-stone-200 px-4 py-2.5"
          >
            ← Retour
          </button>
        ) : (
          <button
            onClick={() => navigate(0)}
            className="text-xs text-stone-500 hover:text-stone-900 transition-colors border border-stone-200 px-4 py-2.5"
          >
            Réessayer
          </button>
        )}
        <Link
          to="/"
          className="text-xs font-medium bg-stone-900 text-white px-5 py-2.5 hover:bg-stone-700 transition-colors"
        >
          Accueil
        </Link>
      </div>

      {process.env.NODE_ENV === "development" && error?.message && (
        <pre className="mt-8 text-left text-[11px] text-stone-400 bg-stone-100 border border-stone-200 px-4 py-3 rounded max-w-lg overflow-x-auto">
          {error.message}
          {error.stack && `\n\n${error.stack}`}
        </pre>
      )}
    </div>
  );
}
