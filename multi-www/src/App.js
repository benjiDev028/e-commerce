import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';

// Environnement de test (QA) : bandeau permanent, pour ne jamais le confondre avec la prod
const IS_QA = process.env.REACT_APP_ENV === 'qa';

function QaBanner() {
  return (
    <div
      role="note"
      className="fixed bottom-0 inset-x-0 z-[9999] pointer-events-none bg-amber-400 text-amber-950 text-[11px] font-semibold tracking-wide text-center py-1"
    >
      ENVIRONNEMENT DE TEST (QA) — données fictives, paiements en mode test, e-mails redirigés
    </div>
  );
}

function App() {
  return (
    <>
      <RouterProvider router={router} />
      {IS_QA && <QaBanner />}
    </>
  );
}

export default App;
