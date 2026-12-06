import { Component, type ErrorInfo, type ReactNode } from 'react';
import { OtterMascot } from './OtterMascot';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || '發生未預期的錯誤',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh bg-[#fcfaf5] text-[#3d2c24] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#f3eadc] border border-[#e5d9c8] rounded-3xl p-6 text-center space-y-4">
          <div className="flex justify-center">
            <OtterMascot mood="thinking" size="lg" />
          </div>
          <h1 className="font-display text-xl font-bold">小水獺剛剛打了個小盹</h1>
          <p className="text-sm text-[#786357] leading-relaxed">
            頁面暫時遇到一點小狀況，重新整理後就可以繼續練習囉。
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] rounded-2xl bg-[#4a7c8c] text-white font-medium text-sm hover:bg-[#386270] transition-colors"
          >
            重新整理頁面
          </button>
        </div>
      </div>
    );
  }
}
