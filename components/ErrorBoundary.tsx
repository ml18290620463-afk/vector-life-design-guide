import { Component, type ReactNode } from 'react';
import { useAppStore } from '../stores/appStore';
import { activeSpace, endSpace } from '../services/spaceSession';
import { generateTraceId } from '../services/idGenerator';

interface State {
  traceId: string | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  public state: State = { traceId: null };

  public static getDerivedStateFromError(): State {
    return { traceId: generateTraceId() };
  }

  public componentDidCatch() {
    // A fatal render unmounts the normal lock handlers. Fail closed, including
    // during the first dynamic import, and never log the journal or stack payload.
    if (activeSpace()) {
      window.dispatchEvent(new Event('vector:lock-write-warning'));
      endSpace();
      useAppStore.getState().setIsUnlocked(false);
    }
    const trace = this.state.traceId;
    if (process.env.SENTRY_DSN) {
      void import('../lib/error')
        .then(({ reportError }) => {
          reportError(new Error('Workspace render failed'), 'ErrorBoundary:' + trace);
        })
        .catch(() => undefined);
    }
  }

  public render() {
    if (!this.state.traceId) return this.props.children;
    const zh = useAppStore.getState().language === 'zh';
    return (
      <main className="vector-load-error" lang={zh ? 'zh-CN' : 'en'}>
        <section role="alert" aria-labelledby="load-error-title">
          <h1 id="load-error-title">{zh ? '暂时无法打开页面' : 'Unable to open this page'}</h1>
          <p>
            {zh
              ? '请保留浏览器数据，重新打开后核对最近的记录。'
              : 'Keep your site data. Reload and check your latest entry.'}
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            {zh ? '重新打开' : 'Reload'}
          </button>
          <small>
            {zh ? '错误编号' : 'Reference'} · {this.state.traceId}
          </small>
        </section>
      </main>
    );
  }
}
