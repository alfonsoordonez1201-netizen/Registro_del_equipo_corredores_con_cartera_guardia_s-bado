# Registro del equipo

Herramienta interna para una corredora de barrio: carteras por propiedad (con id), certificaciones, guardias de sábado, propuestas y revisión, historial inmutable y conciliación. Todo en `localStorage` (clave `registro-equipo-cuz2a:datos`, `schemaVersion` 2). Acceso local con clave escrita en código (`barrio2026`), sin verificación de identidad; los perfiles Operación, Revisor y Auditor son de demostración.

## Modelo
- **Dato editable:** fichas (colaborador), guardias, propuestas pendientes.
- **Derivado:** cartera = propiedades.length, ocupación, vencimientos, conciliación. No hay contadores guardados.
- **Histórico:** eventos y comandos (inmutables) y `base` (cartera previa a los eventos guardados).
- Transiciones de estado: Activo ⇄ Licencia, Activo/Licencia → Desvinculado (cartera 0). Licencia o desvinculación vacía las guardias futuras.
- Reglas fijas: propiedad en una sola cartera; cartera ≤ cupo; cupo 0 = sin cartera; transferir valida el destino antes de liberar el origen; quien crea una propuesta no la decide.

## Perfiles (se aplican en el motor, `src/lib/registro/domain.ts`)
Operación: flujos originales y propone. Revisor: propone, decide propuestas y agrega correcciones. Auditor: solo consulta.

## Cómo correrlo
Requiere Node 20 o superior.
1. `npm install`
2. `npm run dev` y abrí http://localhost:3100
3. Entrá con la clave `barrio2026` y elegí un perfil (Operación, Revisor o Auditor).

Vista previa en línea: se abre desde el botón «Vista previa» del proyecto (la dirección rota, por eso no se fija acá).
No hay base de datos ni servicios externos: todo queda en el navegador de cada persona.

## Datos sintéticos
Los 8 colaboradores, sus propiedades, guardias, propuestas y eventos los genera `crearSemilla()` en `src/lib/registro/domain.ts`. Son inventados, con alias del negocio y sin datos personales reales. Se crean solos la primera vez que se abre la app. Para volver a prepararlos: pantalla **Control → Restaurar datos de prueba** (conserva la numeración y deja constancia en el historial). Para empezar de cero también se puede borrar la clave `registro-equipo-cuz2a:datos` en el almacenamiento local del navegador.

## Cambiar la clave del panel
Editá la constante `CLAVE_ACCESO` en `src/lib/registro/store.tsx` (hoy `'barrio2026'`) y volvé a publicar. Es una clave simple escrita en el código: acceso local, sin verificación de identidad, no es seguridad real.

## Uso en celular
Diseñado para 360 px de ancho: tarjetas en una columna, menú que se desliza de costado.

## Pruebas
`npx tsx --test scripts/test-registro.ts` (reloj fijo 28-11-2026).

## Plazo
21 días corridos desde la asignación real (día 0). Previsto: asignar 6-12-2026, entregar 27-12-2026; si cambia la asignación, entrega = asignación + 21 (pantalla Control).
Nota: el proyecto no tiene cierres, por eso no hay cierre ni ajuste de cierre en la semilla.
