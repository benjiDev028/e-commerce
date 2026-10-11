import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'sonner';
import { router } from './app/router';
import { useSellerActivation } from './features/onboarding/hooks/useSellerActivation';

// Environnement de test (QA) : bandeau permanent, pour ne jamais le confondre avec la prod
const IS_QA = process.env.REACT_APP_ENV === 'qa';

// En haut, et le site est décalé d'autant (--qa-h, cf. base.scss) : rien n'est masqué
if (IS_QA) document.documentElement.classList.add('qa');

function QaBanner() {
  return (
    <div
      role="note"
      className="fixed top-0 inset-x-0 z-[9999] h-[var(--qa-h)] flex items-center justify-center pointer-events-none bg-amber-400 text-amber-950 text-[11px] font-semibold tracking-wide"
    >
      ENVIRONNEMENT DE TEST
    </div>
  );
}

function App() {
  useSellerActivation(router.navigate);
  return (
    <>
      {/* Un seul afficheur de notifications pour tout le site (dashboards compris) */}
      <Toaster position="top-right" richColors closeButton />
      <RouterProvider router={router} />
      {IS_QA && <QaBanner />}
    </>
  );
}

export default App;
