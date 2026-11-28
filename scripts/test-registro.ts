// Suite reproducible del registro: reloj fijo, comandos repetidos, fallo de adaptador, migración, perfiles y propuestas.
// Ejecutar: npx tsx --test scripts/test-registro.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  aCsv, cartera, conciliar, crearCopia, crearSemilla, despachar, ejecutar, entregaDesde, filtrar, proximosSabados, reemplazar,
  resumenPanel, validarCopia, cargar, type Adaptador, type Ctx, type Datos,
} from '../src/lib/registro/domain';

const NOW = new Date(2026, 10, 28, 10, 0, 0); // sábado 28-11-2026, reloj fijo
const ctx: Ctx = { now: NOW, perfil: 'Operación' };
const ctxRev: Ctx = { now: NOW, perfil: 'Revisor' };
const memoria = (inicial: string | null = null): Adaptador & { v: string | null } => {
  const a = { v: inicial, leer: () => a.v, escribir: (x: string) => { a.v = x; } };
  return a;
};
const por = (s: Datos, n: string) => s.colaboradores.find((c) => c.nombre.startsWith(n))!;
const run = (s: Datos, id: string, tipo: string, payload: any, c: Ctx = ctx) => ejecutar(s, { idComando: id, tipo, payload }, c);

test('semilla: catálogo del encargo, cantidades y guardias', () => {
  const s = crearSemilla(NOW);
  const esperado: [string, number, number, string][] = [
    ['Valentina', 12, 12, 'Activo'], ['Tomás', 7, 12, 'Activo'], ['Daniela', 9, 10, 'Activo'], ['Ignacio', 4, 10, 'Licencia'],
    ['Camila', 15, 20, 'Activo'], ['Matías', 0, 0, 'Activo'], ['Francisca', 0, 0, 'Activo'], ['Rodrigo', 0, 8, 'Desvinculado'],
  ];
  for (const [n, a, c, e] of esperado) { const f = por(s, n); assert.deepEqual([cartera(f), f.cupo, f.estado], [a, c, e], n); }
  assert.equal(por(s, 'Tomás').cert!.vence, '2026-12-18'); // 20 días
  const [g1, g2] = proximosSabados(NOW, 2);
  assert.equal(s.guardias.find((g) => g.fecha === g1)!.colaboradorId, por(s, 'Valentina').id);
  assert.equal(s.guardias.find((g) => g.fecha === g2)!.colaboradorId, por(s, 'Camila').id);
  assert.deepEqual(conciliar(s, NOW).diferencias, []);
  assert.equal(resumenPanel(s, NOW).certs.length, 1);
  assert.equal(resumenPanel(s, NOW).completas, 1);
});

test('semilla de trazabilidad: 6 comandos (5 aplicados, 1 rechazado), revisiones consecutivas y 2 propuestas', () => {
  const s = crearSemilla(NOW);
  const cs = Object.entries(s.comandos);
  assert.equal(cs.length, 6);
  const ap = cs.filter(([, c]) => c.estado === 'aplicado');
  assert.equal(ap.length, 5);
  assert.deepEqual(ap.map(([, c]) => c.revisionResultante), [1, 2, 3, 4, 5]);
  assert.equal(s.revision, 5);
  const rech = cs.filter(([, c]) => c.estado === 'rechazado');
  assert.equal(rech.length, 1);
  assert.ok(!s.eventos.some((e) => e.idComando === rech[0][0]));
  assert.equal(s.eventos.length, 5);
  assert.deepEqual(s.propuestas.map((p) => p.estado).sort(), ['pendiente', 'rechazada']);
  for (const p of s.propuestas) assert.ok(s.colaboradores.some((c) => c.id === p.registroId));
  const rec = s.propuestas.find((p) => p.estado === 'rechazada')!;
  assert.notEqual(rec.creador, rec.decisor);
  assert.equal(validarCopia(crearCopia(s, NOW)).ok, true);
});

