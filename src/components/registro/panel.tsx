'use client';

import Link from 'next/link';

import { Pagina } from './ui';
import { fmtFecha, resumenPanel } from '@/lib/registro/domain';
import { useRegistro } from '@/lib/registro/store';

function Dato({ valor, etiqueta, nota }: { valor: string | number; etiqueta: string; nota?: string }) {
  return (
    <div className="border-t border-ink pt-3">
      <p className="font-display text-5xl leading-none">{valor}</p>
      <p className="mt-2 text-sm font-medium">{etiqueta}</p>
      {nota ? <p className="text-xs text-stone-500">{nota}</p> : null}
    </div>
  );
}

export function Panel() {
  const { datos, ahora } = useRegistro();
  const r = resumenPanel(datos!, ahora());
  return (
    <Pagina bajada="Un vistazo al estado del equipo hoy." titulo="Panel">
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 lg:grid-cols-6">
        <Dato etiqueta="Activos" valor={r.activos} />
        <Dato etiqueta="Con licencia" valor={r.licencia} />
        <Dato etiqueta="Desvinculados" valor={r.desvinculados} />
        <Dato etiqueta="Propiedades asignadas" valor={r.asignadas} />
        <Dato etiqueta="Carteras completas" valor={r.completas} />
        <Dato etiqueta="Ocupación de cupos" nota={r.ocupacion === null ? 'Sin datos de cupo' : 'de personas activas'} valor={r.ocupacion === null ? '—' : `${r.ocupacion}%`} />
      </div>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <section>
          <h2 className="border-b border-ink pb-2 font-display text-2xl">Certificaciones que vencen en 30 días o menos</h2>
          {r.certs.length === 0 ? <p className="mt-4 text-stone-600">Ninguna certificación vence pronto.</p> : (
            <ul className="divide-y divide-stone-300">
              {r.certs.map(({ c, dias }) => (
                <li className={`flex items-baseline justify-between gap-3 py-3 ${dias < 0 ? 'text-red-700' : ''}`} key={c.id}>
                  <span><span className="font-medium">{c.nombre}</span> <span className="text-sm opacity-80">· {c.rol}</span></span>
                  <span className="text-right text-sm">
                    {dias < 0 ? <strong>Vencida hace {-dias} {dias === -1 ? 'día' : 'días'}</strong> : dias === 0 ? <strong>Vence hoy</strong> : `Vence en ${dias} días`}
                    <span className="block text-xs opacity-80">{fmtFecha(c.cert!.vence)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="border-b border-ink pb-2 font-display text-2xl">Guardia del próximo sábado</h2>
          <p className="mt-4 text-sm text-stone-600">{fmtFecha(r.sabado)}</p>
          {r.guardiaProxima ? <p className="font-display text-4xl">{r.guardiaProxima}</p> : <p className="mt-1 font-medium text-red-700">Sin guardia asignada</p>}
          <Link className="mt-4 inline-block text-sm underline underline-offset-4" href="/guardias">Ver y asignar guardias</Link>
        </section>
      </div>
    </Pagina>
  );
}
