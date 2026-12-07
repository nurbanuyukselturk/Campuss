import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uygulama hatası:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let displayDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          displayDetail = `${parsed.error} (${parsed.operationType || ''} · ${parsed.path || ''})`;
        }
      } catch {
        // plain string message
      }

      return (
        <div className="min-h-screen bg-[#F7FAFA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#BCE3DF] rounded-2xl p-8 text-center shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-[#F4C2D1]/40 text-[#F2799B] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#1E293B] mb-2">Bir Sorun Oluştu</h2>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Veriler yüklenirken veya kaydedilirken bir hata meydana geldi. Oturumunuzu kontrol edip yeniden deneyebilirsiniz.
            </p>
            <p className="text-xs font-mono text-slate-500 bg-[#F7FAFA] border border-slate-200 rounded-lg p-3 mb-6 break-words text-left">
              {displayDetail}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