test('caso de aceptación: Tomás 7/12, cinco asignaciones llenan y la sexta falla', () => {
  let s = crearSemilla(NOW);
  const id = por(s, 'Tomás').id;
  for (let i = 1; i <= 5; i++) { const r = run(s, `a${i}`, 'asignar', { id }); assert.ok(r.ok); s = r.state; }
  assert.equal(cartera(por(s, 'Tomás')), 12);
  const sexta = run(s, 'a6', 'asignar', { id });
  assert.equal(sexta.ok, false);
  assert.match((sexta as any).error, /Cartera completa/);
  assert.deepEqual(conciliar(s, NOW).diferencias, []);
});

test('estados y cupo 0 bloquean; liberar no baja de 0', () => {
  const s = crearSemilla(NOW);
  assert.equal(run(s, 'b1', 'asignar', { id: por(s, 'Ignacio').id }).ok, false);
  assert.equal(run(s, 'b2', 'asignar', { id: por(s, 'Matías').id }).ok, false);
  assert.equal(run(s, 'b3', 'liberar', { id: por(s, 'Matías').id }).ok, false);
});

test('idempotencia: mismo idComando y datos = un efecto; datos distintos se rechazan sin escritura', () => {
  let s = crearSemilla(NOW);
  const id = por(s, 'Tomás').id;
  const r1 = run(s, 'x1', 'asignar', { id, propiedadId: 'P-9100' });
  assert.ok(r1.ok); s = r1.state;
  const r2 = run(s, 'x1', 'asignar', { id, propiedadId: 'P-9100' });
  assert.ok(r2.ok && r2.duplicado);
  assert.equal(cartera(por(r2.state, 'Tomás')), 8);
  const antes = JSON.stringify(s);
  const r3 = run(s, 'x1', 'asignar', { id, propiedadId: 'P-9101' });
  assert.equal(r3.ok, false);
  assert.equal(JSON.stringify(r3.state), antes);
});

test('transferir con destino completo falla y conserva al responsable; repetir no duplica', () => {
  let s = crearSemilla(NOW);
  const o = por(s, 'Tomás'); const lleno = por(s, 'Valentina'); const libre = por(s, 'Daniela');
  const prop = o.propiedades[0].id;
  const mal = run(s, 't1', 'transferir', { origenId: o.id, destinoId: lleno.id, propiedadId: prop });
  assert.equal(mal.ok, false);
  assert.equal(cartera(por(mal.state, 'Tomás')), 7);
  assert.ok(por(mal.state, 'Tomás').propiedades.some((p) => p.id === prop));
  assert.equal(mal.state.eventos.length, s.eventos.length);
  const bien = run(s, 't2', 'transferir', { origenId: o.id, destinoId: libre.id, propiedadId: prop });
  assert.ok(bien.ok); s = bien.state;
  assert.equal(cartera(por(s, 'Daniela')), 10);
  assert.equal(cartera(por(s, 'Tomás')), 6);
  const rep = run(s, 't2', 'transferir', { origenId: o.id, destinoId: libre.id, propiedadId: prop });
  assert.ok(rep.ok && rep.duplicado);
  assert.equal(cartera(por(rep.state, 'Daniela')), 10);
  assert.equal(run(s, 't3', 'transferir', { origenId: o.id, destinoId: libre.id, propiedadId: prop }).ok, false);
  assert.deepEqual(conciliar(s, NOW).diferencias, []);
});

test('revisión desactualizada: conflicto explícito, ninguna escritura; global y por registro', () => {
  const s = crearSemilla(NOW);
  const t = por(s, 'Tomás');
  const r = run(s, 'v1', 'asignar', { id: t.id, propiedadId: 'P-9200', versionEsperada: t.version - 1 });
  assert.equal(r.ok, false);
  assert.match((r as any).error, /Revisión desactualizada/);
  assert.equal(r.state, s);
  const g = ejecutar(s, { idComando: 'v2', tipo: 'asignar', payload: { id: t.id }, revisionEsperada: s.revision - 1 }, ctx);
  assert.equal(g.ok, false);
  assert.match((g as any).error, /Revisión desactualizada/);
  const ok = ejecutar(s, { idComando: 'v3', tipo: 'asignar', payload: { id: t.id }, revisionEsperada: s.revision }, ctx);
  assert.ok(ok.ok);
  assert.equal(ok.state.revision, s.revision + 1);
});

