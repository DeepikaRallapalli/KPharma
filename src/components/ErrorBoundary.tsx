import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application Error:', error);
  }

  render() {
    if (this.state.hasError) {
      let display = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) display = `${parsed.error}`;
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-screen bg-[#FAF7F1] text-[#102038] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#E4DDD0] p-6 space-y-4 text-center">
            <AlertTriangle className="w-8 h-8 text-[#0C1A30] mx-auto" />
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="text-xs text-[#5A6678] break-words">{display}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#0C1A30] text-[#F1ECE0] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
