import { Component, type ReactNode } from 'react';

interface Props {
  /** pane name shown in the fallback UI and console output */
  label: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Keeps one broken pane (viewport or graph editor) from blanking the whole app.
 * The other pane keeps working and the fallback offers a reload.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[fxlab:${this.props.label}]`, error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <b>{this.props.label} crashed</b>
        <code>{this.state.error.message}</code>
        <button className="btn" onClick={() => this.setState({ error: null })}>
          retry
        </button>
        <button className="btn" onClick={() => location.reload()}>
          reload page
        </button>
      </div>
    );
  }
}
