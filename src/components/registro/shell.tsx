'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Alerta, btnPri, campo } from './ui';
import { RegistroProvider, useRegistro } from '@/lib/registro/store';

const NAV = [
  { href: '/', label: 'Panel' },
  { href: '/equipo', label: 'Equipo' },
  { href: '/guardias', label: 'Guardias' },
  { href: '/historial', label: 'Historial' },
  { href: '/control', label: 'Control' },
];

function Acceso() {
  const { entrar } = useRegistro();
  const [clave, setClave] = useState('');
  const [err, setErr] = useState(false);
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.2fr_1fr] md:py-20">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand">Corredora de barrio · uso interno</p>
        <h1 className="mt-4 font-display text-5xl leading-[1.02] tracking-tight sm:text-6xl">Registro del equipo</h1>
        <p className="mt-5 max-w-md text-lg text-stone-600">Carteras por propiedad, certificaciones, guardias de sábado e historial en un solo lugar.</p>
      </div>
      <form
        className="self-center border-t border-ink pt-5"
        onSubmit={(e) => { e.preventDefault(); setErr(!entrar(clave.trim())); }}
      >
        <label className="block text-sm font-medium">
          Clave de acceso
          <input autoComplete="off" autoFocus className={campo} onChange={(e) => setClave(e.target.value)} type="password" value={clave} />
        </label>
        {err ? <p className="mt-2 text-sm text-red-700" role="alert">Clave incorrecta.</p> : null}
        <button className={`${btnPri} mt-4 w-full`} type="submit">Entrar</button>
        <p className="mt-4 text-xs text-stone-500">Acceso local, sin verificación de identidad.</p>
      </form>
    </main>
  );
}

function Interior({ children }: { children: ReactNode }) {
  const { listo, autenticado, error, salir, aviso, datos, entrar } = useRegistro();
  const ruta = usePathname();
  if (!listo) return <div className="flex-1" />;
  if (!autenticado) return <Acceso />;
  void entrar;
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-ink bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link className="font-display text-lg tracking-tight" href="/">Registro del equipo</Link>
          <button className="text-sm text-stone-600 underline-offset-4 hover:underline" onClick={salir} type="button">Salir</button>
        </div>
        <nav aria-label="Secciones" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 sm:px-5">
          {NAV.map((n) => {
            const activo = n.href === '/' ? ruta === '/' : ruta.startsWith(n.href);
            return (
              <Link className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${activo ? 'border-brand font-medium text-ink' : 'border-transparent text-stone-600 hover:text-ink'}`} href={n.href} key={n.href}>{n.label}</Link>
            );
          })}
        </nav>
      </header>
      {error ? <div className="mx-auto w-full max-w-6xl px-4 pt-6"><Alerta>{error}</Alerta></div> : null}
      {datos ? children : null}
      {aviso ? <div className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[92vw] rounded-sm bg-ink px-4 py-2 text-sm text-paper shadow-lg" role="status">{aviso}</div> : null}
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <RegistroProvider>
      <div className="flex min-h-dvh flex-col">
        <Interior>{children}</Interior>
      </div>
    </RegistroProvider>
  );
}
