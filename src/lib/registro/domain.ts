// Dominio puro del registro del equipo: sin React ni almacenamiento, para poder probarlo con reloj fijo.

export const ROLES = [
  'Corredor/a',
  'Tasador/a',
  'Captador/a',
  'Asistente comercial',
  'Coordinador/a administrativo/a',
] as const;
export const COMUNAS = [
  'Providencia', 'Ñuñoa', 'La Reina', 'Las Condes', 'Vitacura', 'Macul', 'Peñalolén',
  'La Florida', 'Maipú', 'Santiago Centro', 'Recoleta', 'San Miguel',
] as const;
export const ESTADOS = ['Activo', 'Licencia', 'Desvinculado'] as const;
export type Estado = (typeof ESTADOS)[number];

export const FORMATO = 'registro-equipo';
export const VERSION_DATOS = 2;

export interface Colaborador {
  id: string;
  nombre: string;
  rol: string;
  comunas: string[];
  cupo: number;
  /** Contador guardado; la conciliación lo compara con propiedades.length (registro fuente). */
  asignadas: number;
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
  vinculadoA?: string;
}
export interface Datos {
  version: 2;
  seq: number;
  colaboradores: Colaborador[];
  guardias: Guardia[];
  eventos: Evento[];
  comandos: Record<string, { hash: string; fecha: string }>;
}
export interface Ctx { now: Date; perfil: string }
export interface Comando { idComando: string; tipo: string; payload: any }
export type Resultado =
  | { ok: true; state: Datos; duplicado: boolean; eventos: Evento[] }
  | { ok: false; state: Datos; error: string; campos?: Record<string, string> };

export class Fallo extends Error {
  campos?: Record<string, string>;
  constructor(m: string, campos?: Record<string, string>) { super(m); this.campos = campos; }
}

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
export const vacio = (seq = 1000): Datos => ({ version: 2, seq, colaboradores: [], guardias: [], eventos: [], comandos: {} });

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
    e.nombre = 'Ya existe una ficha con ese nombre.';
  const rol = String(f.rol ?? '');
  if (!(ROLES as readonly string[]).includes(rol)) e.rol = 'Elija un rol de la lista.';
  const comunas = Array.isArray(f.comunas) ? (f.comunas as string[]) : [];
  if (comunas.length < 1) e.comunas = 'Elija al menos una comuna.';
  else if (comunas.some((c) => !(COMUNAS as readonly string[]).includes(c))) e.comunas = 'Hay comunas fuera de la lista.';
  const cupo = entero(f.cupo);
  if (!(cupo >= 0 && cupo <= 25)) e.cupo = 'El cupo debe ser un entero entre 0 y 25.';
  const asignadas = entero(f.asignadas);
  if (!(asignadas >= 0)) e.asignadas = 'Las asignadas deben ser un entero desde 0.';
  else if (cupo >= 0 && asignadas > cupo) e.asignadas = `Las asignadas (${asignadas}) no pueden superar el cupo (${cupo}).`;
  const vence = typeof f.cert === 'string' ? f.cert.trim() : '';
  if (vence === '') { if (rol === 'Corredor/a') e.cert = 'Un corredor o corredora debe tener certificación con vencimiento.'; }
  else if (!fechaValida(vence)) e.cert = 'Fecha de vencimiento no válida.';
  const estado = String(f.estado ?? '');
  if (!(ESTADOS as readonly string[]).includes(estado)) e.estado = 'Elija un estado.';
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

function getColab(s: Datos, id: unknown): Colaborador {
  const c = s.colaboradores.find((x) => x.id === id);
  if (!c) throw new Fallo('La ficha ya no existe.');
  return c;
}
function revisar(c: Colaborador, esperada: unknown) {
  if (esperada === undefined || esperada === null) return;
  if (c.version !== esperada)
    throw new Fallo(`Revisión desactualizada: «${c.nombre}» está en la versión ${c.version} y se esperaba la ${esperada}. Recargue la ficha e intente de nuevo.`);
}
const nuevaProp = (s: Datos) => `P-${++s.seq}`;
const propEnUso = (s: Datos, id: string) => s.colaboradores.some((c) => c.propiedades.some((p) => p.id === id));
const elegible = (c?: Colaborador) => !!c && c.estado === 'Activo' && c.disponibleSabados;
const primero = (e: Record<string, string>) => Object.values(e)[0];