test('formulario: nombre repetido, asignadas>cupo y corredor sin cert', () => {
  const s = crearSemilla(NOW);
  const base = { nombre: 'Tomás A.', rol: 'Corredor/a', comunas: ['Macul'], cupo: 3, asignadas: 5, cert: '', estado: 'Activo', disponibleSabados: true, notas: '' };
  const r = run(s, 'f1', 'crear', { datos: base });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys((r as any).campos).sort(), ['asignadas', 'cert', 'nombre']);
});

test('Licencia: guardias futuras vacías con aviso y cartera conservada; borrar conserva historial', () => {
  let s = crearSemilla(NOW);
  const v = por(s, 'Valentina');
  const d = run(s, 'd1', 'editar', { id: v.id, datos: { ...v, cert: v.cert!.vence, estado: 'Licencia' } });
  assert.ok(d.ok); s = d.state;
  assert.equal(cartera(por(s, 'Valentina')), 12);
  assert.ok(!s.guardias.some((g) => g.colaboradorId === v.id));
  assert.ok(d.eventos.some((e) => e.tipo === 'guardia' && /queda sin guardia/.test(e.efecto)));
  const dan = por(s, 'Daniela');
  const b = run(s, 'b1', 'borrar', { id: dan.id });
  assert.ok(b.ok); s = b.state;
  assert.ok(s.eventos.some((e) => e.registroId === dan.id && e.tipo === 'baja'));
  assert.deepEqual(conciliar(s, NOW).diferencias, []);
});

test('cupo menor que la cartera se rechaza al editar', () => {
  const s = crearSemilla(NOW);
  const t = por(s, 'Tomás');
  const r = run(s, 'e1', 'editar', { id: t.id, datos: { ...t, cert: t.cert!.vence, cupo: 5 } });
  assert.equal(r.ok, false);
  assert.ok((r as any).campos.cupo);
});

test('perfiles: el motor rechaza lo que el perfil no puede, aunque no haya botones', () => {
  const s = crearSemilla(NOW);
  const id = por(s, 'Tomás').id;
  const aud = run(s, 'p1', 'asignar', { id }, { now: NOW, perfil: 'Auditor' });
  assert.equal(aud.ok, false);
  assert.equal(aud.state, s);
  assert.equal(run(s, 'p2', 'asignar', { id }, ctxRev).ok, false);
  assert.equal(run(s, 'p3', 'decidir', { propuestaId: s.propuestas[0].id, decision: 'aprobar' }, ctx).ok, false);
  assert.equal(run(s, 'p4', 'corregir', { idEvento: s.eventos[0].idEvento, texto: 'ajuste' }, ctx).ok, false);
  assert.ok(run(s, 'p5', 'corregir', { idEvento: s.eventos[0].idEvento, texto: 'ajuste' }, ctxRev).ok);
  assert.throws(() => reemplazar(s, s, { now: NOW, perfil: 'Auditor' }, 'x', 'r'));
});

