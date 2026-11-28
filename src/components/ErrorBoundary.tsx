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
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Terjadi gangguan tak terduga pada aplikasi.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          friendly =
            'Kuota harian Firestore telah tercapai. Kuota akan diperbarui pada hari berikutnya.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly = `Akses ditolak oleh aturan keamanan Firestore (${parsed.operationType ?? 'operasi'} pada ${parsed.path ?? 'dokumen'}).`;
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      if (error.message) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050811] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-amber-500/30 bg-[#0B111E] p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-amber-400 mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h1 className="text-base font-semibold tracking-wide">
                Gangguan Sistem Keamanan
              </h1>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="gold-cta-button w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-[#0B0F1A] inline-flex items-center justify-center gap-2 transition-all"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
