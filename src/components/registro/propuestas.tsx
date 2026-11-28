'use client';

import { useRef, useState } from 'react';

import { Alerta, Campo, Modal, Pagina, btn, btnPri, campo } from './ui';
import { describirCambios, type Propuesta } from '@/lib/registro/domain';
import { nuevoId, useRegistro } from '@/lib/registro/store';

const ETIQUETA = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' } as const;

export function Propuestas() {
  const { datos, puede } = useRegistro();
  const [dec, setDec] = useState<null | { p: Propuesta; decision: 'aprobar' | 'rechazar' }>(null);
  const lista = [...datos!.propuestas].sort((a, b) => (a.estado === 'pendiente' ? 0 : 1) - (b.estado === 'pendiente' ? 0 : 1) || b.creadaEn.localeCompare(a.creadaEn));
  const fmt = (iso: string) => new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <Pagina bajada="Operación propone cambios en las fichas; un Revisor los aprueba o los rechaza. Nadie decide una propuesta que creó." titulo="Propuestas">
      {lista.length === 0 ? <p className="py-8 text-ink/70">Todavía no hay propuestas. Se crean desde Equipo, con «Proponer cambio».</p> : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {lista.map((p) => {
          const actual = datos!.colaboradores.find((c) => c.id === p.registroId);
          const vieja = p.estado === 'pendiente' && actual && actual.version !== p.versionPartida;
          return (
            <li className="rounded-md border border-ink/15 border-t-4 border-t-brand bg-white p-4 shadow-sm" key={p.id}>
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="font-display text-lg">{p.registroNombre}</h2><p className="text-xs text-ink/60">{p.id} · parte de la versión {p.versionPartida}</p></div>
                <span className={`rounded-md border px-1.5 py-0.5 text-xs font-medium ${p.estado === 'pendiente' ? 'border-brand text-brand' : p.estado === 'rechazada' ? 'border-alert text-alert' : 'border-ink/30'}`}>{ETIQUETA[p.estado]}</span>
              </div>
              <p className="mt-3 text-sm"><strong>Cambios:</strong> {describirCambios(p.cambios)}</p>
              <p className="mt-1 text-sm text-ink/70">Motivo: {p.motivo}</p>
              <p className="mt-2 text-xs text-ink/60">Creó {p.creador} · {fmt(p.creadaEn)}</p>
              {p.decisor ? <p className="text-xs text-ink/60">Decidió {p.decisor} · {p.decididaEn ? fmt(p.decididaEn) : ''}{p.motivoDecision ? ` · ${p.motivoDecision}` : ''}</p> : null}
              {vieja ? <p className="mt-2 text-sm text-alert">La ficha ya está en la versión {actual!.version}: esta propuesta quedó desactualizada. Solo se puede rechazar.</p> : null}
              {p.estado === 'pendiente' && puede('decidir') ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btnPri} disabled={!!vieja} onClick={() => setDec({ p, decision: 'aprobar' })} type="button">Aprobar</button>
                  <button className={btn} onClick={() => setDec({ p, decision: 'rechazar' })} type="button">Rechazar</button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!puede('decidir') ? <p className="mt-6 text-sm text-ink/60">Con este perfil solo se consulta: decide el perfil Revisor.</p> : null}
      {dec ? <Decidir cerrar={() => setDec(null)} d={dec} /> : null}
    </Pagina>
  );
}

function Decidir({ d, cerrar }: { d: { p: Propuesta; decision: 'aprobar' | 'rechazar' }; cerrar: () => void }) {
  const { ejecutar, avisar } = useRegistro();
  const id = useRef(nuevoId());
  const [motivo, setMotivo] = useState('');
  const [err, setErr] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  return (
    <Modal onClose={cerrar} titulo={`${d.decision === 'aprobar' ? 'Aprobar' : 'Rechazar'} ${d.p.id}`}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const r = ejecutar('decidir', { propuestaId: d.p.id, decision: d.decision, motivo }, id.current);
        if (!r.ok) { setErr(r.error); setCampos(r.campos ?? {}); return; }
        avisar(d.decision === 'aprobar' ? 'Propuesta aprobada y aplicada a la ficha.' : 'Propuesta rechazada.');
        cerrar();
      }}>
        <p className="text-sm text-ink/70">{d.p.registroNombre}: {describirCambios(d.p.cambios)}</p>
        <Campo error={campos.motivo} etiqueta={d.decision === 'aprobar' ? 'Comentario (opcional)' : 'Motivo del rechazo'}>
          <input className={campo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} value={motivo} />
        </Campo>
        {err ? <Alerta>{err}</Alerta> : null}
        <div className="flex justify-end gap-2"><button className={btn} onClick={cerrar} type="button">Cancelar</button><button className={btnPri} type="submit">Confirmar</button></div>
      </form>
    </Modal>
  );
}
