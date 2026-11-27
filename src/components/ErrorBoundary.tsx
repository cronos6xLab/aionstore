import React from 'react';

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
        <div className="min-h-screen bg-[#fcfaf7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#e8e2d8] rounded-xl p-8 text-center">
            <h2 className="font-serif text-2xl text-[#111111] mb-2">
              Algo no salió como esperábamos
            </h2>
            <p className="text-sm text-[#66615a] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-[#111111] text-white text-xs uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] transition-colors cursor-pointer"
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
