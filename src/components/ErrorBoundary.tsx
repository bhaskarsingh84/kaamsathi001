import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let displayMessage = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed.error) {
        displayMessage = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KaamSaathi ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f7f6f2] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#e5e6df] rounded-2xl p-8">
            <p className="text-xs font-semibold tracking-wide text-[#c26537] mb-2">
              Session notice
            </p>
            <h1 className="text-2xl font-bold text-[#172b26] mb-3">
              Something interrupted this view
            </h1>
            <p className="text-sm text-[#5e6d67] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#176b50] text-white text-sm font-semibold hover:bg-[#135942] transition-colors"
            >
              Reload KaamSaathi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