function liberarGuardias(s: Datos, colabId: string, desde: string | null, push: (b: Borrador) => void, nombre: string) {
  for (const g of s.guardias) {
    if (g.colaboradorId === colabId && (desde === null || g.fecha >= desde)) {
      g.colaboradorId = null;
      g.version++;
      push({ registroId: `guardia:${g.fecha}`, registroNombre: `Guardia ${fmtFecha(g.fecha)}`, tipo: 'guardia', versionPrev: g.version - 1, versionNueva: g.version, efecto: `Guardia liberada: ${nombre} ya no la cubre.` });
    }
  }
}

function manejar(s: Datos, cmd: Comando, ctx: Ctx, push: (b: Borrador) => void) {
  const p = cmd.payload ?? {};
  switch (cmd.tipo) {
    case 'crear': {
      const { errores, datos } = validarColab(p.datos ?? {}, s);
      if (Object.keys(errores).length) throw new Fallo(`Requisito inválido: ${primero(errores)}`, errores);
      const id = `c-${++s.seq}`;
      const n = datos.estado === 'Desvinculado' ? 0 : datos.asignadas;
      const propiedades = Array.from({ length: n }, () => ({ id: nuevaProp(s) }));
      s.colaboradores.push({ ...datos, id, propiedades, asignadas: n, version: 1 });
      push({ registroId: id, registroNombre: datos.nombre, tipo: 'alta', versionPrev: 0, versionNueva: 1, efecto: `Alta de ficha (${datos.rol}, ${datos.estado}, cartera ${n}/${datos.cupo}).` });
      return;
    }
    case 'editar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      const { errores, datos } = validarColab(p.datos ?? {}, s, c.id);
      if (Object.keys(errores).length) throw new Fallo(`Requisito inválido: ${primero(errores)}`, errores);
      const antes = clonar(c);
      const nombreAntes = c.nombre;
      const efectos: string[] = [];
      const desv = datos.estado === 'Desvinculado';
      const n = desv ? 0 : datos.asignadas;
      if (n < c.propiedades.length) c.propiedades = c.propiedades.slice(0, n);
      while (c.propiedades.length < n) c.propiedades.push({ id: nuevaProp(s) });
      Object.assign(c, { nombre: datos.nombre, rol: datos.rol, comunas: datos.comunas, cupo: datos.cupo, cert: datos.cert, estado: datos.estado, disponibleSabados: datos.disponibleSabados, notas: datos.notas, asignadas: n });
      c.version++;
      const cambios = (['nombre', 'rol', 'comunas', 'cupo', 'cert', 'estado', 'disponibleSabados', 'notas'] as const).filter((k) => estable(antes[k]) !== estable(c[k]));
      if (antes.asignadas !== n) cambios.push('asignadas' as never);
      efectos.push(cambios.length ? `Campos modificados: ${cambios.join(', ')}.` : 'Sin cambios de contenido.');
      if (desv && antes.estado !== 'Desvinculado') efectos.push(`Desvinculación: cartera en 0 (${antes.propiedades.length} propiedades liberadas).`);
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'edición', versionPrev: antes.version, versionNueva: c.version, efecto: efectos.join(' ') });
      if (desv && antes.estado !== 'Desvinculado') liberarGuardias(s, c.id, hoyISO(ctx.now), push, nombreAntes);
      return;
    }
    case 'asignar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      if (c.estado !== 'Activo') throw new Fallo(`Requisito inválido: «${c.nombre}» está en ${c.estado} y no acepta asignaciones.`);
      if (c.propiedades.length >= c.cupo) throw new Fallo(`Requisito inválido: la cartera de «${c.nombre}» está completa (${c.propiedades.length}/${c.cupo}).`);
      const raw = typeof p.propiedadId === 'string' ? p.propiedadId.trim() : '';
      if (raw && !/^[A-Za-z0-9-]{3,20}$/.test(raw)) throw new Fallo('Requisito inválido: el id de propiedad usa 3 a 20 letras, números o guiones.', { propiedadId: 'Use 3 a 20 letras, números o guiones.' });
      if (raw && propEnUso(s, raw)) throw new Fallo(`Requisito inválido: la propiedad ${raw} ya está asignada.`, { propiedadId: 'Esa propiedad ya está asignada.' });
      const id = raw || nuevaProp(s);
      c.propiedades.push({ id });
      c.asignadas = c.propiedades.length;
      c.version++;
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'asignación', versionPrev: c.version - 1, versionNueva: c.version, efecto: `Propiedad ${id} asignada (${c.asignadas}/${c.cupo}).` });
      return;
    }
    case 'liberar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      if (c.propiedades.length === 0) throw new Fallo(`Requisito inválido: «${c.nombre}» ya tiene 0 propiedades.`);
      const id = p.propiedadId ?? c.propiedades[c.propiedades.length - 1].id;
      if (!c.propiedades.some((x) => x.id === id)) throw new Fallo(`Requisito inválido: la propiedad ${id} no está en la cartera de «${c.nombre}».`);
      c.propiedades = c.propiedades.filter((x) => x.id !== id);
      c.asignadas = c.propiedades.length;
      c.version++;
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'liberación', versionPrev: c.version - 1, versionNueva: c.version, efecto: `Propiedad ${id} liberada (${c.asignadas}/${c.cupo}).` });
      return;
    }
    case 'transferir': {
      const o = getColab(s, p.origenId);
      const d = getColab(s, p.destinoId);
      revisar(o, p.versionEsperada);
      if (o.id === d.id) throw new Fallo('Requisito inválido: el origen y el destino son la misma persona.');
      if (!o.propiedades.some((x) => x.id === p.propiedadId)) throw new Fallo(`Requisito inválido: la propiedad ${p.propiedadId} no está en la cartera de «${o.nombre}».`);
      if (d.estado !== 'Activo') throw new Fallo(`Requisito inválido: «${d.nombre}» está en ${d.estado} y no acepta asignaciones.`);
      if (d.propiedades.length >= d.cupo) throw new Fallo(`Requisito inválido: la cartera de «${d.nombre}» está completa (${d.propiedades.length}/${d.cupo}). Se conserva la cartera de «${o.nombre}».`);
      o.propiedades = o.propiedades.filter((x) => x.id !== p.propiedadId);
      o.asignadas = o.propiedades.length;
      d.propiedades.push({ id: p.propiedadId });
      d.asignadas = d.propiedades.length;
      o.version++; d.version++;
      push({ registroId: o.id, registroNombre: o.nombre, tipo: 'transferencia', versionPrev: o.version - 1, versionNueva: o.version, efecto: `Propiedad ${p.propiedadId} transferida a ${d.nombre} (${o.asignadas}/${o.cupo}).` });
      push({ registroId: d.id, registroNombre: d.nombre, tipo: 'transferencia', versionPrev: d.version - 1, versionNueva: d.version, efecto: `Propiedad ${p.propiedadId} recibida de ${o.nombre} (${d.asignadas}/${d.cupo}).` });
      return;
    }
    case 'borrar': {
      const c = getColab(s, p.id);
      revisar(c, p.versionEsperada);
      s.colaboradores = s.colaboradores.filter((x) => x.id !== c.id);
      push({ registroId: c.id, registroNombre: c.nombre, tipo: 'baja', versionPrev: c.version, versionNueva: c.version + 1, efecto: `Ficha borrada (tenía ${c.propiedades.length} propiedades). Los antecedentes se conservan.` });
      liberarGuardias(s, c.id, null, push, c.nombre);
      return;
    }
    case 'guardia': {
      const fechas = proximosSabados(ctx.now, 4);
      if (!fechaValida(p.fecha) || !fechas.includes(p.fecha)) throw new Fallo('Requisito inválido: solo se asignan los próximos 4 sábados.');
      let g = s.guardias.find((x) => x.fecha === p.fecha);
      if (!g) { g = { fecha: p.fecha, colaboradorId: null, version: 0 }; s.guardias.push(g); }
      if (p.versionEsperada !== undefined && p.versionEsperada !== g.version)
        throw new Fallo(`Revisión desactualizada: la guardia del ${fmtFecha(g.fecha)} está en la versión ${g.version} y se esperaba la ${p.versionEsperada}.`);
      let nombre = 'sin guardia';
      if (p.colaboradorId) {
        const c = getColab(s, p.colaboradorId);
        if (!elegible(c)) throw new Fallo(`Requisito inválido: «${c.nombre}» no está activo/a y disponible para sábados.`);
        nombre = c.nombre;
      }
      if (g.colaboradorId === (p.colaboradorId ?? null)) throw new Fallo('Requisito inválido: esa guardia ya tiene esa asignación.');
      g.colaboradorId = p.colaboradorId ?? null;
      g.version++;
      push({ registroId: `guardia:${g.fecha}`, registroNombre: `Guardia ${fmtFecha(g.fecha)}`, tipo: 'guardia', versionPrev: g.version - 1, versionNueva: g.version, efecto: p.colaboradorId ? `Guardia asignada a ${nombre}.` : 'Guardia dejada sin asignar.' });
      return;
    }
    case 'corregir': {
      const orig = s.eventos.find((e) => e.idEvento === p.idEvento);
      if (!orig) throw new Fallo('Requisito inválido: el evento a corregir no existe.');
      const texto = typeof p.texto === 'string' ? p.texto.trim() : '';
      if (texto.length < 3 || texto.length > 200) throw new Fallo('Requisito inválido: la corrección debe tener entre 3 y 200 caracteres.', { texto: 'Entre 3 y 200 caracteres.' });
      push({ registroId: orig.registroId, registroNombre: orig.registroNombre, tipo: 'ajuste', versionPrev: orig.versionNueva, versionNueva: orig.versionNueva, efecto: `Corrección del evento ${orig.idEvento}: ${texto}`, vinculadoA: orig.idEvento, motivo: 'Corrección' });
      return;
    }
    default:
      throw new Fallo(`Comando desconocido: ${cmd.tipo}`);
  }
}

