// Dominio puro del registro del equipo: sin React ni almacenamiento, para poder probarlo con reloj fijo.
//
// Modelo (ver README):
//  - Dato editable: Colaborador (ficha), Guardia, Propuesta (mientras está pendiente).
//  - Cálculo derivado: cartera = propiedades.length, ocupación, vencimientos, conciliación. No se guardan contadores.
//  - Instantánea histórica: Evento (inmutable), ComandoReg (inmutable), `base` (cartera previa al primer evento).

export const ROLES = ['Corredor/a', 'Asistente de arriendos', 'Captador/a', 'Fotógrafo/a externo/a'] as const;
export const COMUNAS = ['Ñuñoa', 'Providencia', 'La Reina', 'Macul', 'Santiago Centro'] as const;
export const ESTADOS = ['Activo', 'Licencia', 'Desvinculado'] as const;
export type Estado = (typeof ESTADOS)[number];

/** Perfiles locales de demostración: no son autenticación ni seguridad real del navegador. */
export const PERFILES = ['Operación', 'Revisor', 'Auditor'] as const;
export const ACTORES: Record<string, string> = {
  Operación: 'Lucía Paz (demo)',
  Revisor: 'Sergio Mora (demo)',
  Auditor: 'Ana Ríos (demo)',
};
/** Qué comandos acepta el motor para cada perfil (además de ocultar botones en pantalla). */
export const PERMISOS: Record<string, readonly string[]> = {
  Operación: ['crear', 'editar', 'asignar', 'liberar', 'transferir', 'borrar', 'guardia', 'proponer', 'restaurar'],
  Revisor: ['proponer', 'decidir', 'corregir'],
  Auditor: [],
};
export const puede = (perfil: string, tipo: string) => !!PERMISOS[perfil]?.includes(tipo);

/** Horario de la oficina y compromiso de respuesta (informativo). */
export const OFICINA = { semana: '9:00 a 19:00', sabado: '9:00 a 16:00', respuestaMin: 60 };
/** Plazo del encargo: 21 días corridos desde la asignación efectiva (día 0). */
export const PLAZO = { dias: 21, cierre: '2026-12-05', asignacionPrevista: '2026-12-06', entregaPrevista: '2026-12-27' };

export const FORMATO = 'registro-equipo';
export const VERSION_DATOS = 2;

export interface Colaborador {
  id: string;
  nombre: string;
  rol: string;
  comunas: string[];
  cupo: number;
  /** Registro fuente de la cartera: la cantidad asignada es siempre propiedades.length. */
  propiedades: { id: string }[];
  cert: { vence: string } | null;
  estado: Estado;
  disponibleSabados: boolean;
  notas: string;
  version: number;
}
export interface Guardia { fecha: string; colaboradorId: string | null; version: number }
export interface Evento {
  idEvento: string;
  idComando: string;
  fecha: string;
  perfil: string;
  motivo: string;
  versionPrev: number;
  versionNueva: number;
  registroId: string;
  registroNombre: string;
  tipo: string;
  efecto: string;
  /** Efecto numérico sobre la cartera del registro (+1, -1…); la conciliación lo suma. */
  delta?: number;
  vinculadoA?: string;
}
export interface ComandoReg {
  hash: string;
  fecha: string;
  tipo: string;
  entidad: string;
  actor: string;
  revisionEsperada: number;
  estado: 'aplicado' | 'rechazado';
  datos: unknown;
  revisionResultante?: number;
  motivoRechazo?: string;
}
export interface Propuesta {
  id: string;
  registroId: string;
  registroNombre: string;
  versionPartida: number;
  cambios: Record<string, unknown>;
  motivo: string;
  creador: string;
  perfilCreador: string;
  creadaEn: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  decisor: string | null;
  decididaEn: string | null;
  motivoDecision: string;
}
export interface Datos {
  schemaVersion: 2;
  revision: number;
  seq: number;
  colaboradores: Colaborador[];
  guardias: Guardia[];
  eventos: Evento[];
  comandos: Record<string, ComandoReg>;
  propuestas: Propuesta[];
  /** Instantánea histórica: cartera de cada ficha antes de los eventos guardados. */
  base: Record<string, number>;
}
export interface Ctx { now: Date; perfil: string; actor?: string }
export interface Comando { idComando: string; tipo: string; payload: any; revisionEsperada?: number }
export type Resultado =
  | { ok: true; state: Datos; duplicado: boolean; eventos: Evento[] }
  | { ok: false; state: Datos; error: string; campos?: Record<string, string> };

export class Fallo extends Error {
  campos?: Record<string, string>;
  constructor(m: string, campos?: Record<string, string>) { super(m); this.campos = campos; }
}
export const cartera = (c: Colaborador) => c.propiedades.length;
const actorDe = (ctx: Ctx) => ctx.actor ?? ACTORES[ctx.perfil] ?? ctx.perfil;

