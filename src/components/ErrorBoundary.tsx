import React from 'react';
import { BrandLogo } from './BrandLogo';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Ocurrió un error inesperado.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        readable = `Error de permisos o conexión (${parsed.operationType || 'operación'} en ${parsed.path || 'base de datos'}): ${parsed.error}`;
      }
    } catch {
      // Not a JSON-encoded FirestoreErrorInfo
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f7f7f8] bg-clerk-hero-halo flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-8 text-center">
            <div className="flex justify-center mb-5">
              <BrandLogo variant="light" className="h-10" />
            </div>
            <h2 className="text-xl font-bold text-[#131316] tracking-[-0.02em] mb-2">
              Algo no salió como esperábamos
            </h2>
            <p className="text-sm text-[#5e5f6e] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet transition-colors cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
