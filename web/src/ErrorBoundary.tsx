import { Component, type ErrorInfo, type ReactNode } from "react";
import { Wordmark } from "./ui";

// Fängt Fehler beim Zeichnen ab, damit statt einer weißen Seite ein Hinweis mit „Neu laden“ erscheint.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("Korblo konnte die Seite nicht anzeigen", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="empty-state" role="alert">
        <h1><Wordmark /></h1>
        <h2 className="display-title">Da ist etwas schiefgelaufen</h2>
        <p>Korblo konnte diese Seite nicht anzeigen. Lade sie neu – meistens klappt es dann wieder.</p>
        <button className="button button-primary" type="button" onClick={() => window.location.reload()}>Neu laden</button>
      </main>
    );
  }
}
