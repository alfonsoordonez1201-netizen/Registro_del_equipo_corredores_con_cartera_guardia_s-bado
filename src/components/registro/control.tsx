'use client';

import { useState } from 'react';

import { Alerta, Modal, Pagina, btn, btnPeligro, btnPri, campo, descargar } from './ui';
import { PLAZO, aCsv, conciliar, crearCopia, entregaDesde, filtrar, fmtFecha, validarCopia, type Datos } from '@/lib/registro/domain';
import { useRegistro } from '@/lib/registro/store';

export function Control() {
  const { datos, filtro, ahora, restaurar, restaurarPrueba, avisar, puede } = useRegistro();
  const [asig, setAsig] = useState(PLAZO.asignacionPrevista);
  const [rec, setRec] = useState<ReturnType<typeof conciliar> | null>(null);
  const [copia, setCopia] = useState<{ nombre: string; res: ReturnType<typeof validarCopia> } | null>(null);
  const [error, setError] = useState('');
  const [conf, setConf] = useState<null | 'prueba' | 'copia'>(null);
  const lista = filtrar(datos!.colaboradores, filtro);
  const filtroTxt = [filtro.q && `nombre «${filtro.q}»`, filtro.rol && `rol ${filtro.rol}`].filter(Boolean).join(', ') || 'sin filtro (todas las fichas)';
  const hoy = ahora();
  async function leer(f: File | undefined) {
    if (!f) return;
    setError('');
    setCopia({ nombre: f.name, res: validarCopia(await f.text()) });
  }
  function confirmar() {
    const r = conf === 'prueba' ? restaurarPrueba() : copia?.res.ok ? restaurar(copia.res.datos as Datos, 'Restauración de copia JSON') : { ok: false as const, error: 'No hay copia válida.' };
    if (!r.ok) { setError(r.error); setConf(null); return; }
    avisar(conf === 'prueba' ? 'Datos de prueba restaurados.' : 'Copia restaurada.');
    setConf(null); setCopia(null); setRec(null);
  }
  return (
    <Pagina bajada="Conciliación de contadores, exportaciones y copia de seguridad." titulo="Control y exportación">
      <section>
        <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Conciliación</h2>
        <p className="mt-3 text-sm text-ink/70">Reconstruye la cartera de cada ficha desde sus eventos y la compara con las propiedades registradas, el resumen del panel y la exportación CSV. Si algo no coincide, se muestra tal cual.</p>
        <button className={`${btnPri} mt-3`} onClick={() => setRec(conciliar(datos!, hoy))} type="button">Conciliar ahora</button>
        {rec ? (
          <div className="mt-4">
            <p className="text-sm">{rec.fichas} fichas · {rec.comprobaciones} comprobaciones</p>
            <table className="mt-2 w-full max-w-md text-left text-sm">
              <tbody>{rec.totales.map((t) => <tr className="border-b border-ink/15" key={t.nombre}><td className="py-1.5 pr-3">{t.nombre}</td><td className="py-1.5 text-right font-medium">{rec.fichas === 0 ? 'Sin datos' : t.valor}</td></tr>)}</tbody>
            </table>
            {rec.diferencias.length === 0 ? <p className="mt-3 font-medium text-brand">Todo cuadra: sin diferencias.</p> : (
              <table className="mt-3 w-full text-left text-sm">
                <thead className="border-b border-ink text-xs uppercase text-ink/70"><tr><th className="py-2 pr-3">Regla</th><th className="py-2 pr-3">Registro</th><th className="hidden py-2 pr-3 sm:table-cell">Esperado</th><th className="hidden py-2 sm:table-cell">Registrado</th></tr></thead>
                <tbody>
                  {rec.diferencias.map((d, i) => (
                    <tr className="border-b border-ink/15 align-top text-alert" key={i}>
                      <td className="py-2 pr-3">{d.regla}<span className="block text-xs sm:hidden">Esperado {d.esperado} · registrado {d.registrado}</span></td>
                      <td className="py-2 pr-3">{d.registro}</td>
                      <td className="hidden py-2 pr-3 sm:table-cell">{d.esperado}</td>
                      <td className="hidden py-2 sm:table-cell">{d.registrado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : null}
      </section>
      <section className="mt-12">
        <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Exportar</h2>
        <p className="mt-3 text-sm text-ink/70">Filtro vigente del Equipo: {filtroTxt} — {lista.length} fichas.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btn} onClick={() => descargar('equipo.csv', aCsv(lista), 'text/csv;charset=utf-8')} type="button">Descargar CSV</button>
          <button className={btn} onClick={() => descargar(`copia-registro-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(crearCopia(datos!, new Date()), null, 2), 'application/json')} type="button">Descargar copia JSON</button>
        </div>
      </section>
      <section className="mt-12">
        <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Restaurar una copia</h2>
        <p className="mt-3 text-sm text-ink/70">Se valida antes de restaurar; si algo falla no se cambia nada. El historial actual se conserva.</p>
        <input accept="application/json,.json" aria-label="Archivo de copia" className="mt-3 block text-sm" onChange={(e) => leer(e.target.files?.[0])} type="file" />
        {copia ? (
          copia.res.ok ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-brand">«{copia.nombre}» es válida: {copia.res.datos.colaboradores.length} fichas{copia.res.migrada ? ' (se migrará del formato 1 al 2, conservando ids y cantidades)' : ''}.</p>
              <button className={btnPri} disabled={!puede('restaurar')} onClick={() => setConf('copia')} type="button">{puede('restaurar') ? 'Restaurar esta copia' : 'Restaurar (solo Operación)'}</button>
            </div>
          ) : (
            <div className="mt-3"><Alerta>La copia no se puede restaurar y no se cambió nada:</Alerta>
              <ul className="mt-2 list-disc pl-5 text-sm text-alert">{copia.res.errores.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
          )
        ) : null}
        {error ? <div className="mt-3"><Alerta>{error}</Alerta></div> : null}
      </section>
      <section className="mt-12">
        <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Datos de prueba</h2>
        <p className="mt-3 text-sm text-ink/70">Vuelve a cargar las 8 fichas de ejemplo, las guardias de los 2 primeros sábados, los 6 comandos y las 2 propuestas de ejemplo. El historial anterior se conserva.</p>
        <button className={`${btnPeligro} mt-3`} disabled={!puede('restaurar')} onClick={() => setConf('prueba')} type="button">Restaurar datos de prueba</button>
        {!puede('restaurar') ? <p className="mt-2 text-xs text-ink/60">Solo el perfil Operación restaura datos.</p> : null}
      </section>
      <section className="mt-12">
        <h2 className="border-b-2 border-brand pb-2 font-display text-xl text-brand">Plazo del encargo</h2>
        <p className="mt-3 text-sm text-ink/70">21 días corridos desde la asignación real (el día 0); vence al terminar el día 21. Cierre de postulaciones: {fmtFecha(PLAZO.cierre)}. Previsión: asignar el {fmtFecha(PLAZO.asignacionPrevista)} y entregar el {fmtFecha(PLAZO.entregaPrevista)}. La fecha de publicación no inicia el plazo.</p>
        <label className="mt-3 block max-w-xs text-sm font-medium">Asignación real
          <input className={campo} onChange={(e) => setAsig(e.target.value)} type="date" value={asig} />
        </label>
        <p className="mt-2 text-sm">{entregaDesde(asig) ? <>Entrega: <strong>{fmtFecha(entregaDesde(asig)!)}</strong> (asignación + 21 días).</> : 'Elegí una fecha de asignación válida.'}</p>
      </section>
      {conf ? (
        <Modal onClose={() => setConf(null)} titulo={conf === 'prueba' ? 'Restaurar datos de prueba' : 'Restaurar copia'}>
          <p>Esto reemplaza las fichas, guardias y propuestas actuales. El historial se conserva y solo se toca esta aplicación. ¿Seguimos?</p>
          <div className="mt-5 flex justify-end gap-2"><button className={btn} onClick={() => setConf(null)} type="button">Cancelar</button><button className={btnPeligro} onClick={confirmar} type="button">Sí, restaurar</button></div>
        </Modal>
      ) : null}
    </Pagina>
  );
}