test('propuestas: Operación propone, Revisor decide; nadie decide la propia', () => {
  let s = crearSemilla(NOW);
  const t = por(s, 'Tomás');
  const pend = s.propuestas.find((p) => p.estado === 'pendiente')!;
  // versión de partida vieja: conflicto
  assert.equal(run(s, 'q0', 'proponer', { registroId: t.id, versionPartida: t.version - 1, cambios: { notas: 'x' }, motivo: 'prueba' }).ok, false);
  const nueva = run(s, 'q1', 'proponer', { registroId: t.id, versionPartida: t.version, cambios: { notas: 'Nota nueva' }, motivo: 'Aclarar la nota' }, ctxRev);
  assert.ok(nueva.ok); s = nueva.state;
  const mia = s.propuestas[s.propuestas.length - 1];
  const propia = run(s, 'q2', 'decidir', { propuestaId: mia.id, decision: 'aprobar' }, ctxRev);
  assert.equal(propia.ok, false);
  assert.match((propia as any).error, /no puede decidirla/);
  assert.equal(propia.state, s);
  const rec = run(s, 'q3', 'decidir', { propuestaId: pend.id, decision: 'rechazar', motivo: '' }, ctxRev);
  assert.equal(rec.ok, false);
  const ap = run(s, 'q4', 'decidir', { propuestaId: pend.id, decision: 'aprobar', motivo: 'Tiene espacio' }, ctxRev);
  assert.ok(ap.ok); s = ap.state;
  assert.equal(por(s, 'Tomás').cupo, 14);
  const p = s.propuestas.find((x) => x.id === pend.id)!;
  assert.equal(p.estado, 'aprobada');
  assert.notEqual(p.creador, p.decisor);
  assert.equal(run(s, 'q5', 'decidir', { propuestaId: pend.id, decision: 'rechazar', motivo: 'tarde' }, ctxRev).ok, false);
  assert.deepEqual(conciliar(s, NOW).diferencias, []);
});

test('propuesta desactualizada: si la ficha cambió, no se aprueba', () => {
  let s = crearSemilla(NOW);
  const pend = s.propuestas.find((p) => p.estado === 'pendiente')!;
  const a = run(s, 'r1', 'asignar', { id: pend.registroId });
  assert.ok(a.ok); s = a.state;
  const r = run(s, 'r2', 'decidir', { propuestaId: pend.id, decision: 'aprobar' }, ctxRev);
  assert.equal(r.ok, false);
  assert.match((r as any).error, /Revisión desactualizada/);
});

test('fallo del adaptador conserva estado y reintentar guarda una sola operación', () => {
  const ok = memoria();
  cargar(ok, ctx);
  const antes = ok.v;
  let falla = true;
  const a: Adaptador = { leer: () => ok.v, escribir: (x) => { if (falla) throw new Error('cuota'); ok.v = x; } };
  const s = JSON.parse(antes!) as Datos;
  const cmd = { idComando: 'z1', tipo: 'asignar', payload: { id: por(s, 'Tomás').id } };
  const r = despachar(a, cmd, ctx);
  assert.equal(r.ok, false);
  assert.equal(ok.v, antes);
  falla = false;
  assert.ok(despachar(a, cmd, ctx).ok);
  const dup = despachar(a, cmd, ctx);
  assert.ok(dup.ok && dup.duplicado);
  const g = JSON.parse(ok.v!) as Datos;
  assert.equal(cartera(por(g, 'Tomás')), 8);
  assert.equal(g.eventos.filter((e) => e.idComando === 'z1').length, 1);
});

test('semilla solo si no existe la clave: una lista vacía guardada no se resiembra', () => {
  const a = memoria(JSON.stringify({ ...crearSemilla(NOW), colaboradores: [], guardias: [], eventos: [], comandos: {}, propuestas: [], base: {} }));
  const c = cargar(a, ctx);
  assert.ok(c.ok && !c.sembrada && c.datos.colaboradores.length === 0);
  const corrupto = memoria('{"schemaVersion":');
  assert.equal(cargar(corrupto, ctx).ok, false);
  assert.equal(corrupto.v, '{"schemaVersion":');
});

