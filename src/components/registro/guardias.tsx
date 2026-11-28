'use client';

import { useState } from 'react';

import { Alerta, Pagina, campo } from './ui';
import { fmtFecha, proximosSabados } from '@/lib/registro/domain';
import { nuevoId, useRegistro } from '@/lib/registro/store';

export function Guardias() {
  const { datos, ejecutar, avisar, ahora, puede } = useRegistro();
  const [errores, setErrores] = useState<Record<string, string>>({});
  const fechas = proximosSabados(ahora(), 4);
  const elegibles = datos!.colaboradores.filter((c) => c.estado === 'Activo' && c.disponibleSabados);
  const sin = fechas.filter((f) => !datos!.guardias.find((g) => g.fecha === f)?.colaboradorId);
  function cambiar(fecha: string, valor: string) {
    const g = datos!.guardias.find((x) => x.fecha === fecha);
    const r = ejecutar('guardia', { fecha, colaboradorId: valor || null, versionEsperada: g?.version ?? 0 }, nuevoId());
    setErrores((p) => ({ ...p, [fecha]: r.ok ? '' : r.error }));
    if (r.ok) avisar(valor ? 'Guardia asignada.' : 'Guardia liberada.');
  }
  return (
    <Pagina bajada="Los próximos 4 sábados (la oficina abre de 9:00 a 16:00). Cada sábado lo cubre una sola persona, activa y disponible." titulo="Guardias de sábado">
      {sin.length ? <Alerta>Sin guardia: {sin.map(fmtFecha).join(', ')}.</Alerta> : null}
      <ul className="mt-6 divide-y divide-ink/15 border-y border-ink">
        {fechas.map((f) => {
          const g = datos!.guardias.find((x) => x.fecha === f);
          const col = datos!.colaboradores.find((c) => c.id === g?.colaboradorId);
          const invalida = col && !(col.estado === 'Activo' && col.disponibleSabados);
          return (
            <li className="grid gap-2 py-4 sm:grid-cols-[10rem_1fr] sm:items-center" key={f}>
              <p className="font-display text-2xl text-brand">{fmtFecha(f)}</p>
              <div>
                <select aria-label={`Guardia del ${fmtFecha(f)}`} className={campo} disabled={!puede('guardia')} onChange={(e) => cambiar(f, e.target.value)} value={g?.colaboradorId ?? ''}>
                  <option value="">— Sin guardia —</option>
                  {invalida ? <option value={col!.id}>{col!.nombre} (ya no disponible)</option> : null}
                  {elegibles.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                {!g?.colaboradorId ? <p className="mt-1 text-sm font-medium text-alert">Este sábado nadie confirmó la guardia.</p> : null}
                {invalida ? <p className="mt-1 text-sm font-medium text-alert">{col!.nombre} está en {col!.estado === 'Activo' ? 'no disponible para sábados' : col!.estado}: conviene reasignar.</p> : null}
                {errores[f] ? <p className="mt-1 text-sm text-alert" role="alert">{errores[f]}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Pagina>
  );
}
