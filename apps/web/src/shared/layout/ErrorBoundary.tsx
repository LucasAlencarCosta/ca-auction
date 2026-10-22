import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Banner, Button } from '../ui';

function Fallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="wrap mt48" data-testid="error-boundary">
      <Banner
        tone="bad"
        title={t('errorBoundary.title')}
        action={
          <Button size="sm" variant="outline" onClick={onRetry} data-testid="error-boundary-retry">
            {t('buttons.retry')}
          </Button>
        }
      >
        {t('errorBoundary.text')}
      </Banner>
    </div>
  );
}

interface State {
  failed: boolean;
}

/** Catches render errors below it and offers a retry. Mounted around the router and every lazy route. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };
  static getDerivedStateFromError(): State {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UI error', error, info.componentStack);
  }
  render() {
    return this.state.failed ? <Fallback onRetry={() => this.setState({ failed: false })} /> : this.props.children;
  }
}
