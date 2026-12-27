import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="wrap" style={{ paddingBlock: "7rem" }}>
          <h1 className="title-section">Die Seite konnte nicht geladen werden</h1>
          <p style={{ margin: "1rem 0 2rem" }}>
            Lade die Seite neu. Falls der Fehler bleibt, schreib mir bitte an
            moris.kehl@gmail.com.
          </p>
          <button className="button" onClick={() => window.location.reload()}>
            Seite neu laden
          </button>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
