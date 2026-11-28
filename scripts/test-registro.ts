// Suite reproducible del registro: reloj fijo, comandos repetidos, fallo de adaptador, migración y restauración inválida.
// Ejecutar: npx tsx --test scripts/test-registro.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  aCsv, conciliar, crearCopia, crearSemilla, despachar, ejecutar, filtrar, proximosSabados, reemplazar, resumenPanel,
  validarCopia, cargar, type Adaptador, type Ctx, type Datos,
} from '../src/lib/registro/domain';

const NOW = new Date(2026, 10, 28, 10, 0, 0); // sábado 28-11-2026, reloj fijo
const ctx: Ctx = { now: NOW, perfil: 'Prueba' };
const memoria = (inicial: string | null = null, falla = false): Adaptador & { v: string | null } => {
  const a = { v: inicial, leer: () => a.v, escribir: (x: string) => { if (falla) throw new Error('lleno'); a.v = x; } };
  return a;
};
const por = (s: Datos, n: string) => s.colaboradores.find((c) => c.nombre.startsWith(n))!;
const run = (s: Datos, id: string, tipo: string, payload: any) => ejecutar(s, { idComando: id, tipo, payload }, ctx);

test('semilla: 8 fichas, cartera completa, cert en 20 días, licencia y guardias de 2 sábados', () => {
  const s = crearSemilla(NOW);
  assert.equal(s.colaboradores.length, 8);
  assert.ok(s.colaboradores.some((c) => c.cupo === c.propiedades.length));
  assert.equal(por(s, 'Tomás').cert!.vence, '2026-12-18');
  assert.equal(por(s, 'Francisca').estado, 'Licencia');
  assert.equal(s.guardias.filter((g) => g.colaboradorId).length, 2);
  assert.deepEqual(conciliar(s, NOW).diferencias, []);
  const r = resumenPanel(s, NOW);
  assert.equal(r.certs.length, 2); // 20 días y una vencida
  assert.ok(r.certs.some((x) => x.dias < 0));
});

test('asignar suma 1, liberar nunca baja de 0, cartera completa y estados bloquean', () => {
  let s = crearSemilla(NOW);
  const t = por(s, 'Tomás');
  const r = run(s, 'a1', 'asignar', { id: t.id, propiedadId: 'P-9001' });
  assert.ok(r.ok); s = r.state;
  assert.equal(por(s, 'Tomás').propiedades.length, 6);
  assert.equal(run(s, 'a2', 'asignar', { id: por(s, 'Camila').id }).ok, false);
  assert.equal(run(s, 'a3', 'asignar', { id: por(s, 'Francisca').id }).ok, false);
  assert.equal(run(s, 'a4', 'liberar', { id: por(s, 'Daniela').id }).ok, false);
  assert.equal(por(s, 'Daniela').propiedades.length, 0);
});

test('idempotencia: mismo idComando y datos = un efecto; datos distintos se rechazan sin escritura', () => {
  let s = crearSemilla(NOW);
  const id = por(s, 'Tomás').id;
  const r1 = run(s, 'x1', 'asignar', { id, propiedadId: 'P-9100' });
  assert.ok(r1.ok); s = r1.state;
  const r2 = run(s, 'x1', 'asignar', { id, propiedadId: 'P-9100' });
  assert.ok(r2.ok && r2.duplicado);
  assert.equal(por(r2.state, 'Tomás').propiedades.length, 6);
  const antes = JSON.stringify(s);
  const r3 = run(s, 'x1', 'asignar', { id, propiedadId: 'P-9101' });
  assert.equal(r3.ok, false);
  assert.equal(JSON.stringify(r3.state), antes);
});

test('transferir: valida destino antes de liberar origen y no duplica', () => {
  let s = crearSemilla(NOW);
  const o = por(s, 'Tomás'); const lleno = por(s, 'Camila'); const libre = por(s, 'Javiera');
  const prop = o.propiedades[0].id;
  const mal = run(s, 't1', 'transferir', { origenId: o.id, destinoId: lleno.id, propiedadId: prop });
  assert.equal(mal.ok, false);
  assert.equal(por(mal.state, 'Tomás').propiedades.length, 5);
  const bien = run(s, 't2', 'transferir', { origenId: o.id, destinoId: libre.id, propiedadId: prop });
  assert.ok(bien.ok); s = bien.state;
  assert.equal(por(s, 'Javiera').propiedades.length, 5);
  assert.equal(por(s, 'Tomás').propiedades.length, 4);
  const rep = run(s, 't2', 'transferir', { origenId: o.id, destinoId: libre.id, propiedadId: prop });
  assert.ok(rep.ok && rep.duplicado);
  const rep2 = run(s, 't3', 'transferir', { origenId: o.id, destinoId: libre.id, propiedadId: prop });
  assert.equal(rep2.ok, false); // ya no está en el origen
  assert.deepEqual(conciliar(s, NOW).diferencias, []);
});

test('revisión desactualizada conserva el estado', () => {
  const s = crearSemilla(NOW);
  const t = por(s, 'Tomás');
  const r = run(s, 'v1', 'asignar', { id: t.id, propiedadId: 'P-9200', versionEsperada: t.version + 3 });
  assert.equal(r.ok, false);
  assert.match((r as any).error, /Revisión desactualizada/);
  assert.equal(r.state, s);
});

