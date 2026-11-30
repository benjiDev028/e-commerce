import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import Seo from "../../components/common/Seo";
import { LEGAL_PAGES, LEGAL_UPDATED } from "./legalContent";

// Mentions légales, CGU, conditions vendeur, confidentialité : une page par slug
export default function LegalPage() {
  const { pathname, hash } = useLocation();
  const slug = pathname.replace(/^\//, "");
  const doc = LEGAL_PAGES[slug];

  // Ancre (#cookies, #contact) : défilement vers la section une fois la page affichée
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [slug, hash]);

  if (!doc) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <Seo title={doc.title} description={doc.intro ?? `${doc.title} de Zariha.`} path={pathname} />

      <nav className="flex flex-wrap gap-x-4 gap-y-2 mb-10 text-xs">
        {Object.entries(LEGAL_PAGES).map(([key, page]) => (
          <Link
            key={key}
            to={`/${key}`}
            className={key === slug ? "text-stone-900 font-medium" : "text-stone-400 hover:text-stone-900 transition-colors"}
          >
            {page.title}
          </Link>
        ))}
      </nav>

      <h1 className="text-3xl font-serif font-light text-stone-900 mb-2">{doc.title}</h1>
      <p className="text-xs text-stone-400 mb-8">Dernière mise à jour : {LEGAL_UPDATED}</p>
      {doc.intro && <p className="text-sm text-stone-600 leading-relaxed mb-10">{doc.intro}</p>}

      <div className="space-y-9">
        {doc.sections.map((section) => (
          <section key={section.title} id={section.id} className="scroll-mt-24">
            <h2 className="text-base font-medium text-stone-900 mb-3">{section.title}</h2>
            <div className="text-sm text-stone-600 leading-relaxed space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5">
              {section.body}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