export function ejecutar(s: Datos, cmd: Comando, ctx: Ctx): Resultado {
  const fallo = (error: string, campos?: Record<string, string>): Resultado => ({ ok: false, state: s, error, campos });
  if (!cmd || typeof cmd.idComando !== 'string' || !cmd.idComando.trim() || cmd.idComando.length > 100) return fallo('Falta el id del comando.');
  const h = hash(estable({ tipo: cmd.tipo, payload: cmd.payload }));
  const previo = s.comandos[cmd.idComando];
  if (previo) {
    if (previo.hash === h) return { ok: true, state: s, duplicado: true, eventos: [] };
    return fallo(`El id de comando ${cmd.idComando} ya se usó con datos distintos: se rechazó sin escribir nada.`);
  }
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
  d.comandos[cmd.idComando] = { hash: h, fecha: ctx.now.toISOString() };
  return { ok: true, state: d, duplicado: false, eventos: nuevos };
}

// ---------- semilla ----------
export function crearSemilla(now: Date, prefijo = 'semilla', seq = 1000, perfil = 'Sistema'): Datos {
  const hoy = hoyISO(now);
  const f = (o: Partial<FormColab>): FormColab => ({ nombre: '', rol: 'Corredor/a', comunas: [], cupo: 8, asignadas: 0, cert: '', estado: 'Activo', disponibleSabados: true, notas: '', ...o });
  const fichas = [
    f({ nombre: 'Camila Reyes', rol: 'Corredor/a', comunas: ['Providencia', 'Ñuñoa'], cupo: 6, asignadas: 6, cert: sumarDias(hoy, 120), notas: 'Cartera completa; lidera arriendos de Providencia.' }),
    f({ nombre: 'Tomás Valenzuela', rol: 'Corredor/a', comunas: ['Las Condes', 'Vitacura'], cupo: 8, asignadas: 5, cert: sumarDias(hoy, 20), notas: 'Renovar certificación este mes.' }),
    f({ nombre: 'Javiera Soto', rol: 'Tasador/a', comunas: ['Ñuñoa', 'Macul', 'La Reina'], cupo: 10, asignadas: 4, cert: sumarDias(hoy, 200) }),
    f({ nombre: 'Ignacio Muñoz', rol: 'Captador/a', comunas: ['Maipú', 'Santiago Centro'], cupo: 12, asignadas: 9, disponibleSabados: false, notas: 'No trabaja sábados.' }),
    f({ nombre: 'Francisca Araya', rol: 'Corredor/a', comunas: ['La Florida', 'Peñalolén'], cupo: 8, asignadas: 3, cert: sumarDias(hoy, 45), estado: 'Licencia', notas: 'Licencia médica hasta fin de mes.' }),
    f({ nombre: 'Matías Fuentes', rol: 'Asistente comercial', comunas: ['Providencia'], cupo: 5, asignadas: 2 }),
    f({ nombre: 'Daniela Cortés', rol: 'Coordinador/a administrativo/a', comunas: ['Santiago Centro', 'Recoleta'], cupo: 4, asignadas: 0, cert: sumarDias(hoy, -5), notas: 'Certificación vencida: pendiente de renovación.' }),
    f({ nombre: 'Rodrigo Pizarro', rol: 'Corredor/a', comunas: ['San Miguel'], cupo: 6, asignadas: 0, cert: sumarDias(hoy, -40), estado: 'Desvinculado', notas: 'Se retiró de la corredora.' }),
  ];
  const ctx: Ctx = { now, perfil };
  let s = vacio(seq);
  const run = (tipo: string, payload: any, i: string) => {
    const r = ejecutar(s, { idComando: `${prefijo}-${i}`, tipo, payload: { ...payload, motivo: 'Datos de prueba' } }, ctx);
    if (r.ok) s = r.state;
  };
  fichas.forEach((d, i) => run('crear', { datos: d }, `c${i + 1}`));
  const [s1, s2] = proximosSabados(now, 2);
  run('guardia', { fecha: s1, colaboradorId: s.colaboradores[0].id }, 'g1');
  run('guardia', { fecha: s2, colaboradorId: s.colaboradores[2].id }, 'g2');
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
  const asigAct = act.reduce((a, c) => a + c.propiedades.length, 0);
  return {
    activos: act.length,
    licencia: s.colaboradores.filter((c) => c.estado === 'Licencia').length,
    desvinculados: s.colaboradores.filter((c) => c.estado === 'Desvinculado').length,
    asignadas: s.colaboradores.reduce((a, c) => a + c.propiedades.length, 0),
    completas: s.colaboradores.filter((c) => c.estado !== 'Desvinculado' && c.cupo > 0 && c.propiedades.length === c.cupo).length,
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
  const filas = cs.map((c) => [c.nombre, c.rol, c.comunas.join('; '), c.cupo, c.propiedades.length, c.estado, c.cert?.vence ?? '', c.disponibleSabados ? 'Sí' : 'No', c.notas]);
  return '﻿' + [cab, ...filas].map((r) => r.map(celda).join(',')).join('\r\n');
}

// ---------- conciliación ----------
export interface Diferencia { regla: string; registro: string; esperado: string; registrado: string }
export function conciliar(s: Datos, now: Date) {
  const dif: Diferencia[] = [];
  let comprobaciones = 0;
  const chk = (ok: boolean, d: Diferencia) => { comprobaciones++; if (!ok) dif.push(d); };
  const hoy = hoyISO(now);
  const vistas = new Map<string, string>();
  for (const c of s.colaboradores) {
    chk(c.asignadas === c.propiedades.length, { regla: 'Contador de asignadas = propiedades registradas', registro: c.nombre, esperado: String(c.propiedades.length), registrado: String(c.asignadas) });
    chk(c.propiedades.length <= c.cupo, { regla: 'Propiedades ≤ cupo', registro: c.nombre, esperado: `≤ ${c.cupo}`, registrado: String(c.propiedades.length) });
    chk(c.estado !== 'Desvinculado' || c.propiedades.length === 0, { regla: 'Desvinculado con cartera en 0', registro: c.nombre, esperado: '0', registrado: String(c.propiedades.length) });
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
  const r = resumenPanel(s, now);
  const sumaFuente = s.colaboradores.reduce((a, c) => a + c.propiedades.length, 0);
  const sumaContador = s.colaboradores.reduce((a, c) => a + c.asignadas, 0);
  chk(r.asignadas === sumaContador, { regla: 'Total del panel = suma de contadores', registro: 'Panel', esperado: String(sumaFuente), registrado: String(sumaContador) });
  chk(r.activos + r.licencia + r.desvinculados === s.colaboradores.length, { regla: 'Activos + licencia + desvinculados = fichas', registro: 'Panel', esperado: String(s.colaboradores.length), registrado: String(r.activos + r.licencia + r.desvinculados) });
  return { comprobaciones, diferencias: dif, fuente: { fichas: s.colaboradores.length, propiedades: sumaFuente, contadores: sumaContador } };
}

// ---------- copia, migración y restauración ----------
export function crearCopia(s: Datos, now: Date) {
  return { formato: FORMATO, version: VERSION_DATOS, exportadoEn: now.toISOString(), datos: s };
}
export function migrar(raw: any): Datos {
  if (raw.version === 2) return raw as Datos;
  // v1: propiedades como lista de ids (texto) o un número, certVence plano, sin versiones ni historial.
  let seq = 1000;
  const cols: Colaborador[] = raw.colaboradores.map((o: any) => {
    const propiedades = Array.isArray(o.propiedades)
      ? o.propiedades.map((x: any) => ({ id: String(typeof x === 'object' ? x.id : x) }))
      : Array.from({ length: Number(o.propiedades) || 0 }, () => ({ id: `P-${++seq}` }));
    return {
      id: o.id, nombre: o.nombre, rol: o.rol, comunas: o.comunas ?? [], cupo: o.cupo, asignadas: propiedades.length, propiedades,
      cert: o.cert ?? (o.certVence ? { vence: o.certVence } : null), estado: o.estado ?? 'Activo',
      disponibleSabados: !!o.disponibleSabados, notas: o.notas ?? '', version: 1,
    };
  });
  return {
    version: 2, seq, colaboradores: cols,
    guardias: (raw.guardias ?? []).map((g: any) => ({ fecha: g.fecha, colaboradorId: g.colaboradorId ?? null, version: 1 })),
    eventos: [], comandos: {},
  };
}
export function validarCopia(entrada: unknown): { ok: true; datos: Datos; migrada: boolean } | { ok: false; errores: string[] } {
  const err: string[] = [];
  let o: any = entrada;
  if (typeof entrada === 'string') { try { o = JSON.parse(entrada); } catch { return { ok: false, errores: ['El archivo no es un JSON válido.'] }; } }
  if (!o || typeof o !== 'object') return { ok: false, errores: ['La copia está vacía o tiene un formato desconocido.'] };
  if (o.formato !== FORMATO) err.push(`El formato debe ser «${FORMATO}».`);
  const d = o.datos;
  if (!d || typeof d !== 'object') return { ok: false, errores: [...err, 'Faltan los datos de la copia.'] };
  if (d.version !== 1 && d.version !== 2) return { ok: false, errores: [...err, `Versión de datos no soportada: ${String(d.version)}.`] };
  if (!Array.isArray(d.colaboradores)) err.push('Faltan las fichas del equipo.');
  if (d.guardias !== undefined && !Array.isArray(d.guardias)) err.push('Las guardias no tienen el formato esperado.');
  if (d.version === 2 && (!Array.isArray(d.eventos) || typeof d.comandos !== 'object' || d.comandos === null || typeof d.seq !== 'number')) err.push('Faltan el historial o los contadores internos.');
  if (err.length) return { ok: false, errores: err };
  let m: Datos;
  try { m = migrar(d); } catch { return { ok: false, errores: ['No se pudo migrar la copia a la versión actual.'] }; }
  const ids = new Set<string>(); const nombres = new Set<string>(); const props = new Set<string>();
  m.colaboradores.forEach((c, i) => {
    const et = `Ficha ${i + 1}`;
    if (!c || typeof c !== 'object') { err.push(`${et}: no es un objeto.`); return; }
    if (typeof c.id !== 'string' || !c.id) err.push(`${et}: falta el id.`); else if (ids.has(c.id)) err.push(`${et}: id repetido ${c.id}.`); else ids.add(c.id);
    const { errores } = validarColab({ ...c, comunas: c.comunas, cert: c.cert?.vence ?? '' }, vacio());
    delete errores.nombre;
    if (typeof c.nombre !== 'string' || c.nombre.trim().length < 3) err.push(`${et}: nombre no válido.`);
    else if (nombres.has(plegar(c.nombre))) err.push(`${et}: nombre repetido «${c.nombre}».`); else nombres.add(plegar(c.nombre));
    for (const msg of Object.values(errores)) err.push(`${et} (${c.nombre}): ${msg}`);
    if (!Array.isArray(c.propiedades) || c.propiedades.some((p) => !p || typeof p.id !== 'string')) err.push(`${et}: la cartera no tiene el formato esperado.`);
    else {
      if (c.propiedades.length > c.cupo) err.push(`${et} (${c.nombre}): más propiedades que cupo.`);
      for (const p of c.propiedades) { if (props.has(p.id)) err.push(`Propiedad ${p.id} repetida en varias carteras.`); props.add(p.id); }
    }
    if (typeof c.version !== 'number') err.push(`${et}: falta la versión.`);
  });
  (m.guardias ?? []).forEach((g, i) => { if (!g || !fechaValida(g.fecha)) err.push(`Guardia ${i + 1}: fecha no válida.`); });
  (m.eventos ?? []).forEach((e, i) => { if (!e || typeof e.idEvento !== 'string' || typeof e.idComando !== 'string') err.push(`Evento ${i + 1}: formato no válido.`); });
  if (err.length) return { ok: false, errores: err.slice(0, 20) };
  return { ok: true, datos: m, migrada: d.version === 1 };
}
/** Aplica una copia o semilla ya validada conservando los antecedentes actuales (no se borran). */
export function reemplazar(actual: Datos, nuevo: Datos, ctx: Ctx, motivo: string, idComando: string): Datos {
  const seq = Math.max(actual.seq, nuevo.seq) + 1;
  const ids = new Set(nuevo.eventos.map((e) => e.idEvento));
  const previos = actual.eventos.filter((e) => !ids.has(e.idEvento));
  const marca: Evento = { idEvento: `EV-${seq}`, idComando, fecha: ctx.now.toISOString(), perfil: ctx.perfil, motivo, versionPrev: 0, versionNueva: 0, registroId: 'sistema', registroNombre: 'Sistema', tipo: 'restauración', efecto: `${motivo}: ${nuevo.colaboradores.length} fichas cargadas. Los antecedentes anteriores se conservan.` };
  return { ...nuevo, seq, eventos: [...previos, ...nuevo.eventos, marca], comandos: { ...actual.comandos, ...nuevo.comandos, [idComando]: { hash: 'restauracion', fecha: ctx.now.toISOString() } } };
}

// ---------- almacenamiento ----------
export interface Adaptador { leer(): string | null; escribir(v: string): void }
export const CLAVE = 'registro-equipo-cuz2a:datos';
export type Carga = { ok: true; datos: Datos; sembrada: boolean; migrada: boolean } | { ok: false; error: string };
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
export const ERROR_ADAPTADOR = 'No se pudo guardar en el navegador. No se cambió nada y su borrador sigue en pantalla.';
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
