import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled application error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#121417] px-6 text-center text-[#F1F3F5]">
          <h1 className="text-xl font-semibold">문제가 발생했습니다</h1>
          <p className="mt-2 max-w-sm text-sm text-[#9CA3AF]">
            일시적인 오류가 발생했습니다. 페이지를 새로고침해 다시 시도해 주세요.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#121417] hover:bg-[#EEB64E]"
          >
            새로고침
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
