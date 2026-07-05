import { Component } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("[ErrorBoundary]", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
            <AlertTriangle size={36} strokeWidth={1} className="text-stone-300 mb-4" />
            <h2 className="text-base font-medium text-stone-900 mb-2">Une erreur inattendue s'est produite</h2>
            <p className="text-sm text-stone-400 mb-6 max-w-xs">
              Rechargez la page ou retournez à l'accueil. Si le problème persiste, contactez le support.
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => { this.setState({ hasError: false }); window.location.reload(); }}
                className="text-xs text-white bg-stone-900 px-5 py-2.5 hover:bg-stone-800 transition-colors"
              >
                Recharger la page
              </button>
              <Link to="/" className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
                Retour à l'accueil
              </Link>
            </div>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