test('formulario: nombre repetido, asignadas>cupo y corredor sin cert', () => {
  const s = crearSemilla(NOW);
  const base = { nombre: 'Camila Reyes', rol: 'Corredor/a', comunas: ['Macul'], cupo: 3, asignadas: 5, cert: '', estado: 'Activo', disponibleSabados: true, notas: '' };
  const r = run(s, 'f1', 'crear', { datos: base });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys((r as any).campos).sort(), ['asignadas', 'cert', 'nombre']);
});

test('desvincular: cartera 0 y guardias futuras liberadas; borrar limpia guardias y conserva historial', () => {
  let s = crearSemilla(NOW);
  const c = por(s, 'Camila');
  const d = run(s, 'd1', 'editar', { id: c.id, datos: { ...c, cert: c.cert!.vence, estado: 'Desvinculado' } });
  assert.ok(d.ok); s = d.state;
  assert.equal(por(s, 'Camila').propiedades.length, 0);
  assert.ok(!s.guardias.some((g) => g.colaboradorId === c.id));
  const j = por(s, 'Javiera');
  const b = run(s, 'b1', 'borrar', { id: j.id });
  assert.ok(b.ok); s = b.state;
  assert.ok(!s.colaboradores.some((x) => x.id === j.id));
  assert.ok(!s.guardias.some((g) => g.colaboradorId === j.id));
  assert.ok(s.eventos.some((e) => e.registroId === j.id && e.tipo === 'baja'));
});

test('guardias: solo activos y disponibles; correcciones crean ajuste vinculado', () => {
  let s = crearSemilla(NOW);
  const [, , , tercero] = proximosSabados(NOW, 4).concat();
  assert.equal(run(s, 'g1', 'guardia', { fecha: tercero, colaboradorId: por(s, 'Francisca').id }).ok, false);
  assert.equal(run(s, 'g2', 'guardia', { fecha: tercero, colaboradorId: por(s, 'Ignacio').id }).ok, false);
  const ok = run(s, 'g3', 'guardia', { fecha: tercero, colaboradorId: por(s, 'Matías').id });
  assert.ok(ok.ok); s = ok.state;
  const orig = s.eventos[s.eventos.length - 1];
  const n = s.eventos.length;
  const cor = run(s, 'c1', 'corregir', { idEvento: orig.idEvento, texto: 'Se asignó por error' });
  assert.ok(cor.ok);
  assert.equal(cor.state.eventos.length, n + 1);
  assert.deepEqual(cor.state.eventos[n - 1], orig);
  assert.equal(cor.state.eventos[n].vinculadoA, orig.idEvento);
});

test('fallo del adaptador conserva estado', () => {
  const ok = memoria();
  cargar(ok, ctx);
  const antes = ok.v;
  const falla: Adaptador = { leer: () => ok.v, escribir: () => { throw new Error('cuota'); } };
  const s = JSON.parse(antes!) as Datos;
  const r = despachar(falla, { idComando: 'z1', tipo: 'asignar', payload: { id: s.colaboradores[1].id } }, ctx);
  assert.equal(r.ok, false);
  assert.equal(ok.v, antes);
});

test('migración v1→v2 conserva ids; copia inválida no restaura', () => {
  const v1 = { formato: 'registro-equipo', version: 1, datos: { version: 1, colaboradores: [{ id: 'a1', nombre: 'Ana Pérez', rol: 'Tasador/a', comunas: ['Macul'], cupo: 5, propiedades: ['P-1', 'P-2'], estado: 'Activo', disponibleSabados: true, notas: '' }], guardias: [] } };
  const v = validarCopia(v1);
  assert.ok(v.ok && v.migrada);
  if (v.ok) { assert.equal(v.datos.colaboradores[0].id, 'a1'); assert.deepEqual(v.datos.colaboradores[0].propiedades, [{ id: 'P-1' }, { id: 'P-2' }]); assert.equal(v.datos.version, 2); }
  const a = memoria(); cargar(a, ctx);
  const antes = a.v;
  const mala = crearCopia(crearSemilla(NOW), NOW) as any;
  mala.datos.colaboradores[1].cupo = 99;
  assert.equal(validarCopia(mala).ok, false);
  assert.equal(validarCopia('{no json').ok, false);
  assert.equal(a.v, antes);
  const buena = validarCopia(JSON.stringify(crearCopia(crearSemilla(NOW), NOW)));
  assert.ok(buena.ok);
  if (buena.ok) {
    const s2 = reemplazar(JSON.parse(antes!), buena.datos, ctx, 'Restauración', 'r1');
    assert.ok(s2.eventos.length > buena.datos.eventos.length);
  }
});

test('conciliación detecta diferencias; CSV y filtro; indicadores vacíos sin 0%', () => {
  const s = crearSemilla(NOW);
  por(s, 'Tomás').asignadas = 99;
  assert.equal(conciliar(s, NOW).diferencias.length >= 2, true);
  assert.equal(filtrar(s.colaboradores, { q: 'tomas', rol: '' }).length, 1);
  assert.match(aCsv(s.colaboradores), /Tomás Valenzuela/);
  assert.equal(resumenPanel({ ...s, colaboradores: [] }, NOW).ocupacion, null);
});
