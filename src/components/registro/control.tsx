'use client';

import { useState } from 'react';

import { Alerta, Modal, Pagina, btn, btnPeligro, btnPri, descargar } from './ui';
import { aCsv, conciliar, crearCopia, filtrar, validarCopia, type Datos } from '@/lib/registro/domain';
import { useRegistro } from '@/lib/registro/store';

export function Control() {
  const { datos, filtro, ahora, restaurar, restaurarPrueba, avisar } = useRegistro();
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
        <h2 className="border-b border-ink pb-2 font-display text-2xl">Conciliación</h2>
        <p className="mt-3 text-sm text-stone-600">Compara los contadores contra los registros fuente (propiedades, guardias e historial).</p>
        <button className={`${btnPri} mt-3`} onClick={() => setRec(conciliar(datos!, hoy))} type="button">Conciliar ahora</button>
        {rec ? (
          <div className="mt-4">
            <p className="text-sm">Fichas: <strong>{rec.fuente.fichas}</strong> · Propiedades en registros fuente: <strong>{rec.fuente.propiedades}</strong> · Suma de contadores: <strong>{rec.fuente.contadores}</strong> · {rec.comprobaciones} comprobaciones</p>
            {rec.diferencias.length === 0 ? <p className="mt-2 font-medium text-emerald-800">Todo cuadra: sin diferencias.</p> : (
              <table className="mt-3 w-full text-left text-sm">
                <thead className="border-b border-ink text-xs uppercase text-stone-600"><tr><th className="py-2 pr-3">Regla</th><th className="py-2 pr-3">Registro</th><th className="hidden py-2 pr-3 sm:table-cell">Esperado</th><th className="hidden py-2 sm:table-cell">Registrado</th></tr></thead>
                <tbody>
                  {rec.diferencias.map((d, i) => (
                    <tr className="border-b border-stone-300 align-top text-red-800" key={i}>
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
        <h2 className="border-b border-ink pb-2 font-display text-2xl">Exportar</h2>
        <p className="mt-3 text-sm text-stone-600">Filtro vigente del Equipo: {filtroTxt} — {lista.length} fichas.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btn} onClick={() => descargar('equipo.csv', aCsv(lista), 'text/csv;charset=utf-8')} type="button">Descargar CSV</button>
          <button className={btn} onClick={() => descargar(`copia-registro-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(crearCopia(datos!, new Date()), null, 2), 'application/json')} type="button">Descargar copia JSON</button>
        </div>
      </section>
      <section className="mt-12">
        <h2 className="border-b border-ink pb-2 font-display text-2xl">Restaurar una copia</h2>
        <p className="mt-3 text-sm text-stone-600">Se valida antes de restaurar; si algo falla no se cambia nada. El historial actual se conserva.</p>
        <input accept="application/json,.json" aria-label="Archivo de copia" className="mt-3 block text-sm" onChange={(e) => leer(e.target.files?.[0])} type="file" />
        {copia ? (
          copia.res.ok ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-emerald-800">«{copia.nombre}» es válida: {copia.res.datos.colaboradores.length} fichas{copia.res.migrada ? ' (se migrará de la versión 1 a la 2, conservando los ids)' : ''}.</p>
              <button className={btnPri} onClick={() => setConf('copia')} type="button">Restaurar esta copia</button>
            </div>
          ) : (
            <div className="mt-3"><Alerta>La copia no se puede restaurar y no se cambió nada:</Alerta>
              <ul className="mt-2 list-disc pl-5 text-sm text-red-800">{copia.res.errores.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
          )
        ) : null}
        {error ? <div className="mt-3"><Alerta>{error}</Alerta></div> : null}
      </section>
      <section className="mt-12">
        <h2 className="border-b border-ink pb-2 font-display text-2xl">Ajustes</h2>
        <p className="mt-3 text-sm text-stone-600">Vuelve a cargar las 8 fichas de ejemplo y las guardias de los 2 primeros sábados. El historial anterior se conserva.</p>
        <button className={`${btnPeligro} mt-3`} onClick={() => setConf('prueba')} type="button">Restaurar datos de prueba</button>
      </section>
      {conf ? (
        <Modal onClose={() => setConf(null)} titulo={conf === 'prueba' ? 'Restaurar datos de prueba' : 'Restaurar copia'}>
          <p>Esto reemplaza las fichas y guardias actuales. El historial se conserva. ¿Continuar?</p>
          <div className="mt-5 flex justify-end gap-2"><button className={btn} onClick={() => setConf(null)} type="button">Cancelar</button><button className={btnPeligro} onClick={confirmar} type="button">Sí, restaurar</button></div>
        </Modal>
      ) : null}
    </Pagina>
  );
}
