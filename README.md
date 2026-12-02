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

## Configuración (todo en `src/lib/registro/domain.ts` salvo lo indicado)
- **Roles:** constante `ROLES` (hoy Corredor/a, Asistente de arriendos, Captador/a, Fotógrafo/a externo/a). Agregá o quitá nombres de la lista; el formulario y la validación la usan.
- **Comunas:** constante `COMUNAS` (Ñuñoa, Providencia, La Reina, Macul, Santiago Centro). Misma lógica que los roles.
- **Sábados visibles:** `proximosSabados(now, n = 4)` y el control de `guardia` (busca «los próximos 4 sábados», `proximosSabados(ctx.now, 4)`). Cambiá el 4 en ambos lugares; la pantalla Guardias muestra los que devuelve esa función.
- **Aviso de 30 días:** el umbral `<= 30` en la función de vencimientos (`diasHasta(c.cert.vence, now) <= 30`) y en los textos de `src/components/registro/panel.tsx` y `equipo.tsx`. Cambiá el número y el título del panel.
- Horarios de oficina: constante `OFICINA`.
Después de cambiar algo, corré las pruebas y volvé a publicar.

## Recorrido de demostración por etapas
1. **Entrada:** clave `barrio2026`, perfil Operación. Se ve el aviso «Acceso local, sin verificación de identidad».
2. **Panel:** contadores, propuestas pendientes, certificaciones por vencer y próxima guardia.
3. **Equipo:** buscá por nombre, filtrá por rol, abrí una ficha. Asigná una propiedad con id a un corredor con cupo libre.
4. **Transferencia:** transferí propiedades de un corredor a otro; si el destino no puede, no pasa nada (ver más abajo).
5. **Guardias:** asigná un sábado a alguien activo y disponible; pasar a Licencia lo libera.
6. **Propuestas:** como Operación proponé un cambio; cambiá a Revisor y aprobalo o rechazalo (quien propone no decide).
7. **Historial:** cada paso quedó como evento inmutable; como Revisor agregá una corrección vinculada.
8. **Control:** conciliación, CSV, copia JSON, restaurar copia y plazo de 21 días.

## Decisiones de diseño
- Los eventos y comandos nunca se editan: un error se corrige con otro evento vinculado.
- Nada derivado se guarda (cartera, ocupación, vencimientos): se calcula, así no se desfasa.
- Los perfiles se aplican en el motor, no solo en los botones.
- Paleta y tipografías del encargo; el mostaza solo para vencimientos y carteras completas.
- Operaciones con reintento seguras: un fallo al guardar conserva el estado y reintentar graba una sola vez.

## Limitaciones de la demo
- Solo `localStorage`: los datos viven en un navegador y no se comparten entre personas ni dispositivos.
- La clave está en el código: no es seguridad ni identifica a nadie; los perfiles son de demostración.
- No hay clientes ni contactos todavía.
- Borrar los datos del navegador borra el registro (hacé copia JSON desde Control).

## Por qué la asignación por propiedad se confirma o rechaza completa
Cada propiedad tiene un id y pertenece a una sola cartera. Si una asignación o transferencia de varias propiedades se aplicara a medias, una propiedad podría quedar en dos carteras o en ninguna, y la cartera pasaría el cupo sin que nadie lo note. Por eso el motor valida todo antes de tocar nada: que cada id exista, que no esté en otra cartera, que el destino esté activo y que entren dentro del cupo. Si algo falla, se rechaza el lote entero con el motivo y no se registra ningún evento. Si todo está bien, se aplica todo junto y deja un solo comando con sus eventos. En una transferencia el destino se valida antes de liberar el origen.

## Ejemplo de conciliación manual de un caso completo
Caso: se transfiere una propiedad (con su id) de un corredor A a un corredor B, ambos activos y con cupo libre en B.
1. En **Equipo** anotá la cartera antes: A tiene n, B tiene m.
2. Transferí la propiedad. Resultado esperado: A tiene n-1, B tiene m+1.
3. En **Historial** filtrá por el id de la propiedad: debe haber un evento de liberación (A, versión +1) y uno de asignación (B, versión +1) del mismo comando.
4. En **Control → Conciliación**, la cartera base más los eventos debe dar la cartera actual de A y de B, sin diferencias. Si aparece una, se muestra (no se oculta): revisá los eventos de ese registro y corregí con un evento vinculado como Revisor.
5. Descargá el CSV y confirmá que las asignadas coinciden con lo visto en pantalla.

## Pruebas
`npx tsx --test scripts/test-registro.ts` (reloj fijo 28-11-2026).
Resultado real de la última corrida: **18 pruebas, 18 correctas, 0 falladas, 0 canceladas, 0 omitidas**, unos 0,3 segundos. Cubren, entre otras: transferencia que valida el destino, fallo del adaptador con un único reintento, semilla solo si no existe la clave, migración v1→v2, conciliación y CSV, y el plazo (6-12-2026 + 21 días = 27-12-2026).

## Plazo
21 días corridos desde la asignación real (día 0). Previsto: asignar 6-12-2026, entregar 27-12-2026; si cambia la asignación, entrega = asignación + 21 (pantalla Control).
Nota: el proyecto no tiene cierres, por eso no hay cierre ni ajuste de cierre en la semilla.
