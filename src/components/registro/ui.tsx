'use client';

import { useEffect, type ReactNode } from 'react';

export const btn = 'inline-flex min-h-10 items-center justify-center rounded-sm border border-ink px-3.5 text-sm font-medium text-ink transition hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:border-ink/15 disabled:bg-transparent disabled:text-ink/40';
export const btnPri = 'inline-flex min-h-10 items-center justify-center rounded-sm bg-brand px-4 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40';
export const btnPeligro = 'inline-flex min-h-10 items-center justify-center rounded-sm border border-alert px-3.5 text-sm font-medium text-alert transition hover:bg-alert hover:text-white';
export const campo = 'mt-1 block min-h-10 w-full rounded-sm border border-ink/30 bg-white px-3 text-sm text-ink focus:border-ink focus:outline-none';

export function Pagina({ titulo, bajada, children, acciones }: { titulo: string; bajada?: string; children: ReactNode; acciones?: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-brand pb-5">
        <div>
          <h1 className="font-display text-3xl leading-none tracking-tight text-brand sm:text-4xl">{titulo}</h1>
          {bajada ? <p className="mt-3 max-w-xl text-ink/70">{bajada}</p> : null}
        </div>
        {acciones}
      </header>
      <div className="mt-8">{children}</div>
    </main>
  );
}

export function Campo({ etiqueta, error, children, ayuda }: { etiqueta: string; error?: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block text-sm font-medium">
      {etiqueta}
      {children}
      {ayuda && !error ? <span className="mt-1 block text-xs font-normal text-ink/60">{ayuda}</span> : null}
      {error ? <span className="mt-1 block text-xs font-normal text-alert" role="alert">{error}</span> : null}
    </label>
  );
}

export function Modal({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div aria-label={titulo} aria-modal className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-md border border-ink bg-paper p-5 shadow-xl sm:rounded-md" role="dialog">
        <h2 className="font-display text-2xl tracking-tight">{titulo}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function Alerta({ children, tono = 'error' }: { children: ReactNode; tono?: 'error' | 'aviso' | 'vence' }) {
  return (
    <p className={`rounded-sm border px-3 py-2 text-sm ${tono === 'error' ? 'border-alert/40 bg-alert/10 text-alert' : tono === 'vence' ? 'border-accent bg-accent/25 text-ink' : 'border-mist bg-mist/20 text-ink'}`} role="alert">
      {children}
    </p>
  );
}

export function descargar(nombre: string, contenido: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
