import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Icon } from './Icon';

interface Props {
  children: ReactNode;
  /** Changing this clears the error — pass the route so navigating away recovers. */
  resetKey?: string;
  label?: string;
}

interface State {
  error: Error | null;
  componentStack: string;
}

/** A failed dynamic import means a stale service worker or a half-finished deploy. */
function isChunkLoadError(error: Error): boolean {
  const text = `${error.name} ${error.message}`;
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Failed to fetch/i.test(text);
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: '' };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[BatMan] render failed', error, info.componentStack);
    this.setState({ componentStack: info.componentStack ?? '' });
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null, componentStack: '' });
    }
  }

  /** Clears the SW and its caches, which is what a stale chunk actually needs. */
  private hardReload = async () => {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations?.();
      await Promise.all((regs ?? []).map((r) => r.unregister()));
      const keys = await caches?.keys?.();
      await Promise.all((keys ?? []).map((k) => caches.delete(k)));
    } catch {
      /* best effort */
    }
    location.reload();
  };

  render() {
    const { error, componentStack } = this.state;
    if (!error) return this.props.children;

    const stale = isChunkLoadError(error);

    return (
      <div className="crash">
        <div className="crash__icon">
          <Icon name="info" />
        </div>
        <h2 className="crash__title">
          {stale ? 'This page couldn’t load' : `Something broke${this.props.label ? ` in ${this.props.label}` : ''}`}
        </h2>
        <p className="crash__body">
          {stale
            ? 'The app was updated while this tab was open, so part of it is missing. Reloading fetches the new version.'
            : 'Your data is safe — this is a display problem, not a data one. Reloading usually clears it.'}
        </p>

        <div className="crash__actions">
          <button type="button" className="btn btn--primary" onClick={this.hardReload}>
            <Icon name="refresh" />
            Reload the app
          </button>
          <a className="btn btn--secondary" href="./">
            Back to dashboard
          </a>
        </div>

        <details className="crash__details">
          <summary>Technical details</summary>
          <pre>
            {error.name}: {error.message}
            {componentStack ? `\n${componentStack.trim()}` : ''}
          </pre>
        </details>
      </div>
    );
  }
}
