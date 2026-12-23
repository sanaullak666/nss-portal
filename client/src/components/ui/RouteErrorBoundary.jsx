import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Catches unexpected runtime/rendering errors inside route views and renders
 * a recovery card with a Retry button instead of a blank screen.
 */
export default class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      retryKey: 0
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred while rendering this page.'
    };
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env.DEV) {
      console.error('RouteErrorBoundary caught error:', error, errorInfo);
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      retryKey: prev.retryKey + 1
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-7 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-red-50 border border-red-200 text-[#991B1B] flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" strokeWidth={1.6} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-[28px] sm:text-[32px] font-bold text-[#172033]">Something went wrong</h1>
              <p className="text-[15px] font-normal text-[#475569] leading-relaxed">
                This page ran into an unexpected display error. Please try loading it again.
              </p>
              {this.state.errorMessage && (
                <p className="text-[13px] font-medium text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={this.handleRetry}
                className="gap-2"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.6} />
                Retry
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => window.location.assign('/')}
                className="gap-2"
              >
                <Home className="w-4 h-4" strokeWidth={1.6} />
                Home
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}
