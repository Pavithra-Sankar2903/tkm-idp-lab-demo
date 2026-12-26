import { Component, type ErrorInfo, type ReactNode } from 'react';
import { WarningPanel } from '@backstage/core-components';

type ErrorBoundaryProps = {
  title: string;
  children: ReactNode;
};

type ErrorBoundaryState = {
  error?: Error;
};

/** Catches render errors so a single page failure does not blank the portal. */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep the failure visible in the console for local diagnosis.
    console.error(this.props.title, error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <WarningPanel title={this.props.title} severity="error">
          {this.state.error.message}
        </WarningPanel>
      );
    }
    return this.props.children;
  }
}
