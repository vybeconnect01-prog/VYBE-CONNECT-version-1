import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('VYBE CONNECT ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#10101B] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#1C1C2B] border border-white/15 rounded-3xl p-6 text-center space-y-4">
            <h1 className="font-display font-extrabold text-xl text-vybeCyan">
              VYBE CONNECT
            </h1>
            <p className="text-sm text-zinc-300">
              Something interrupted your session. Please reload to continue.
            </p>
            <p className="text-xs text-zinc-500 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 min-h-[44px] rounded-xl vybe-gradient-bg text-white font-bold text-xs cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
