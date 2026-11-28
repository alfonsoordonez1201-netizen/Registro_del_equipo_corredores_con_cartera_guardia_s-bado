'use client';

import { useRef, useState } from 'react';

import { Alerta, Campo, Modal, Pagina, btn, btnPeligro, btnPri, campo, descargar } from './ui';
import { COMUNAS, ESTADOS, ROLES, aCsv, diasHasta, filtrar, fmtFecha, hoyISO, type Colaborador } from '@/lib/registro/domain';
import { nuevoId, useRegistro } from '@/lib/registro/store';

type Dlg = null | { tipo: 'asignar' | 'liberar' | 'transferir' | 'borrar'; c: Colaborador } | { tipo: 'form'; c: Colaborador | null };

const estadoClase: Record<string, string> = {
  Activo: 'border-emerald-700 text-emerald-800',
  Licencia: 'border-amber-600 text-amber-800',
  Desvinculado: 'border-stone-400 text-stone-500',
};

export function EstadoBadge({ estado }: { estado: string }) {
  return <span className={`rounded-sm border px-1.5 py-0.5 text-xs font-medium ${estadoClase[estado]}`}>{estado}</span>;
}

export function Equipo() {
  const { datos, filtro, setFiltro, ahora } = useRegistro();
  const [dlg, setDlg] = useState<Dlg>(null);
  const lista = filtrar(datos!.colaboradores, filtro);
  const hoy = ahora();
  return (
    <Pagina
      acciones={<button className={btnPri} onClick={() => setDlg({ tipo: 'form', c: null })} type="button">Nueva ficha</button>}
      bajada="Carteras, certificaciones y disponibilidad de cada persona."
      titulo="Equipo"
    >
      <div className="grid gap-3 border-b border-stone-300 pb-5 sm:grid-cols-[1fr_14rem_auto]">
        <label className="text-sm font-medium">Buscar por nombre
          <input className={campo} onChange={(e) => setFiltro({ ...filtro, q: e.target.value })} placeholder="Ej.: Camila" type="search" value={filtro.q} />
        </label>
        <label className="text-sm font-medium">Rol
          <select className={campo} onChange={(e) => setFiltro({ ...filtro, rol: e.target.value })} value={filtro.rol}>
            <option value="">Todos los roles</option>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <button className={`${btn} self-end`} onClick={() => descargar('equipo.csv', aCsv(lista), 'text/csv;charset=utf-8')} type="button">Exportar CSV ({lista.length})</button>
      </div>
      {lista.length === 0 ? <p className="py-10 text-stone-600">Ninguna ficha coincide con el filtro.</p> : null}
      <ul className="mt-6 grid gap-5 md:grid-cols-2">
        {lista.map((c) => {
          const n = c.propiedades.length;
          const completa = n >= c.cupo;
          const dias = c.cert ? diasHasta(c.cert.vence, hoy) : null;
          return (
            <li className="flex flex-col border border-stone-300 bg-white/60 p-4" key={c.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl leading-tight">{c.nombre}</h2>
                  <p className="text-sm text-stone-600">{c.rol}</p>
                </div>
                <EstadoBadge estado={c.estado} />
              </div>
              <p className="mt-2 text-sm text-stone-600">{c.comunas.join(' · ')}</p>
              <div className="mt-3 flex items-baseline gap-3 border-t border-stone-300 pt-3">
                <span className="font-display text-3xl" data-testid="cartera">{n}/{c.cupo}</span>
                <span className="text-sm text-stone-600">asignadas / cupo</span>
                {c.disponibleSabados ? <span className="ml-auto text-xs text-stone-500">Disponible sábados</span> : null}
              </div>
              {c.cert ? (
                <p className={`mt-2 text-sm ${dias! < 0 ? 'font-medium text-red-700' : dias! <= 30 ? 'font-medium text-amber-800' : 'text-stone-600'}`}>
                  Certificación: {dias! < 0 ? `vencida el ${fmtFecha(c.cert.vence)}` : `vence el ${fmtFecha(c.cert.vence)}`}
                </p>
              ) : null}
              {c.notas ? <p className="mt-2 text-sm text-stone-500">{c.notas}</p> : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <button className={btn} disabled={c.estado !== 'Activo' || completa} onClick={() => setDlg({ tipo: 'asignar', c })} type="button">
                  {c.estado === 'Activo' && completa ? (c.cupo === 0 ? 'Sin cupo' : 'Cartera completa') : 'Asignar propiedad'}
                </button>
                <button className={btn} disabled={n === 0} onClick={() => setDlg({ tipo: 'liberar', c })} type="button">Liberar propiedad</button>
                <button className={btn} disabled={n === 0} onClick={() => setDlg({ tipo: 'transferir', c })} type="button">Transferir propiedad</button>
                <button className={btn} onClick={() => setDlg({ tipo: 'form', c })} type="button">Editar</button>
                <button className={btnPeligro} onClick={() => setDlg({ tipo: 'borrar', c })} type="button">Borrar</button>
              </div>
            </li>
          );
        })}
      </ul>
      {dlg?.tipo === 'form' ? <FormFicha c={dlg.c} cerrar={() => setDlg(null)} /> : null}
      {dlg && dlg.tipo !== 'form' ? <Accion cerrar={() => setDlg(null)} c={dlg.c} tipo={dlg.tipo} /> : null}
    </Pagina>
  );
}

function Accion({ tipo, c: c0, cerrar }: { tipo: 'asignar' | 'liberar' | 'transferir' | 'borrar'; c: Colaborador; cerrar: () => void }) {
  const { datos, ejecutar, avisar } = useRegistro();
  const idCmd = useRef(nuevoId());
  const c = datos!.colaboradores.find((x) => x.id === c0.id) ?? c0;
  const [prop, setProp] = useState(tipo === 'asignar' ? '' : c0.propiedades[c0.propiedades.length - 1]?.id ?? '');
  const [destino, setDestino] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [campoErr, setCampoErr] = useState<Record<string, string>>({});
  const destinos = datos!.colaboradores.filter((x) => x.id !== c.id && x.estado === 'Activo' && x.propiedades.length < x.cupo);
  const titulos = { asignar: 'Asignar propiedad', liberar: 'Liberar propiedad', transferir: 'Transferir propiedad', borrar: `Borrar a ${c.nombre}` };
  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const payload =
      tipo === 'transferir' ? { origenId: c.id, destinoId: destino, propiedadId: prop, versionEsperada: c0.version, motivo }
      : tipo === 'borrar' ? { id: c.id, versionEsperada: c0.version, motivo }
      : { id: c.id, propiedadId: prop || undefined, versionEsperada: c0.version, motivo };
    const comando = tipo === 'asignar' ? 'asignar' : tipo === 'liberar' ? 'liberar' : tipo;
    const r = ejecutar(comando, payload, idCmd.current);
    if (!r.ok) { setError(r.error); setCampoErr(r.campos ?? {}); return; }
    avisar(
      tipo === 'asignar' ? `Propiedad asignada a ${c.nombre}.` : tipo === 'liberar' ? `Propiedad liberada de ${c.nombre}.`
      : tipo === 'transferir' ? 'Propiedad transferida.' : `Se borró la ficha de ${c.nombre}.`,
    );
    cerrar();
  }
  return (
    <Modal onClose={cerrar} titulo={titulos[tipo]}>
      <form className="space-y-4" onSubmit={enviar}>
        {tipo === 'borrar' ? (
          <p>¿Seguro que quiere borrar la ficha de <strong>{c.nombre}</strong>? Saldrá del panel y de las guardias; sus antecedentes quedan en el historial.</p>
        ) : (
          <p className="text-sm text-stone-600">{c.nombre} · cartera {c.propiedades.length}/{c.cupo}</p>
        )}
        {tipo === 'asignar' ? (
          <Campo ayuda="Déjelo vacío para generar un id automático." error={campoErr.propiedadId} etiqueta="Id de la propiedad (opcional)">
            <input className={campo} onChange={(e) => setProp(e.target.value)} placeholder="P-1050" value={prop} />
          </Campo>
        ) : null}
        {tipo === 'liberar' || tipo === 'transferir' ? (
          <Campo etiqueta="Propiedad">
            <select className={campo} onChange={(e) => setProp(e.target.value)} value={prop}>
              {c0.propiedades.map((p) => <option key={p.id}>{p.id}</option>)}
            </select>
          </Campo>
        ) : null}
        {tipo === 'transferir' ? (
          <Campo etiqueta="Pasa a">
            <select className={campo} onChange={(e) => setDestino(e.target.value)} required value={destino}>
              <option value="">Elija a una persona activa con cupo…</option>
              {destinos.map((d) => <option key={d.id} value={d.id}>{d.nombre} ({d.propiedades.length}/{d.cupo})</option>)}
            </select>
          </Campo>
        ) : null}
        <Campo etiqueta="Motivo (opcional)"><input className={campo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} value={motivo} /></Campo>
        {error ? <Alerta>{error}</Alerta> : null}
        <div className="flex justify-end gap-2">
          <button className={btn} onClick={cerrar} type="button">Cancelar</button>
          {tipo === 'borrar' ? <button className={btnPeligro} type="submit">Sí, borrar a {c.nombre}</button> : <button className={btnPri} type="submit">Confirmar</button>}
        </div>
      </form>
    </Modal>
  );
}

function FormFicha({ c, cerrar }: { c: Colaborador | null; cerrar: () => void }) {
  const { datos, ejecutar, avisar } = useRegistro();
  const idCmd = useRef(nuevoId());
  const [f, setF] = useState({
    nombre: c?.nombre ?? '', rol: c?.rol ?? '', comunas: c?.comunas ?? ([] as string[]), cupo: String(c?.cupo ?? 8),
    asignadas: String(c?.propiedades.length ?? 0), cert: c?.cert?.vence ?? '', estado: c?.estado ?? 'Activo',
    disponibleSabados: c?.disponibleSabados ?? true, notas: c?.notas ?? '',
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const desvinculando = f.estado === 'Desvinculado' && c?.estado !== 'Desvinculado';

  function guardar() {
    const r = c
      ? ejecutar('editar', { id: c.id, versionEsperada: c.version, datos: f, motivo: 'Edición de ficha' }, idCmd.current)
      : ejecutar('crear', { datos: f, motivo: 'Alta de ficha' }, idCmd.current);
    if (!r.ok) { setConfirmar(false); setErrores(r.campos ?? {}); setError(r.error); return; }
    avisar(c ? `Ficha de ${f.nombre.trim()} actualizada.` : `Ficha de ${f.nombre.trim()} creada.`);
    cerrar();
  }
  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setErrores({});
    if (desvinculando) { setConfirmar(true); return; }
    guardar();
  }
  void datos;
  if (confirmar)
    return (
      <Modal onClose={() => setConfirmar(false)} titulo={`Desvincular a ${f.nombre.trim() || c?.nombre}`}>
        <p>Al pasar a <strong>Desvinculado</strong> su cartera quedará en 0 ({c?.propiedades.length ?? 0} propiedades liberadas) y se liberarán sus guardias futuras.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className={btn} onClick={() => setConfirmar(false)} type="button">Volver</button>
          <button className={btnPeligro} onClick={guardar} type="button">Sí, desvincular</button>
        </div>
      </Modal>
    );
  return (
    <Modal onClose={cerrar} titulo={c ? `Editar a ${c.nombre}` : 'Nueva ficha'}>
      <form className="space-y-4" noValidate onSubmit={enviar}>
        <Campo error={errores.nombre} etiqueta="Nombre"><input className={campo} onChange={(e) => set('nombre', e.target.value)} value={f.nombre} /></Campo>
        <Campo error={errores.rol} etiqueta="Rol">
          <select className={campo} onChange={(e) => set('rol', e.target.value)} value={f.rol}>
            <option value="">Elija un rol…</option>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Campo>
        <fieldset>
          <legend className="text-sm font-medium">Comunas</legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {COMUNAS.map((m) => (
              <label className="flex items-center gap-1.5 text-sm" key={m}>
                <input checked={f.comunas.includes(m)} onChange={(e) => set('comunas', e.target.checked ? [...f.comunas, m] : f.comunas.filter((x) => x !== m))} type="checkbox" />
                {m}
              </label>
            ))}
          </div>
          {errores.comunas ? <span className="mt-1 block text-xs text-red-700" role="alert">{errores.comunas}</span> : null}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Campo error={errores.cupo} etiqueta="Cupo (0-25)"><input className={campo} inputMode="numeric" onChange={(e) => set('cupo', e.target.value)} value={f.cupo} /></Campo>
          <Campo error={errores.asignadas} etiqueta="Asignadas"><input className={campo} inputMode="numeric" onChange={(e) => set('asignadas', e.target.value)} value={f.asignadas} /></Campo>
        </div>
        <Campo ayuda={f.rol === 'Corredor/a' ? 'Obligatoria para corredores.' : 'Opcional para este rol.'} error={errores.cert} etiqueta="Certificación vence">
          <input className={campo} onChange={(e) => set('cert', e.target.value)} type="date" value={f.cert} />
        </Campo>
        <Campo error={errores.estado} etiqueta="Estado">
          <select className={campo} onChange={(e) => set('estado', e.target.value)} value={f.estado}>{ESTADOS.map((s) => <option key={s}>{s}</option>)}</select>
        </Campo>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input checked={f.disponibleSabados} onChange={(e) => set('disponibleSabados', e.target.checked)} type="checkbox" /> Disponible para sábados
        </label>
        <Campo ayuda={`${f.notas.length}/200`} error={errores.notas} etiqueta="Notas"><textarea className={`${campo} py-2`} onChange={(e) => set('notas', e.target.value)} rows={3} value={f.notas} /></Campo>
        {error && !Object.keys(errores).length ? <Alerta>{error}</Alerta> : null}
        <div className="flex justify-end gap-2">
          <button className={btn} onClick={cerrar} type="button">Cancelar</button>
          <button className={btnPri} type="submit">Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
void hoyISO;