const v1 = () => ({
  schemaVersion: 1,
  colaboradores: [
    { id: 'a1', nombre: 'Ana Pérez', rol: 'Corredor/a', comunas: ['Macul'], cupo: 5, asignadas: 2, propiedades: ['P-1', 'P-2'], cert: { vence: '2027-01-10' }, estado: 'Activo', disponibleSabados: true, notas: '' },
    { id: 'a2', nombre: 'Beto Sosa', rol: 'Captador/a', comunas: ['Ñuñoa'], cupo: 0, asignadas: 0, estado: 'Activo', disponibleSabados: false, notas: '' },
  ],
  guardias: [{ fecha: '2026-12-05', colaboradorId: 'a1' }],
});

test('migración v1→v2 conserva ids y cantidades; copias inválidas no restauran nada', () => {
  const v = validarCopia(v1());
  assert.ok(v.ok && v.migrada);
  if (v.ok) {
    assert.equal(v.datos.schemaVersion, 2);
    assert.equal(v.datos.revision, 1);
    assert.deepEqual(v.datos.eventos, []);
    assert.deepEqual(v.datos.comandos, {});
    assert.deepEqual(v.datos.colaboradores.map((c) => [c.id, cartera(c)]), [['a1', 2], ['a2', 0]]);
    assert.deepEqual(v.datos.colaboradores[0].propiedades, [{ id: 'P-1' }, { id: 'P-2' }]);
    assert.deepEqual(conciliar(v.datos, NOW).diferencias, []);
  }
  const a = memoria(); cargar(a, ctx);
  const antes = a.v;
  const refMala = v1(); refMala.guardias[0].colaboradorId = 'zz';
  const dup = v1(); dup.colaboradores[1].id = 'a1';
  const propDup = v1(); (propDup.colaboradores[1] as any).propiedades = ['P-1']; propDup.colaboradores[1].cupo = 2;
  for (const mala of [refMala, dup, propDup, { schemaVersion: 7, colaboradores: [] }, '{"schemaVersion":1,"colabor', 'null']) {
    assert.equal(validarCopia(mala).ok, false);
  }
  assert.equal(a.v, antes);
  const cp = crearCopia(crearSemilla(NOW), NOW) as any;
  cp.datos.colaboradores[1].cupo = 99;
  cp.datos.colaboradores[2].propiedades.push({ id: cp.datos.colaboradores[1].propiedades[0].id });
  assert.equal(validarCopia(cp).ok, false);
  const refEvento = crearCopia(crearSemilla(NOW), NOW) as any;
  refEvento.datos.eventos[0].idComando = 'no-existe';
  assert.equal(validarCopia(refEvento).ok, false);
  const buena = validarCopia(JSON.stringify(crearCopia(crearSemilla(NOW), NOW)));
  assert.ok(buena.ok && !buena.migrada);
  if (buena.ok) {
    const s2 = reemplazar(JSON.parse(antes!), buena.datos, ctx, 'Restauración', 'r1');
    assert.ok(s2.eventos.length > buena.datos.eventos.length);
    assert.deepEqual(conciliar(s2, NOW).diferencias, []);
  }
});

test('conciliación detecta diferencias sin ocultarlas; CSV y filtro; ocupación vacía = null', () => {
  const s = crearSemilla(NOW);
  por(s, 'Tomás').propiedades.push({ id: 'P-fuera' }); // cambio sin evento
  const c = conciliar(s, NOW);
  assert.ok(c.diferencias.length >= 3);
  assert.ok(c.diferencias.some((d) => d.registro === 'Tomás A.'));
  assert.equal(filtrar(s.colaboradores, { q: 'tomas', rol: '' }).length, 1);
  assert.match(aCsv(s.colaboradores), /Tomás A\./);
  assert.equal(resumenPanel({ ...s, colaboradores: [] }, NOW).ocupacion, null);
});

test('plazo: asignación prevista 6-12-2026 + 21 días = 27-12-2026', () => {
  assert.equal(entregaDesde('2026-12-06'), '2026-12-27');
  assert.equal(entregaDesde('2026-12-10'), '2026-12-31');
  assert.equal(entregaDesde('mañana'), null);
});
