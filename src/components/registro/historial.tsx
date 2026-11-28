'use client';

import { useMemo, useRef, useState } from 'react';

import { Alerta, Campo, Modal, Pagina, btn, btnPri, campo } from './ui';
import type { Evento } from '@/lib/registro/domain';
import { nuevoId, useRegistro } from '@/lib/registro/store';

export function Historial() {
  const { datos, ejecutar, avisar, puede } = useRegistro();
  const [registro, setRegistro] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [max, setMax] = useState(50);
  const [corr, setCorr] = useState<Evento | null>(null);
  const registros = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of datos!.eventos) m.set(e.registroId, e.registroNombre);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }, [datos]);
  const filas = useMemo(
    () => datos!.eventos.filter((e) => (!registro || e.registroId === registro) && (!desde || e.fecha.slice(0, 10) >= desde) && (!hasta || e.fecha.slice(0, 10) <= hasta)).reverse(),
    [datos, registro, desde, hasta],
  );
  const comandos = useMemo(() => Object.entries(datos!.comandos).sort((a, b) => b[1].fecha.localeCompare(a[1].fecha)), [datos]);
  const fmt = (iso: string) => new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <Pagina bajada="Antecedentes inmutables: nada se borra ni se reescribe. Las correcciones las agrega un Revisor como ajustes vinculados." titulo="Historial">
      <div className="grid gap-3 border-b border-ink/15 pb-5 sm:grid-cols-3">
        <label className="text-sm font-medium">Registro
          <select className={campo} onChange={(e) => { setRegistro(e.target.value); setMax(50); }} value={registro}>
            <option value="">Todos los registros</option>
            {registros.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Desde<input className={campo} onChange={(e) => setDesde(e.target.value)} type="date" value={desde} /></label>
        <label className="text-sm font-medium">Hasta<input className={campo} onChange={(e) => setHasta(e.target.value)} type="date" value={hasta} /></label>
      </div>
      <p className="mt-3 text-sm text-ink/70">{filas.length} {filas.length === 1 ? 'evento' : 'eventos'}</p>
      {filas.length === 0 ? <p className="py-8 text-ink/70">No hay eventos en ese registro y período.</p> : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-0 border-collapse text-left text-sm">
            <thead className="border-b border-ink text-xs uppercase tracking-wide text-ink/70">
              <tr>
                <th className="py-2 pr-3">Evento</th>
                <th className="hidden py-2 pr-3 md:table-cell">Comando</th>
                <th className="hidden py-2 pr-3 lg:table-cell">Perfil</th>
                <th className="hidden py-2 pr-3 sm:table-cell">Motivo</th>
                <th className="hidden py-2 pr-3 sm:table-cell">Versión</th>
                <th className="py-2">Efecto</th>
              </tr>
            </thead>
            <tbody>
              {filas.slice(0, max).map((e) => (
                <tr className="border-b border-ink/15 align-top" key={e.idEvento}>
                  <td className="py-3 pr-3">
                    <span className="font-medium">{e.idEvento}</span>
                    <span className="block text-xs text-ink/70">{fmt(e.fecha)}</span>
                    <span className="block text-xs text-ink/70">{e.registroNombre}</span>
                    <span className="block text-xs text-ink/60 sm:hidden">v{e.versionPrev}→v{e.versionNueva} · {e.motivo}</span>
                  </td>
                  <td className="hidden py-3 pr-3 text-xs text-ink/70 md:table-cell">{e.idComando.slice(0, 18)}</td>
                  <td className="hidden py-3 pr-3 text-xs lg:table-cell">{e.perfil}</td>
                  <td className="hidden py-3 pr-3 sm:table-cell">{e.motivo}</td>
                  <td className="hidden whitespace-nowrap py-3 pr-3 sm:table-cell">v{e.versionPrev} → v{e.versionNueva}</td>
                  <td className="py-3">
                    <span className="mr-1 rounded-sm border border-ink/30 px-1 text-xs">{e.tipo}</span>{e.efecto}
                    {e.vinculadoA ? <span className="block text-xs text-ink/60">Vinculado a {e.vinculadoA}</span> : null}
                    {puede('corregir') && e.tipo !== 'ajuste' && e.registroId !== 'sistema' ? <button className="mt-1 block text-xs underline underline-offset-2" onClick={() => setCorr(e)} type="button">Corregir con ajuste</button> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="mt-12">
        <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Comandos registrados</h2>
        <p className="mt-3 text-sm text-ink/70">Cada acción llega como un comando con su id. Los rechazados quedan acá aunque no generen un evento.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-ink text-xs uppercase tracking-wide text-ink/70"><tr><th className="py-2 pr-3">Comando</th><th className="hidden py-2 pr-3 sm:table-cell">Actor</th><th className="hidden py-2 pr-3 sm:table-cell">Rev. esperada</th><th className="py-2">Estado</th></tr></thead>
            <tbody>
              {comandos.slice(0, 30).map(([id, c]) => (
                <tr className="border-b border-ink/15 align-top" key={id}>
                  <td className="py-2 pr-3"><span className="font-medium">{id.slice(0, 24)}</span><span className="block text-xs text-ink/60">{c.tipo} · {c.entidad} · {fmt(c.fecha)}</span></td>
                  <td className="hidden py-2 pr-3 text-xs sm:table-cell">{c.actor || '—'}</td>
                  <td className="hidden py-2 pr-3 sm:table-cell">{c.revisionEsperada}{c.revisionResultante ? ` → ${c.revisionResultante}` : ''}</td>
                  <td className="py-2">{c.estado === 'rechazado' ? <span className="text-alert">Rechazado{c.motivoRechazo ? `: ${c.motivoRechazo}` : ''}</span> : 'Aplicado'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {filas.length > max ? <button className={`${btn} mt-4`} onClick={() => setMax(max + 50)} type="button">Mostrar más</button> : null}
      {corr ? <Correccion e={corr} cerrar={() => setCorr(null)} ejecutar={ejecutar} avisar={avisar} /> : null}
    </Pagina>
  );
}

function Correccion({ e, cerrar, ejecutar, avisar }: { e: Evento; cerrar: () => void; ejecutar: ReturnType<typeof useRegistro>['ejecutar']; avisar: (t: string) => void }) {
  const id = useRef(nuevoId());
  const [texto, setTexto] = useState('');
  const [err, setErr] = useState('');
  return (
    <Modal onClose={cerrar} titulo={`Corregir ${e.idEvento}`}>
      <form className="space-y-4" onSubmit={(ev) => {
        ev.preventDefault();
        const r = ejecutar('corregir', { idEvento: e.idEvento, texto }, id.current);
        if (!r.ok) { setErr(r.error); return; }
        avisar('Ajuste registrado; el evento original no se modificó.');
        cerrar();
      }}>
        <p className="text-sm text-ink/70">{e.efecto}</p>
        <Campo etiqueta="Qué se corrige"><textarea className={`${campo} py-2`} maxLength={200} onChange={(x) => setTexto(x.target.value)} rows={3} value={texto} /></Campo>
        {err ? <Alerta>{err}</Alerta> : null}
        <div className="flex justify-end gap-2"><button className={btn} onClick={cerrar} type="button">Cancelar</button><button className={btnPri} type="submit">Registrar ajuste</button></div>
      </form>
    </Modal>
  );
}