// ---------- fechas (cadenas AAAA-MM-DD, hora local del reloj recibido) ----------
const p2 = (n: number) => String(n).padStart(2, '0');
export const hoyISO = (now: Date) => `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
const utc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const fechaValida = (s: unknown): s is string => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(utc(s));
  return d.toISOString().slice(0, 10) === s;
};
export const sumarDias = (iso: string, n: number) => new Date(utc(iso) + n * 86400000).toISOString().slice(0, 10);
export const diasHasta = (iso: string, now: Date) => Math.round((utc(iso) - utc(hoyISO(now))) / 86400000);
export function proximosSabados(now: Date, n = 4): string[] {
  let d = hoyISO(now);
  while (new Date(utc(d)).getUTCDay() !== 6) d = sumarDias(d, 1);
  return Array.from({ length: n }, (_, i) => sumarDias(d, 7 * i));
}
export const fmtFecha = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
};
/** Entrega = asignación real + 21 días corridos (vence al finalizar ese día). */
export const entregaDesde = (asignacion: string) => (fechaValida(asignacion) ? sumarDias(asignacion, PLAZO.dias) : null);

// ---------- utilidades ----------
export const plegar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const clonar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
function estable(x: any): string {
  if (Array.isArray(x)) return `[${x.map(estable).join(',')}]`;
  if (x && typeof x === 'object')
    return `{${Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => JSON.stringify(k) + ':' + estable(x[k])).join(',')}}`;
  return JSON.stringify(x) ?? 'null';
}
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + '-' + s.length;
}
const hashComando = (tipo: string, payload: unknown) => hash(estable({ tipo, payload }));
export const vacio = (seq = 1000): Datos => ({ schemaVersion: 2, revision: 0, seq, colaboradores: [], guardias: [], eventos: [], comandos: {}, propuestas: [], base: {} });
/** Recalcula la instantánea base: cartera actual menos el efecto de todos los eventos guardados. */
function recalcularBase(d: Datos) {
  d.base = {};
  for (const c of d.colaboradores) d.base[c.id] = cartera(c) - d.eventos.filter((e) => e.registroId === c.id).reduce((a, e) => a + (e.delta ?? 0), 0);
}

// ---------- validación de ficha ----------
export interface FormColab {
  nombre: unknown; rol: unknown; comunas: unknown; cupo: unknown; asignadas: unknown;
  cert: unknown; estado: unknown; disponibleSabados: unknown; notas: unknown;
}
const entero = (v: unknown) => {
  if (typeof v === 'number') return Number.isInteger(v) ? v : NaN;
  if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return Number(v);
  return NaN;
};
export function validarColab(f: FormColab, s: Datos, idActual?: string) {
  const e: Record<string, string> = {};
  const nombre = typeof f.nombre === 'string' ? f.nombre.trim().replace(/\s+/g, ' ') : '';
  if (nombre.length < 3 || nombre.length > 50) e.nombre = 'El nombre debe tener entre 3 y 50 caracteres.';
  else if (s.colaboradores.some((c) => c.id !== idActual && plegar(c.nombre) === plegar(nombre)))
    e.nombre = 'Ya hay una ficha con ese nombre.';
  const rol = String(f.rol ?? '');
  if (!(ROLES as readonly string[]).includes(rol)) e.rol = 'Elegí un rol de la lista.';
  const comunas = Array.isArray(f.comunas) ? (f.comunas as string[]) : [];
  if (comunas.length < 1) e.comunas = 'Elegí al menos una comuna.';
  else if (comunas.some((c) => !(COMUNAS as readonly string[]).includes(c))) e.comunas = 'Hay comunas fuera de la lista.';
  const cupo = entero(f.cupo);
  if (!(cupo >= 0 && cupo <= 25)) e.cupo = 'El cupo tiene que ser un entero entre 0 y 25 (0 = el rol no lleva cartera).';
  const asignadas = entero(f.asignadas);
  if (!(asignadas >= 0)) e.asignadas = 'Las asignadas tienen que ser un entero desde 0.';
  else if (cupo >= 0 && asignadas > cupo) {
    if (idActual) e.cupo = `El cupo (${cupo}) no puede ser menor que las ${asignadas} propiedades asignadas. Liberá propiedades primero.`;
    else e.asignadas = `Las asignadas (${asignadas}) no pueden superar el cupo (${cupo}).`;
  }
  const vence = typeof f.cert === 'string' ? f.cert.trim() : '';
  if (vence === '') { if (rol === 'Corredor/a') e.cert = 'Un corredor o una corredora necesita la fecha de vencimiento de su certificación.'; }
  else if (!fechaValida(vence)) e.cert = 'La fecha de vencimiento no es válida.';
  const estado = String(f.estado ?? '');
  if (!(ESTADOS as readonly string[]).includes(estado)) e.estado = 'Elegí un estado.';
  const notas = typeof f.notas === 'string' ? f.notas : '';
  if (notas.length > 200) e.notas = 'Las notas admiten hasta 200 caracteres.';
  const datos = {
    nombre, rol, comunas: comunas.filter((c, i) => comunas.indexOf(c) === i), cupo, asignadas,
    cert: vence ? { vence } : null, estado: estado as Estado, disponibleSabados: !!f.disponibleSabados, notas: notas.trim(),
  };
  return { errores: e, datos };
}

// ---------- ejecución de comandos ----------
type Borrador = Omit<Evento, 'idEvento' | 'idComando' | 'fecha' | 'perfil' | 'motivo'> & { motivo?: string };
type Push = (b: Borrador) => void;

function getColab(s: Datos, id: unknown): Colaborador {
  const c = s.colaboradores.find((x) => x.id === id);
  if (!c) throw new Fallo('La ficha ya no existe.');
  return c;
}
function revisar(c: Colaborador, esperada: unknown) {
  if (esperada === undefined || esperada === null) return;
  if (c.version !== esperada)
    throw new Fallo(`Revisión desactualizada: «${c.nombre}» está en la versión ${c.version} y esperabas la ${esperada}. Recargá la ficha y probá de nuevo.`);
}
const nuevaProp = (s: Datos) => `P-${++s.seq}`;
const propEnUso = (s: Datos, id: string) => s.colaboradores.some((c) => c.propiedades.some((p) => p.id === id));
const elegible = (c?: Colaborador) => !!c && c.estado === 'Activo' && c.disponibleSabados;
const primero = (e: Record<string, string>) => Object.values(e)[0];
const CAMPOS_PROPUESTA = ['nombre', 'rol', 'comunas', 'cupo', 'cert', 'estado', 'disponibleSabados', 'notas'] as const;
const ETIQUETA: Record<string, string> = { nombre: 'nombre', rol: 'rol', comunas: 'comunas', cupo: 'cupo', cert: 'certificación', estado: 'estado', disponibleSabados: 'sábados', notas: 'notas' };
export const describirCambios = (c: Record<string, unknown>) =>
  Object.entries(c).map(([k, v]) => `${ETIQUETA[k] ?? k}: ${Array.isArray(v) ? v.join(', ') : k === 'disponibleSabados' ? (v ? 'sí' : 'no') : v === '' ? 'sin dato' : String(v)}`).join('; ');

/** La ficha como formulario, con los cambios pedidos encima (la cartera no se edita: sube y baja con asignar/liberar). */
function fusion(c: Colaborador, cambios: Record<string, unknown>): FormColab {
  const f: any = { nombre: c.nombre, rol: c.rol, comunas: c.comunas, cupo: c.cupo, cert: c.cert?.vence ?? '', estado: c.estado, disponibleSabados: c.disponibleSabados, notas: c.notas, ...cambios };
  f.asignadas = f.estado === 'Desvinculado' ? 0 : cartera(c);
  return f;
}

function liberarGuardias(s: Datos, colabId: string, desde: string | null, push: Push, nombre: string, razon: string) {
  for (const g of s.guardias) {
    if (g.colaboradorId === colabId && (desde === null || g.fecha >= desde)) {
      g.colaboradorId = null;
      g.version++;
      push({ registroId: `guardia:${g.fecha}`, registroNombre: `Guardia ${fmtFecha(g.fecha)}`, tipo: 'guardia', versionPrev: g.version - 1, versionNueva: g.version, efecto: `Guardia liberada: ${nombre} ${razon} y ya no la cubre. El sábado queda sin guardia.` });
    }
  }
}

function aplicarEdicion(s: Datos, c: Colaborador, datos: ReturnType<typeof validarColab>['datos'], ctx: Ctx, push: Push, prefijo = '', motivo?: string) {
  const antes = clonar(c);
  const desv = datos.estado === 'Desvinculado';
  const n = desv ? 0 : cartera(c);
  c.propiedades = c.propiedades.slice(0, n);
  Object.assign(c, { nombre: datos.nombre, rol: datos.rol, comunas: datos.comunas, cupo: datos.cupo, cert: datos.cert, estado: datos.estado, disponibleSabados: datos.disponibleSabados, notas: datos.notas });
  c.version++;
  const cambios = (['nombre', 'rol', 'comunas', 'cupo', 'cert', 'estado', 'disponibleSabados', 'notas'] as const).filter((k) => estable(antes[k]) !== estable(c[k]));
  const efectos = [cambios.length ? `Campos modificados: ${cambios.join(', ')}.` : 'Sin cambios de contenido.'];
  if (desv && antes.estado !== 'Desvinculado') efectos.push(`Desvinculación: cartera en 0 (${cartera(antes)} propiedades liberadas).`);
  push({ registroId: c.id, registroNombre: c.nombre, tipo: 'edición', versionPrev: antes.version, versionNueva: c.version, delta: n - cartera(antes), motivo, efecto: prefijo + efectos.join(' ') });
  if (datos.estado !== 'Activo' && antes.estado !== datos.estado)
    liberarGuardias(s, c.id, hoyISO(ctx.now), push, antes.nombre, `pasó a ${datos.estado}`);
}

function manejar(s: Datos, cmd: Comando, ctx: Ctx, push: Push) {
  const p = cmd.payload ?? {};
  switch (cmd.tipo) {
    case 'crear': {
      const { errores, datos } = validarColab(p.datos ?? {}, s);
      if (Object.keys(errores).length) throw new Fallo(`Falta corregir: ${primero(errores)}`, errores);
      const id = `c-${++s.seq}`;
      const n = datos.estado === 'Desvinculado' ? 0 : datos.asignadas;
      const propiedades = Array.from({ length: n }, () => ({ id: nuevaProp(s) }));
      const { asignadas: _a, ...resto } = datos;
      void _a;
      s.colaboradores.push({ ...resto, id, propiedades, version: 1 });
      s.base[id] = 0;
      push({ registroId: id, registroNombre: datos.nombre, tipo: 'alta', versionPrev: 0, versionNueva: 1, delta: n, efecto: `Alta de ficha (${datos.rol}, ${datos.estado}, cartera ${n}/${datos.cupo}).` });
      return;
    }
    case 'editar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      const { errores, datos } = validarColab(fusion(c, p.datos ?? {}), s, c.id);
      if (Object.keys(errores).length) throw new Fallo(`Falta corregir: ${primero(errores)}`, errores);
      aplicarEdicion(s, c, datos, ctx, push);
      return;
    }
    case 'asignar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      if (c.estado !== 'Activo') throw new Fallo(`«${c.nombre}» está en ${c.estado} y no recibe propiedades.`);
      if (c.cupo === 0) throw new Fallo(`«${c.nombre}» no lleva cartera (cupo 0).`);
      if (cartera(c) >= c.cupo) throw new Fallo(`Cartera completa: «${c.nombre}» ya tiene ${cartera(c)} de ${c.cupo} y no acepta más.`);
      const raw = typeof p.propiedadId === 'string' ? p.propiedadId.trim() : '';
      if (raw && !/^[A-Za-z0-9-]{3,20}$/.test(raw)) throw new Fallo('El id de la propiedad usa de 3 a 20 letras, números o guiones.', { propiedadId: 'Usá de 3 a 20 letras, números o guiones.' });
      if (raw && propEnUso(s, raw)) throw new Fallo(`La propiedad ${raw} ya está asignada a alguien.`, { propiedadId: 'Esa propiedad ya está asignada.' });
      const id = raw || nuevaProp(s);
      c.propiedades.push({ id });
      c.version++;
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'asignación', versionPrev: c.version - 1, versionNueva: c.version, delta: 1, efecto: `Propiedad ${id} asignada (${cartera(c)}/${c.cupo}).` });
      return;
    }
    case 'liberar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      if (cartera(c) === 0) throw new Fallo(`«${c.nombre}» ya tiene 0 propiedades.`);
      const id = p.propiedadId ?? c.propiedades[c.propiedades.length - 1].id;
      if (!c.propiedades.some((x) => x.id === id)) throw new Fallo(`La propiedad ${id} no está en la cartera de «${c.nombre}».`);
      c.propiedades = c.propiedades.filter((x) => x.id !== id);
      c.version++;
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'liberación', versionPrev: c.version - 1, versionNueva: c.version, delta: -1, efecto: `Propiedad ${id} liberada (${cartera(c)}/${c.cupo}).` });
      return;
    }
    case 'transferir': {
      const o = getColab(s, p.origenId);
      const d = getColab(s, p.destinoId);
      revisar(o, p.versionEsperada);
      if (o.id === d.id) throw new Fallo('El origen y el destino son la misma persona.');
      if (!o.propiedades.some((x) => x.id === p.propiedadId)) throw new Fallo(`La propiedad ${p.propiedadId} no está en la cartera de «${o.nombre}».`);
      // Primero se valida el destino; recién después se libera el origen.
      if (d.estado !== 'Activo') throw new Fallo(`«${d.nombre}» está en ${d.estado} y no recibe propiedades. «${o.nombre}» conserva la propiedad.`);
      if (d.cupo === 0) throw new Fallo(`«${d.nombre}» no lleva cartera (cupo 0). «${o.nombre}» conserva la propiedad.`);
      if (cartera(d) >= d.cupo) throw new Fallo(`Cartera completa: «${d.nombre}» tiene ${cartera(d)} de ${d.cupo}. «${o.nombre}» conserva la propiedad.`);
      o.propiedades = o.propiedades.filter((x) => x.id !== p.propiedadId);
      d.propiedades.push({ id: p.propiedadId });
      o.version++; d.version++;
      push({ registroId: o.id, registroNombre: o.nombre, tipo: 'transferencia', versionPrev: o.version - 1, versionNueva: o.version, delta: -1, efecto: `Propiedad ${p.propiedadId} transferida a ${d.nombre} (${cartera(o)}/${o.cupo}).` });
      push({ registroId: d.id, registroNombre: d.nombre, tipo: 'transferencia', versionPrev: d.version - 1, versionNueva: d.version, delta: 1, efecto: `Propiedad ${p.propiedadId} recibida de ${o.nombre} (${cartera(d)}/${d.cupo}).` });
      return;
    }
    case 'borrar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      if (s.propuestas.some((x) => x.registroId === c.id && x.estado === 'pendiente'))
        throw new Fallo(`«${c.nombre}» tiene una propuesta pendiente. Resolvela antes de borrar la ficha.`);
      s.colaboradores = s.colaboradores.filter((x) => x.id !== c.id);
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'baja', versionPrev: c.version, versionNueva: c.version + 1, efecto: `Ficha borrada (tenía ${cartera(c)} propiedades). Los antecedentes se conservan.` });
      liberarGuardias(s, c.id, null, push, c.nombre, 'fue dado/a de baja');
      return;
    }
    case 'guardia': {
      const fechas = proximosSabados(ctx.now, 4);
      if (!fechaValida(p.fecha) || !fechas.includes(p.fecha)) throw new Fallo('Solo se asignan los próximos 4 sábados.');
      let g = s.guardias.find((x) => x.fecha === p.fecha);
      if (!g) { g = { fecha: p.fecha, colaboradorId: null, version: 0 }; s.guardias.push(g); }
      if (p.versionEsperada !== undefined && p.versionEsperada !== g.version)
        throw new Fallo(`Revisión desactualizada: la guardia del ${fmtFecha(g.fecha)} está en la versión ${g.version} y esperabas la ${p.versionEsperada}.`);
      let nombre = 'sin guardia';
      if (p.colaboradorId) {
        const c = getColab(s, p.colaboradorId);
        if (!elegible(c)) throw new Fallo(`«${c.nombre}» no está activo/a y disponible para sábados.`);
        nombre = c.nombre;
      }
      if (g.colaboradorId === (p.colaboradorId ?? null)) throw new Fallo('Esa guardia ya tiene esa asignación.');
      g.colaboradorId = p.colaboradorId ?? null;
      g.version++;
      push({ registroId: `guardia:${g.fecha}`, registroNombre: `Guardia ${fmtFecha(g.fecha)}`, tipo: 'guardia', versionPrev: g.version - 1, versionNueva: g.version, efecto: p.colaboradorId ? `Guardia asignada a ${nombre}.` : 'Guardia dejada sin asignar.' });
      return;
    }
    case 'proponer': {
      const c = getColab(s, p.registroId);
      if (p.versionPartida !== c.version)
        throw new Fallo(`Revisión desactualizada: «${c.nombre}» está en la versión ${c.version} y la propuesta parte de la ${p.versionPartida}. Actualizá los datos y revisá de nuevo antes de confirmar.`);
      const cambios: Record<string, unknown> = {};
      for (const k of CAMPOS_PROPUESTA) if (p.cambios && k in p.cambios) cambios[k] = p.cambios[k];
      if (!Object.keys(cambios).length) throw new Fallo('Elegí al menos un cambio para proponer.');
      const motivo = typeof p.motivo === 'string' ? p.motivo.trim() : '';
      if (motivo.length < 3 || motivo.length > 200) throw new Fallo('Contá el motivo del cambio (entre 3 y 200 caracteres).', { motivo: 'Entre 3 y 200 caracteres.' });
      const { errores } = validarColab(fusion(c, cambios), s, c.id);
      if (Object.keys(errores).length) throw new Fallo(`La propuesta no es válida: ${primero(errores)}`, errores);
      const id = `PR-${++s.seq}`;
      s.propuestas.push({ id, registroId: c.id, registroNombre: c.nombre, versionPartida: c.version, cambios, motivo, creador: actorDe(ctx), perfilCreador: ctx.perfil, creadaEn: ctx.now.toISOString(), estado: 'pendiente', decisor: null, decididaEn: null, motivoDecision: '' });
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'propuesta', versionPrev: c.version, versionNueva: c.version, motivo, efecto: `Propuesta ${id} pendiente de revisión (${describirCambios(cambios)}).` });
      return;
    }
    case 'decidir': {
      const pr = s.propuestas.find((x) => x.id === p.propuestaId);
      if (!pr) throw new Fallo('La propuesta no existe.');
      if (pr.estado !== 'pendiente') throw new Fallo(`La propuesta ${pr.id} ya está ${pr.estado}.`);
      if (pr.creador === actorDe(ctx)) throw new Fallo('Quien creó una propuesta no puede decidirla. Tiene que revisarla otra persona.');
      const motivo = typeof p.motivo === 'string' ? p.motivo.trim().slice(0, 200) : '';
      if (p.decision === 'rechazar') {
        if (motivo.length < 3) throw new Fallo('Para rechazar, escribí el motivo.', { motivo: 'Contá por qué se rechaza.' });
        const c = s.colaboradores.find((x) => x.id === pr.registroId);
        pr.estado = 'rechazada'; pr.decisor = actorDe(ctx); pr.decididaEn = ctx.now.toISOString(); pr.motivoDecision = motivo;
        push({ registroId: pr.registroId, registroNombre: pr.registroNombre, tipo: 'decisión', versionPrev: c?.version ?? pr.versionPartida, versionNueva: c?.version ?? pr.versionPartida, motivo, efecto: `Propuesta ${pr.id} rechazada por ${pr.decisor}. Sin cambios en la ficha.` });
        return;
      }
      if (p.decision !== 'aprobar') throw new Fallo('Elegí aprobar o rechazar.');
      const c = getColab(s, pr.registroId);
      if (c.version !== pr.versionPartida)
        throw new Fallo(`Revisión desactualizada: la propuesta parte de la versión ${pr.versionPartida} y «${c.nombre}» ya está en la ${c.version}. Rechazala y pedí una nueva.`);
      const { errores, datos } = validarColab(fusion(c, pr.cambios), s, c.id);
      if (Object.keys(errores).length) throw new Fallo(`La propuesta ya no es válida: ${primero(errores)}`, errores);
      pr.estado = 'aprobada'; pr.decisor = actorDe(ctx); pr.decididaEn = ctx.now.toISOString(); pr.motivoDecision = motivo;
      aplicarEdicion(s, c, datos, ctx, push, `Propuesta ${pr.id} aprobada por ${pr.decisor}. `, motivo || pr.motivo);
      return;
    }
    case 'corregir': {
      const orig = s.eventos.find((e) => e.idEvento === p.idEvento);
      if (!orig) throw new Fallo('El evento a corregir no existe.');
      const texto = typeof p.texto === 'string' ? p.texto.trim() : '';
      if (texto.length < 3 || texto.length > 200) throw new Fallo('La corrección tiene que tener entre 3 y 200 caracteres.', { texto: 'Entre 3 y 200 caracteres.' });
      push({ registroId: orig.registroId, registroNombre: orig.registroNombre, tipo: 'ajuste', versionPrev: orig.versionNueva, versionNueva: orig.versionNueva, efecto: `Corrección del evento ${orig.idEvento}: ${texto}`, vinculadoA: orig.idEvento, motivo: 'Corrección' });
      return;
    }
    default:
      throw new Fallo(`Comando desconocido: ${cmd.tipo}`);
  }
}

const entidadDe = (p: any) => String(p?.id ?? p?.origenId ?? p?.registroId ?? p?.propuestaId ?? p?.idEvento ?? p?.fecha ?? 'nuevo');

export function ejecutar(s: Datos, cmd: Comando, ctx: Ctx): Resultado {
  const fallo = (error: string, campos?: Record<string, string>): Resultado => ({ ok: false, state: s, error, campos });
  if (!cmd || typeof cmd.idComando !== 'string' || !cmd.idComando.trim() || cmd.idComando.length > 100) return fallo('Falta el id del comando.');
  if (!puede(ctx.perfil, cmd.tipo)) return fallo(`El perfil ${ctx.perfil} no puede hacer esta acción. Cambiá de perfil desde «Salir» (es una demo local, no una seguridad real).`);
  const h = hashComando(cmd.tipo, cmd.payload);
  const previo = s.comandos[cmd.idComando];
  if (previo) {
    if (previo.hash === h) return { ok: true, state: s, duplicado: true, eventos: [] };
    return fallo(`El id de comando ${cmd.idComando} ya se usó con datos distintos: se rechazó sin escribir nada.`);
  }
  if (cmd.revisionEsperada !== undefined && cmd.revisionEsperada !== s.revision)
    return fallo(`Revisión desactualizada: el registro está en la revisión ${s.revision} y esperabas la ${cmd.revisionEsperada}. Actualizá los datos y revisá de nuevo antes de confirmar.`);
  const d = clonar(s);
  const nuevos: Evento[] = [];
  try {
    manejar(d, cmd, ctx, (b) => {
      nuevos.push({ ...b, motivo: b.motivo ?? (typeof cmd.payload?.motivo === 'string' && cmd.payload.motivo.trim() ? cmd.payload.motivo.trim().slice(0, 200) : 'Sin motivo indicado'), idEvento: `EV-${++d.seq}`, idComando: cmd.idComando, fecha: ctx.now.toISOString(), perfil: ctx.perfil });
    });
  } catch (err) {
    if (err instanceof Fallo) return fallo(err.message, err.campos);
    throw err;
  }
  d.eventos.push(...nuevos);
  d.revision = s.revision + 1;
  d.comandos[cmd.idComando] = { hash: h, fecha: ctx.now.toISOString(), tipo: cmd.tipo, entidad: entidadDe(cmd.payload), actor: actorDe(ctx), revisionEsperada: cmd.revisionEsperada ?? s.revision, estado: 'aplicado', datos: cmd.payload ?? null, revisionResultante: d.revision };
  return { ok: true, state: d, duplicado: false, eventos: nuevos };
}

// ---------- semilla ----------
const ID_COMANDO_SEMILLA = (prefijo: string, i: number) => `${prefijo}-cmd-${i}`;
export function crearSemilla(now: Date, prefijo = 'semilla', seq = 1000, perfil = 'Operación'): Datos {
  const hoy = hoyISO(now);
  let q = seq;
  const props = (n: number) => Array.from({ length: n }, () => ({ id: `P-${++q}` }));
  const mk = (id: string, nombre: string, rol: string, comunas: string[], cupo: number, n: number, cert: string | null, estado: Estado, sab: boolean, notas = ''): Colaborador =>
    ({ id, nombre, rol, comunas, cupo, propiedades: props(n), cert: cert ? { vence: cert } : null, estado, disponibleSabados: sab, notas, version: 1 });
  const todas = [...COMUNAS];
  const colaboradores = [
    mk('c-1', 'Valentina R.', 'Corredor/a', ['Ñuñoa', 'Providencia'], 12, 12, sumarDias(hoy, 240), 'Activo', true, 'Cartera completa.'),
    mk('c-2', 'Tomás A.', 'Corredor/a', ['Ñuñoa', 'Macul'], 12, 7, sumarDias(hoy, 20), 'Activo', true, 'Tiene que renovar la certificación este mes.'),
    mk('c-3', 'Daniela S.', 'Corredor/a', ['La Reina', 'Ñuñoa'], 10, 9, sumarDias(hoy, 150), 'Activo', false),
    mk('c-4', 'Ignacio F.', 'Corredor/a', ['Santiago Centro', 'Providencia'], 10, 4, sumarDias(hoy, 180), 'Licencia', false, 'De licencia: la cartera se conserva.'),
    mk('c-5', 'Camila P.', 'Asistente de arriendos', todas, 20, 15, null, 'Activo', true),
    mk('c-6', 'Matías L.', 'Captador/a', ['Ñuñoa', 'Macul'], 0, 0, null, 'Activo', true, 'Captador: no lleva cartera.'),
    mk('c-7', 'Francisca O.', 'Fotógrafo/a externo/a', todas, 0, 0, null, 'Activo', false, 'Fotógrafa externa: no lleva cartera.'),
    mk('c-8', 'Rodrigo V.', 'Corredor/a', ['Providencia'], 8, 0, sumarDias(hoy, -30), 'Desvinculado', false, 'Se fue de la oficina.'),
  ];
  const s = vacio(q);
  s.colaboradores = colaboradores;
  const [f1, f2] = proximosSabados(now, 2);
  s.guardias = [{ fecha: f1, colaboradorId: 'c-1', version: 1 }, { fecha: f2, colaboradorId: 'c-5', version: 1 }];

  // Antecedentes: 5 comandos aplicados (revisiones 0→5) y 1 rechazado sin evento. Explican el estado inicial; no se vuelven a ejecutar.
  const dia = 86400000;
  const cuando = (n: number) => new Date(now.getTime() - n * dia).toISOString();
  const actor = ACTORES[perfil] ?? perfil;
  let rev = 0;
  const col = (id: string) => colaboradores.find((c) => c.id === id)!;
  const antecedente = (i: number, tipo: string, payload: any, dias: number, e: Omit<Evento, 'idEvento' | 'idComando' | 'fecha' | 'perfil'>) => {
    const idComando = ID_COMANDO_SEMILLA(prefijo, i);
    s.comandos[idComando] = { hash: hashComando(tipo, payload), fecha: cuando(dias), tipo, entidad: entidadDe(payload), actor, revisionEsperada: rev, estado: 'aplicado', datos: payload, revisionResultante: rev + 1 };
    s.eventos.push({ ...e, idEvento: `EV-${++q}`, idComando, fecha: cuando(dias), perfil });
    rev++;
  };
  const camila = col('c-5'); const tomas = col('c-2'); const daniela = col('c-3');
  camila.version = 2; tomas.version = 2; daniela.version = 2;
  const pCamila = camila.propiedades[camila.propiedades.length - 1].id;
  const pTomas = tomas.propiedades[tomas.propiedades.length - 1].id;
  antecedente(1, 'asignar', { id: 'c-5', propiedadId: pCamila, motivo: 'Casa nueva en Villa Frei (Ñuñoa)' }, 6,
    { registroId: 'c-5', registroNombre: camila.nombre, tipo: 'asignación', motivo: 'Casa nueva en Villa Frei (Ñuñoa)', versionPrev: 1, versionNueva: 2, delta: 1, efecto: `Propiedad ${pCamila} asignada (15/20).` });
  antecedente(2, 'asignar', { id: 'c-2', propiedadId: pTomas, motivo: 'Departamento en Macul' }, 5,
    { registroId: 'c-2', registroNombre: tomas.nombre, tipo: 'asignación', motivo: 'Departamento en Macul', versionPrev: 1, versionNueva: 2, delta: 1, efecto: `Propiedad ${pTomas} asignada (7/12).` });
  antecedente(3, 'liberar', { id: 'c-3', propiedadId: 'P-0987', motivo: 'El dueño retiró la propiedad' }, 4,
    { registroId: 'c-3', registroNombre: daniela.nombre, tipo: 'liberación', motivo: 'El dueño retiró la propiedad', versionPrev: 1, versionNueva: 2, delta: -1, efecto: 'Propiedad P-0987 liberada (9/10).' });
  antecedente(4, 'guardia', { fecha: f1, colaboradorId: 'c-1', motivo: 'Guardia confirmada' }, 3,
    { registroId: `guardia:${f1}`, registroNombre: `Guardia ${fmtFecha(f1)}`, tipo: 'guardia', motivo: 'Guardia confirmada', versionPrev: 0, versionNueva: 1, efecto: 'Guardia asignada a Valentina R.' });
  antecedente(5, 'guardia', { fecha: f2, colaboradorId: 'c-5', motivo: 'Guardia confirmada' }, 2,
    { registroId: `guardia:${f2}`, registroNombre: `Guardia ${fmtFecha(f2)}`, tipo: 'guardia', motivo: 'Guardia confirmada', versionPrev: 0, versionNueva: 1, efecto: 'Guardia asignada a Camila P.' });
  const rechazado = { id: 'c-1', propiedadId: 'P-0999', motivo: 'Intento de sumar una casa más' };
  s.comandos[ID_COMANDO_SEMILLA(prefijo, 6)] = { hash: hashComando('asignar', rechazado), fecha: cuando(1), tipo: 'asignar', entidad: 'c-1', actor, revisionEsperada: rev, estado: 'rechazado', datos: rechazado, motivoRechazo: 'Cartera completa: «Valentina R.» ya tiene 12 de 12 y no acepta más.' };
  s.revision = rev;

  // Propuestas de ejemplo (no tocan el estado confirmado): una pendiente y otra rechazada, creadas por Operación y decididas por Revisor.
  const revisor = ACTORES.Revisor;
  s.propuestas = [
    { id: `PR-${++q}`, registroId: 'c-2', registroNombre: tomas.nombre, versionPartida: tomas.version, cambios: { cupo: 14 }, motivo: 'Cerró tres captaciones y pide más cupo', creador: ACTORES.Operación, perfilCreador: 'Operación', creadaEn: cuando(1), estado: 'pendiente', decisor: null, decididaEn: null, motivoDecision: '' },
    { id: `PR-${++q}`, registroId: 'c-3', registroNombre: daniela.nombre, versionPartida: daniela.version, cambios: { disponibleSabados: true }, motivo: 'Quiere sumarse a las guardias de sábado', creador: ACTORES.Operación, perfilCreador: 'Operación', creadaEn: cuando(3), estado: 'rechazada', decisor: revisor, decididaEn: cuando(2), motivoDecision: 'Tiene la cartera casi llena (9 de 10): primero hay que ordenarla.' },
  ];
  s.seq = q;
  recalcularBase(s);
  return s;
}

// ---------- panel, filtros, CSV ----------
export function resumenPanel(s: Datos, now: Date) {
  const act = s.colaboradores.filter((c) => c.estado === 'Activo');
  const vigentes = s.colaboradores.filter((c) => c.estado !== 'Desvinculado');
  const certs = vigentes
    .filter((c) => c.cert && diasHasta(c.cert.vence, now) <= 30)
    .map((c) => ({ c, dias: diasHasta(c.cert!.vence, now) }))
    .sort((a, b) => a.dias - b.dias);
  const sab = proximosSabados(now, 1)[0];
  const g = s.guardias.find((x) => x.fecha === sab)?.colaboradorId;
  const cupoAct = act.reduce((a, c) => a + c.cupo, 0);
  const asigAct = act.reduce((a, c) => a + cartera(c), 0);
  return {
    activos: act.length,
    licencia: s.colaboradores.filter((c) => c.estado === 'Licencia').length,
    desvinculados: s.colaboradores.filter((c) => c.estado === 'Desvinculado').length,
    asignadas: s.colaboradores.reduce((a, c) => a + cartera(c), 0),
    completas: s.colaboradores.filter((c) => c.estado !== 'Desvinculado' && c.cupo > 0 && cartera(c) === c.cupo).length,
    pendientes: s.propuestas.filter((x) => x.estado === 'pendiente').length,
    certs,
    sabado: sab,
    guardiaProxima: g ? s.colaboradores.find((c) => c.id === g)?.nombre ?? null : null,
    ocupacion: cupoAct > 0 ? Math.round((asigAct / cupoAct) * 100) : null,
  };
}
export function filtrar(cs: Colaborador[], f: { q: string; rol: string }) {
  const q = plegar(f.q);
  return cs.filter((c) => (!q || plegar(c.nombre).includes(q)) && (!f.rol || c.rol === f.rol));
}
const celda = (v: unknown) => {
  let t = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
};
export function aCsv(cs: Colaborador[]) {
  const cab = ['Nombre', 'Rol', 'Comunas', 'Cupo', 'Asignadas', 'Estado', 'Certificación vence', 'Disponible sábados', 'Notas'];
  const filas = cs.map((c) => [c.nombre, c.rol, c.comunas.join('; '), c.cupo, cartera(c), c.estado, c.cert?.vence ?? '', c.disponibleSabados ? 'Sí' : 'No', c.notas]);
  return '﻿' + [cab, ...filas].map((r) => r.map(celda).join(',')).join('\r\n');
}
/** Lee de vuelta un CSV generado por aCsv (para conciliar la exportación). */
export function leerCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '');
  const filas: string[][] = [];
  let fila: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { fila.push(cur); cur = ''; }
    else if (ch === '\r' || ch === '\n') { if (ch === '\r' && t[i + 1] === '\n') i++; fila.push(cur); cur = ''; filas.push(fila); fila = []; }
    else cur += ch;
  }
  if (cur !== '' || fila.length) { fila.push(cur); filas.push(fila); }
  return filas;
}

// ---------- conciliación ----------
export interface Diferencia { regla: string; registro: string; esperado: string; registrado: string }
export function conciliar(s: Datos, now: Date) {
  const dif: Diferencia[] = [];
  let comprobaciones = 0;
  const chk = (ok: boolean, d: Diferencia) => { comprobaciones++; if (!ok) dif.push(d); };
  const hoy = hoyISO(now);
  const vistas = new Map<string, string>();
  let desdeEventos = 0;
  for (const c of s.colaboradores) {
    const n = cartera(c);
    const rec = (s.base[c.id] ?? 0) + s.eventos.filter((e) => e.registroId === c.id).reduce((a, e) => a + (e.delta ?? 0), 0);
    desdeEventos += rec;
    chk(rec === n, { regla: 'Cartera reconstruida desde los eventos = propiedades de la ficha', registro: c.nombre, esperado: String(rec), registrado: String(n) });
    chk(n <= c.cupo, { regla: 'Propiedades ≤ cupo', registro: c.nombre, esperado: `≤ ${c.cupo}`, registrado: String(n) });
    chk(c.estado !== 'Desvinculado' || n === 0, { regla: 'Desvinculado con cartera en 0', registro: c.nombre, esperado: '0', registrado: String(n) });
    const ult = [...s.eventos].reverse().find((e) => e.registroId === c.id && e.tipo !== 'ajuste');
    if (ult) chk(ult.versionNueva === c.version, { regla: 'Versión de la ficha = última versión del historial', registro: c.nombre, esperado: String(ult.versionNueva), registrado: String(c.version) });
    for (const p of c.propiedades) {
      const otro = vistas.get(p.id);
      chk(!otro, { regla: 'Propiedad en una sola cartera', registro: p.id, esperado: '1 cartera', registrado: `${otro} y ${c.nombre}` });
      vistas.set(p.id, c.nombre);
    }
  }
  for (const g of s.guardias) {
    if (!g.colaboradorId || g.fecha < hoy) continue;
    const c = s.colaboradores.find((x) => x.id === g.colaboradorId);
    chk(elegible(c), { regla: 'Guardia futura con persona activa y disponible', registro: `Guardia ${fmtFecha(g.fecha)}`, esperado: 'Activo y disponible', registrado: c ? `${c.nombre} (${c.estado}${c.disponibleSabados ? '' : ', no disponible'})` : 'ficha inexistente' });
  }
  const resumen = resumenPanel(s, now).asignadas;
  const fichas = s.colaboradores.reduce((a, c) => a + cartera(c), 0);
  const filasCsv = leerCsv(aCsv(s.colaboradores)).slice(1);
  const csv = filasCsv.reduce((a, f) => a + Number(f[4] || 0), 0);
  const totales = [
    { nombre: 'Reconstruido desde los eventos', valor: desdeEventos },
    { nombre: 'Suma de las fichas', valor: fichas },
    { nombre: 'Resumen del panel', valor: resumen },
    { nombre: 'Exportación CSV', valor: csv },
  ];
  for (const t of totales.slice(1)) chk(t.valor === desdeEventos, { regla: `Total de propiedades: ${t.nombre} = reconstruido desde eventos`, registro: 'Totales', esperado: String(desdeEventos), registrado: String(t.valor) });
  return { comprobaciones, diferencias: dif, totales, fichas: s.colaboradores.length };
}

// ---------- copia, migración y restauración ----------
export function crearCopia(s: Datos, now: Date) {
  return { formato: FORMATO, schemaVersion: VERSION_DATOS, exportadoEn: now.toISOString(), datos: s };
}
const versionDe = (d: any): unknown => d?.schemaVersion ?? d?.version;
/** Pasa una copia v1 (o v2 antigua) al formato actual; no escribe nada: solo devuelve el resultado. */
export function migrar(raw: any): Datos {
  const v = versionDe(raw);
  const norm = (o: any, legado: boolean): Colaborador => {
    let propiedades: { id: string }[];
    if (Array.isArray(o.propiedades)) propiedades = o.propiedades.map((x: any) => ({ id: String(x && typeof x === 'object' ? x.id : x) }));
    else {
      const n = Number(typeof o.propiedades === 'number' ? o.propiedades : o.asignadas) || 0;
      propiedades = Array.from({ length: n }, (_, i) => ({ id: `P-${o.id}-${i + 1}` }));
    }
    const cert = o.cert ?? (o.certVence ? { vence: o.certVence } : null);
    return {
      id: o.id, nombre: o.nombre, rol: o.rol, comunas: o.comunas ?? [], cupo: o.cupo, propiedades, cert,
      estado: o.estado ?? 'Activo', disponibleSabados: !!o.disponibleSabados, notas: o.notas ?? '', version: typeof o.version === "number" ? o.version : 1,
    };
  };
  if (v === 2 && raw.revision !== undefined && typeof raw.base === 'object' && Array.isArray(raw.propuestas)) return raw as Datos;
  const legado = v === 2;
  const comandos: Record<string, ComandoReg> = {};
  for (const [k, c] of Object.entries<any>(raw.comandos ?? {}))
    comandos[k] = { tipo: 'desconocido', entidad: '', actor: '', revisionEsperada: 0, estado: 'aplicado', datos: null, ...c };
  const d: Datos = {
    schemaVersion: 2,
    revision: legado ? Number(raw.revision ?? Object.keys(comandos).length) : 1,
    seq: legado ? raw.seq : 1000,
    colaboradores: (raw.colaboradores ?? []).map((o: any) => norm(o, legado)),
    guardias: (raw.guardias ?? []).map((g: any) => ({ fecha: g.fecha, colaboradorId: g.colaboradorId ?? null, version: g.version ?? 1 })),
    eventos: legado ? raw.eventos : [],
    comandos,
    propuestas: legado ? raw.propuestas ?? [] : [],
    base: {},
  };
  recalcularBase(d);
  return d;
}
export type CopiaValida = { ok: true; datos: Datos; migrada: boolean } | { ok: false; errores: string[] };
export function validarCopia(entrada: unknown): CopiaValida {
  const err: string[] = [];
  let o: any = entrada;
  if (typeof entrada === 'string') { try { o = JSON.parse(entrada); } catch { return { ok: false, errores: ['El archivo está truncado o no es un JSON válido.'] }; } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, errores: ['La copia está vacía o tiene un formato desconocido.'] };
  if (o.datos !== undefined && o.formato !== FORMATO) err.push(`El formato debe ser «${FORMATO}».`);
  const d = o.datos !== undefined ? o.datos : o;
  if (!d || typeof d !== 'object') return { ok: false, errores: [...err, 'Faltan los datos de la copia.'] };
  const v = versionDe(d);
  if (v !== 1 && v !== 2) return { ok: false, errores: [...err, `Versión de datos desconocida: ${String(v)}.`] };
  if (!Array.isArray(d.colaboradores)) err.push('Faltan las fichas del equipo.');
  if (d.guardias !== undefined && !Array.isArray(d.guardias)) err.push('Las guardias no tienen el formato esperado.');
  if (v === 2 && (!Array.isArray(d.eventos) || typeof d.comandos !== 'object' || d.comandos === null || typeof d.seq !== 'number'))
    err.push('Faltan el historial, los comandos o los contadores internos.');
  if (err.length) return { ok: false, errores: err };
  let m: Datos;
  try { m = migrar(d); } catch { return { ok: false, errores: ['No se pudo migrar la copia a la versión actual.'] }; }
  const ids = new Set<string>(); const nombres = new Set<string>(); const props = new Set<string>();
  m.colaboradores.forEach((c, i) => {
    const et = `Ficha ${i + 1}`;
    if (!c || typeof c !== 'object') { err.push(`${et}: no es un objeto.`); return; }
    if (typeof c.id !== 'string' || !c.id) err.push(`${et}: falta el id.`); else if (ids.has(c.id)) err.push(`${et}: id repetido ${c.id}.`); else ids.add(c.id);
    const { errores } = validarColab({ ...c, asignadas: Array.isArray(c.propiedades) ? c.propiedades.length : 0, cert: c.cert?.vence ?? '' }, vacio());
    delete errores.nombre;
    if (v === 1) delete errores.cert;
    if (typeof c.nombre !== 'string' || c.nombre.trim().length < 3) err.push(`${et}: nombre no válido.`);
    else if (nombres.has(plegar(c.nombre))) err.push(`${et}: nombre repetido «${c.nombre}».`); else nombres.add(plegar(c.nombre));
    for (const msg of Object.values(errores)) err.push(`${et} (${c.nombre}): ${msg}`);
    if (!Array.isArray(c.propiedades) || c.propiedades.some((p) => !p || typeof p.id !== 'string' || !p.id)) err.push(`${et}: la cartera no tiene el formato esperado.`);
    else for (const p of c.propiedades) { if (props.has(p.id)) err.push(`Propiedad ${p.id} repetida: está en más de una cartera.`); props.add(p.id); }
    if (typeof c.version !== 'number') err.push(`${et}: falta la versión.`);
  });
  const fechas = new Set<string>();
  (m.guardias ?? []).forEach((g, i) => {
    if (!g || !fechaValida(g.fecha)) { err.push(`Guardia ${i + 1}: fecha no válida.`); return; }
    if (fechas.has(g.fecha)) err.push(`Guardia ${fmtFecha(g.fecha)} repetida.`); fechas.add(g.fecha);
    if (g.colaboradorId && !ids.has(g.colaboradorId)) err.push(`Guardia ${fmtFecha(g.fecha)}: apunta a una ficha que no existe (${g.colaboradorId}).`);
  });
  const evs = new Set<string>(); const regs = new Set<string>(ids);
  (m.eventos ?? []).forEach((e, i) => {
    if (!e || typeof e.idEvento !== 'string' || typeof e.idComando !== 'string') { err.push(`Evento ${i + 1}: formato no válido.`); return; }
    if (evs.has(e.idEvento)) err.push(`Evento repetido ${e.idEvento}.`); evs.add(e.idEvento);
    regs.add(e.registroId);
    if (v === 2 && !m.comandos[e.idComando]) err.push(`Evento ${e.idEvento}: apunta a un comando que no existe (${e.idComando}).`);
  });
  const prs = new Set<string>();
  (m.propuestas ?? []).forEach((pr, i) => {
    if (!pr || typeof pr.id !== 'string') { err.push(`Propuesta ${i + 1}: formato no válido.`); return; }
    if (prs.has(pr.id)) err.push(`Propuesta repetida ${pr.id}.`); prs.add(pr.id);
    if (!regs.has(pr.registroId)) err.push(`Propuesta ${pr.id}: apunta a un registro que no existe (${pr.registroId}).`);
    if (pr.estado !== 'pendiente' && (!pr.decisor || pr.decisor === pr.creador)) err.push(`Propuesta ${pr.id}: creador y decisor tienen que ser distintos.`);
  });
  if (err.length) return { ok: false, errores: err.slice(0, 20) };
  return { ok: true, datos: m, migrada: v === 1 || !(d.revision !== undefined && Array.isArray(d.propuestas)) };
}
/** Aplica una copia o semilla ya validada conservando los antecedentes actuales (no se borran). */
export function reemplazar(actual: Datos, nuevo: Datos, ctx: Ctx, motivo: string, idComando: string): Datos {
  if (!puede(ctx.perfil, 'restaurar')) throw new Fallo(`El perfil ${ctx.perfil} no puede restaurar copias.`);
  const seq = Math.max(actual.seq, nuevo.seq) + 1;
  const ids = new Set(nuevo.eventos.map((e) => e.idEvento));
  const previos = actual.eventos.filter((e) => !ids.has(e.idEvento));
  const revision = Math.max(actual.revision, nuevo.revision) + 1;
  const marca: Evento = { idEvento: `EV-${seq}`, idComando, fecha: ctx.now.toISOString(), perfil: ctx.perfil, motivo, versionPrev: 0, versionNueva: 0, registroId: 'sistema', registroNombre: 'Sistema', tipo: 'restauración', efecto: `${motivo}: ${nuevo.colaboradores.length} fichas cargadas. Los antecedentes anteriores se conservan.` };
  const fin: Datos = {
    ...nuevo, seq, revision,
    eventos: [...previos, ...nuevo.eventos, marca],
    comandos: { ...actual.comandos, ...nuevo.comandos, [idComando]: { hash: 'restauracion', fecha: ctx.now.toISOString(), tipo: 'restaurar', entidad: 'sistema', actor: actorDe(ctx), revisionEsperada: actual.revision, estado: 'aplicado', datos: { motivo }, revisionResultante: revision } },
  };
  recalcularBase(fin);
  return fin;
}

// ---------- almacenamiento ----------
export interface Adaptador { leer(): string | null; escribir(v: string): void }
export const CLAVE = 'registro-equipo-cuz2a:datos';
export type Carga = { ok: true; datos: Datos; sembrada: boolean; migrada: boolean } | { ok: false; error: string };
/** Semilla solo si la clave no existe; un dato guardado inválido se rechaza sin tocarlo ni sembrar de nuevo. */
export function cargar(a: Adaptador, ctx: Ctx): Carga {
  let crudo: string | null;
  try { crudo = a.leer(); } catch { return { ok: false, error: 'No se pudo leer el almacenamiento del navegador.' }; }
  try {
    if (crudo === null) {
      const datos = crearSemilla(ctx.now);
      a.escribir(JSON.stringify(datos));
      return { ok: true, datos, sembrada: true, migrada: false };
    }
    const v = validarCopia({ formato: FORMATO, datos: JSON.parse(crudo) });
    if (!v.ok) return { ok: false, error: `Los datos guardados no son válidos y no se tocaron: ${v.errores[0]}` };
    if (v.migrada) a.escribir(JSON.stringify(v.datos));
    return { ok: true, datos: v.datos, sembrada: false, migrada: v.migrada };
  } catch {
    return { ok: false, error: 'No se pudo leer o guardar los datos. No se modificó nada.' };
  }
}
export const ERROR_ADAPTADOR = 'No se pudo guardar en el navegador. No se cambió nada y tu borrador sigue en pantalla.';
export function despachar(a: Adaptador, cmd: Comando, ctx: Ctx): Resultado {
  const c = cargar(a, ctx);
  if (!c.ok) return { ok: false, state: vacio(), error: c.error };
  const r = ejecutar(c.datos, cmd, ctx);
  if (!r.ok || r.duplicado) return r;
  try { a.escribir(JSON.stringify(r.state)); } catch { return { ok: false, state: c.datos, error: ERROR_ADAPTADOR }; }
  return r;
}
export function guardarReemplazo(a: Adaptador, nuevo: Datos): { ok: true } | { ok: false; error: string } {
  try { a.escribir(JSON.stringify(nuevo)); return { ok: true }; } catch { return { ok: false, error: ERROR_ADAPTADOR }; }
}
