'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Alerta, btnPri, campo } from './ui';
import { ACTORES, OFICINA, PERFILES } from '@/lib/registro/domain';
import { RegistroProvider, useRegistro } from '@/lib/registro/store';

const NAV = [
  { href: '/', label: 'Panel' },
  { href: '/equipo', label: 'Equipo' },
  { href: '/guardias', label: 'Guardias' },
  { href: '/propuestas', label: 'Propuestas' },
  { href: '/historial', label: 'Historial' },
  { href: '/control', label: 'Control' },
];

const AYUDA_PERFIL: Record<string, string> = {
  Operación: 'Asigná propiedades, armá guardias y proponé cambios.',
  Revisor: 'Decidí propuestas y correcciones (no las que creaste vos).',
  Auditor: 'Mirá la conciliación y el historial. No cambia datos.',
};

function Acceso() {
  const { entrar } = useRegistro();
  const [clave, setClave] = useState('');
  const [perfil, setPerfil] = useState<string>(PERFILES[0]);
  const [err, setErr] = useState(false);
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-10 px-4 py-10 sm:px-6 md:grid-cols-[1.2fr_1fr] md:py-20">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">Corredora de barrio · uso interno</p>
        <h1 className="mt-4 font-display text-4xl leading-[1.05] text-brand sm:text-5xl">Registro del equipo</h1>
        <p className="mt-5 max-w-md text-lg text-ink/70">Carteras por propiedad, certificaciones, guardias de sábado e historial en un solo lugar.</p>
        <p className="mt-6 text-sm text-ink/60">Lunes a viernes {OFICINA.semana} · sábados {OFICINA.sabado} · respondemos consultas en menos de {OFICINA.respuestaMin} minutos.</p>
      </div>
      <form
        className="self-center rounded-md border border-ink/15 bg-white p-5 shadow-sm"
        onSubmit={(e) => { e.preventDefault(); setErr(!entrar(clave.trim(), perfil)); }}
      >
        <label className="block text-sm font-medium">
          Perfil de demo
          <select className={campo} onChange={(e) => setPerfil(e.target.value)} value={perfil}>
            {PERFILES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-ink/60">{AYUDA_PERFIL[perfil]} Entrás como {ACTORES[perfil]}.</span>
        </label>
        <label className="mt-4 block text-sm font-medium">
          Clave de acceso
          <input autoComplete="off" className={campo} onChange={(e) => setClave(e.target.value)} type="password" value={clave} />
        </label>
        {err ? <p className="mt-2 text-sm text-alert" role="alert">La clave no es correcta. Probá de nuevo.</p> : null}
        <button className={`${btnPri} mt-4 w-full`} type="submit">Entrar</button>
        <p className="mt-4 rounded-md border border-mist bg-mist/20 px-3 py-2 text-xs font-medium text-ink">Acceso local, sin verificación de identidad. Los perfiles son de demostración y no son seguridad real del navegador.</p>
      </form>
    </main>
  );
}

function Interior({ children }: { children: ReactNode }) {
  const { listo, autenticado, error, salir, aviso, datos, perfil } = useRegistro();
  const ruta = usePathname();
  if (!listo) return <div className="flex-1" />;
  if (!autenticado) return <Acceso />;
  return (
    <>
      <header className="sticky top-0 z-20 bg-brand text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link className="font-display text-lg" href="/">Registro del equipo</Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs">Perfil: {perfil}</span>
            <button className="underline-offset-4 hover:underline" onClick={salir} type="button">Salir</button>
          </div>
        </div>
        <nav aria-label="Secciones" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 sm:px-5">
          {NAV.map((n) => {
            const activo = n.href === '/' ? ruta === '/' : ruta.startsWith(n.href);
            return (
              <Link className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${activo ? 'border-white font-semibold text-white' : 'border-transparent text-white/75 hover:text-white'}`} href={n.href} key={n.href}>{n.label}</Link>
            );
          })}
        </nav>
      </header>
      {error ? <div className="mx-auto w-full max-w-6xl px-4 pt-6"><Alerta>{error}</Alerta></div> : null}
      {datos ? children : null}
      <p className="mx-auto w-full max-w-6xl px-4 pb-6 text-xs text-ink/60 sm:px-6">Acceso local, sin verificación de identidad.</p>
      {aviso ? <div className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[92vw] rounded-md bg-ink px-4 py-2 text-sm text-paper shadow-lg" role="status">{aviso}</div> : null}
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
