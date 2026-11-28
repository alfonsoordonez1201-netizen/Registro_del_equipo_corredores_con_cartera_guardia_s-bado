'use client';

import Link from 'next/link';

import { Pagina } from './ui';
import { fmtFecha, resumenPanel } from '@/lib/registro/domain';
import { useRegistro } from '@/lib/registro/store';

function Dato({ valor, etiqueta, nota }: { valor: string | number; etiqueta: string; nota?: string }) {
  return (
    <div className="rounded-md border border-ink/15 border-t-4 border-t-brand bg-white p-4 shadow-sm">
      <p className={`font-display leading-none text-brand ${typeof valor === 'string' ? 'text-3xl' : 'text-5xl'}`}>{valor}</p>
      <p className="mt-2 text-sm font-medium">{etiqueta}</p>
      {nota ? <p className="text-xs text-ink/60">{nota}</p> : null}
    </div>
  );
}

export function Panel() {
  const { datos, ahora } = useRegistro();
  const r = resumenPanel(datos!, ahora());
  return (
    <Pagina bajada="Un vistazo al estado del equipo hoy." titulo="Panel">
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        <Dato etiqueta="Activos" valor={r.activos} />
        <Dato etiqueta="Con licencia" valor={r.licencia} />
        <Dato etiqueta="Desvinculados" valor={r.desvinculados} />
        <Dato etiqueta="Propiedades asignadas" valor={r.asignadas} />
        <Dato etiqueta="Carteras completas" valor={r.completas} />
        <Dato etiqueta="Propuestas pendientes" nota="Las decide un Revisor" valor={r.pendientes} />
        <Dato etiqueta="Ocupación de cupos" nota={r.ocupacion === null ? 'Nadie activo lleva cartera' : 'de personas activas'} valor={r.ocupacion === null ? 'Sin datos' : `${r.ocupacion}%`} />
      </div>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <section>
          <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Certificaciones que vencen en 30 días o menos</h2>
          {r.certs.length === 0 ? <p className="mt-4 text-ink/70">Ninguna certificación vence pronto.</p> : (
            <ul className="divide-y divide-ink/15">
              {r.certs.map(({ c, dias }) => (
                <li className={`flex items-baseline justify-between gap-3 py-3 ${dias < 0 ? 'text-alert' : ''}`} key={c.id}>
                  <span><span className="font-medium">{c.nombre}</span> <span className="text-sm opacity-80">· {c.rol}</span></span>
                  <span className="text-right text-sm">
                    {dias < 0 ? <strong>Vencida hace {-dias} {dias === -1 ? 'día' : 'días'}</strong> : dias === 0 ? <strong className="rounded-md bg-accent px-1.5 py-0.5 text-ink">Vence hoy</strong> : <span className="rounded-md bg-accent px-1.5 py-0.5 text-ink">Vence en {dias} días</span>}
                    <span className="block text-xs opacity-80">{fmtFecha(c.cert!.vence)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Guardia del próximo sábado</h2>
          <p className="mt-4 text-sm text-ink/70">{fmtFecha(r.sabado)}</p>
          {r.guardiaProxima ? <p className="font-display text-4xl">{r.guardiaProxima}</p> : <p className="mt-1 font-medium text-alert">Nadie confirmó la guardia</p>}
          <Link className="mt-4 inline-block text-sm underline underline-offset-4" href="/guardias">Ver y armar guardias</Link>
        </section>
      </div>
    </Pagina>
  );
}
