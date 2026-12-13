import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { isDesktop, native } from './api';
import manifest from '../package.json';

type Props = { children: ReactNode };
type State = { error: string | null };

/** Last-resort render failure UI. Reports only a short error summary locally. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error: error.message || 'Unexpected interface error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (isDesktop) {
      void native('report_frontend_error', {
        operation: 'react_render',
        message: `${error.message}\n${info.componentStack ?? ''}`.slice(0, 750)
      }).catch(() => {});
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <div className="fatal-screen" role="alert">
      <div className="fatal-card glass-panel">
        <span className="fatal-symbol"><AlertCircle size={32}/></span>
        <span className="eyebrow">AN UNEXPECTED DETOUR</span>
        <h1>Orbit needs a restart.</h1>
        <p>The interface hit an unexpected error. If you're using the desktop app, a local diagnostic event was recorded for review.</p>
        <pre>{this.state.error}</pre>
        <small data-testid="orbit-build-version">Orbit v{manifest.version} · Include this version with bug reports.</small>
        <button className="button button-primary" onClick={() => window.location.reload()}><RefreshCw size={18}/> Restart interface</button>
        <small><ShieldCheck size={15}/> Your installed game files were not modified by this screen.</small>
      </div>
    </div>;
  }
}
