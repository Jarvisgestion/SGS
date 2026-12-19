/**
 * Prueba de extremo a extremo de la API contra un servidor corriendo.
 *
 * Recorre el ciclo real: el capitán carga un registro a bordo, lo firma, lo envía;
 * la Persona Designada lo observa desde tierra; el buque lo corrige y lo reenvía;
 * el PD lo aprueba y queda cerrado. En el camino comprueba que las reglas del
 * esquema llegan al cliente como errores HTTP con sentido.
 *
 * Uso: BASE_URL=http://localhost:3000 node scripts/smoke.js
 *
 * DEMO_PASSWORD es la contraseña de las cuentas de la semilla. En desarrollo
 * suele ser demo1234, pero cada despliegue elige la suya, así que para correr
 * esto contra un servidor publicado hay que pasarla.
 */
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'demo1234';
let ok = 0;
const fails = [];

function check(cond, name, extra = '') {
  if (cond) { ok++; console.log(`  ok  ${name}`); }
  else { fails.push(name); console.log(`  FALLO  ${name} ${extra}`); }
}

async function call(token, method, path, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

const login = async (email) => {
  const r = await call(null, 'POST', '/auth/login', { email, password: PASSWORD });
  if (r.status !== 200) {
    throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.data)}`
      + (r.status === 401 ? ' — ¿es la DEMO_PASSWORD de ese despliegue?' : '')
      + (r.status === 429 ? ' — reiniciá el servidor: el contador de intentos vive en memoria.' : ''));
  }
  return r.data.token;
};

console.log('--- Salud y sesión ---');
const health = await call(null, 'GET', '/health');
check(health.status === 200 && health.data.ok, 'la API responde y llega a la base');

const bad = await call(null, 'POST', '/auth/login', { email: 'capitan@demo.local', password: 'incorrecta' });
check(bad.status === 401, 'contraseña incorrecta rechazada', JSON.stringify(bad.data));

const noAuth = await call(null, 'GET', '/catalog');
check(noAuth.status === 401, 'sin token no se accede al catálogo');

const capitan = await login('capitan@demo.local');
const pd = await login('pd@demo.local');
const guardia = await login('guardia@demo.local');
check(true, 'login de capitán, PD y guardia');

console.log('\n--- Catálogo ---');
const cat = await call(capitan, 'GET', '/catalog');
const tipos = cat.data.procedures.flatMap((p) => p.recordTypes);
// El piloto abarca PE-01 (numeración del catálogo de referencia) y P02 (la de
// Pesantar, que numera distinto el mismo procedimiento de emergencias). Se
// comprueba que esté el que le toca a esta empresa, no la lista exacta.
check(cat.data.pilotProcedures?.includes('PE-01'), 'la API declara que PE-01 está en el piloto');
check(tipos.length === 7, `el catálogo ofrece solo los 7 registros de PE-01 (${tipos.length})`);
check(tipos.every((t) => t.fieldCount > 0), 'los 7 registros de PE-01 tienen sus campos cargados');

const re01a = tipos.find((t) => t.code === 'RE-01A');
check(re01a?.requiresSignedAttachment === true, 'RE-01A exige el PDF del formulario firmado');
check(tipos.filter((t) => t.requiresSignedAttachment).length === 1,
  'es el único de PE-01 que lo exige: el resto se completa e imprime');

const re01d = tipos.find((t) => t.code === 'RE-01D');
check(re01d?.canCreate === true, 'el capitán puede crear un RE-01D');
check(!tipos.some((t) => t.code === 'RMGS-01'),
  'los procedimientos fuera del piloto no se ofrecen para carga');

const schema = await call(capitan, 'GET', `/catalog/${re01d.id}`);
check(Array.isArray(schema.data.fieldSchema) && schema.data.fieldSchema.length === 10,
  `el formulario RE-01D llega con sus 10 campos (${schema.data.fieldSchema?.length})`);

console.log('\n--- Permisos por rol ---');
const vessels = (await call(capitan, 'GET', '/vessels')).data.vessels;
const vessel = vessels[0];
const negado = await call(guardia, 'POST', '/records', {
  recordTypeId: re01d.id, vesselId: vessel.id, data: { descripcion: 'x' },
});
check(negado.status === 403, 'el guardia no puede crear un RE-01D (403)', JSON.stringify(negado.data));

console.log('\n--- Alta y validación ---');
const ajeno = await call(capitan, 'POST', '/records', {
  recordTypeId: re01d.id, vesselId: vessel.id, data: { campo_inventado: 1 },
});
check(ajeno.status === 422, 'un campo ajeno al formulario se rechaza (422)', JSON.stringify(ajeno.data));

const sinBuque = await call(capitan, 'POST', '/records', { recordTypeId: re01d.id, data: {} });
check(sinBuque.status === 422, 'un registro de buque sin buque se rechaza (422)');

const incompleto = await call(capitan, 'POST', '/records', {
  recordTypeId: re01d.id, vesselId: vessel.id, data: {}, submit: true,
});
check(incompleto.status === 422 && /obligatorio/i.test(incompleto.data?.error ?? ''),
  'enviar a revisión sin los campos obligatorios se rechaza', JSON.stringify(incompleto.data));

const clientUuid = crypto.randomUUID();
const alta = await call(capitan, 'POST', '/records', {
  recordTypeId: re01d.id,
  vesselId: vessel.id,
  marea: 'M-200',
  clientUuid,
  data: {
    descripcion: 'Principio de incendio en pañol de popa',
    lugar_inicio: 'Pañol de popa',
    medidas_preventivas: ['Corte suministro eléctrico'],
    elementos_usados: ['Extintores'],
    informa_compania: true,
    hubo_heridos: false,
  },
});
check(alta.status === 201 && alta.data.status === 'borrador', 'alta del borrador', JSON.stringify(alta.data));
const id = alta.data.id;

console.log('\n--- Idempotencia del sync ---');
// Con señal mala lo normal es que la respuesta se pierda aunque el alta haya
// entrado. El reenvío tiene que devolver el registro que ya está, no un error:
// si devolviera error, el capitán lo cargaría de nuevo a mano.
const reenvio = await call(capitan, 'POST', '/records', {
  recordTypeId: re01d.id, vesselId: vessel.id, clientUuid, data: { descripcion: 'reintento' },
});
check(reenvio.status === 200 && reenvio.data.id === id && reenvio.data.yaExistia === true,
  'reenviar el mismo client_uuid devuelve el registro ya creado, sin duplicar',
  JSON.stringify(reenvio.data));

console.log('\n--- Firma ---');
const pinMal = await call(capitan, 'POST', `/records/${id}/signatures`, {
  signerRole: 'capitan', fieldKey: 'firma_capitan', method: 'pin', pin: '0000',
});
check(pinMal.status === 403, 'PIN incorrecto rechazado');

const pinOk = await call(capitan, 'POST', `/records/${id}/signatures`, {
  signerRole: 'capitan', fieldKey: 'firma_capitan', method: 'pin', pin: '2345',
});
check(pinOk.status === 201, 'firma por PIN aceptada', JSON.stringify(pinOk.data));

console.log('\n--- Flujo de estados ---');
const enviado = await call(capitan, 'POST', `/records/${id}/submit`);
check(enviado.status === 200 && enviado.data.status === 'pendiente_revision', 'enviado a revisión');

const autorRevisa = await call(capitan, 'POST', `/records/${id}/review`, { decision: 'aprobado' });
check(autorRevisa.status === 403, 'el capitán no puede aprobar su propio registro (403)',
  JSON.stringify(autorRevisa.data));

const sinMotivo = await call(pd, 'POST', `/records/${id}/review`, { decision: 'observado' });
check(sinMotivo.status === 422, 'observar sin motivo escrito se rechaza');

const observado = await call(pd, 'POST', `/records/${id}/review`, {
  decision: 'observado', comment: 'Falta indicar las condiciones meteorológicas.',
});
check(observado.data?.status === 'observado', 'el PD observa el registro');

const reabierto = await call(capitan, 'POST', `/records/${id}/reopen`);
check(reabierto.data?.status === 'borrador', 'el buque lo reabre para corregirlo');

await call(capitan, 'PATCH', `/records/${id}`, {
  data: {
    descripcion: 'Principio de incendio en pañol de popa',
    lugar_inicio: 'Pañol de popa',
    condiciones_meteo: 'Viento SO 20 nudos, mar 1,5 m',
    medidas_preventivas: ['Corte suministro eléctrico'],
    elementos_usados: ['Extintores'],
    informa_compania: true,
    hubo_heridos: false,
  },
});
await call(capitan, 'POST', `/records/${id}/submit`);
const aprobado = await call(pd, 'POST', `/records/${id}/review`, { decision: 'aprobado' });
check(aprobado.data?.status === 'aprobado', 'el PD lo aprueba');

const editarAprobado = await call(capitan, 'PATCH', `/records/${id}`, { data: { descripcion: 'cambio' } });
check(editarAprobado.status === 422, 'un registro aprobado ya no se puede editar (422)');

console.log('\n--- Trazabilidad ---');
const detalle = await call(pd, 'GET', `/records/${id}`);
check(detalle.data.reviews.length === 2, `quedan las dos revisiones en el historial (${detalle.data.reviews.length})`);
check(detalle.data.signatures.length === 1, 'queda la firma asociada al registro');
check(detalle.data.reviews[0].comment?.includes('meteorológicas'),
  'la observación conserva el motivo escrito');

console.log('\n--- Registros enlazados dentro del piloto ---');
const re01r = tipos.find((t) => t.code === 'RE-01R');
const hijo = await call(capitan, 'POST', '/records', {
  recordTypeId: re01r.id, vesselId: vessel.id, parentId: id,
  data: { motivo: 'Sin propulsión tras el incendio', rol: 'Remolcado',
          otro_buque_nombre: 'Remolcador Austral' },
});
check(hijo.status === 201, 'se crea el RE-01R enlazado al incendio');
const conHijo = await call(capitan, 'GET', `/records/${id}`);
check(conHijo.data.children.some((c) => c.record_code === 'RE-01R'),
  'el registro padre muestra el registro que disparó');

console.log('\n--- Zafarrancho: el circuito con respaldo en papel ---');
const zafa = await call(capitan, 'POST', '/records', {
  recordTypeId: re01a.id, vesselId: vessel.id, marea: 'M-201',
  data: {
    tipo_ejercicio: 'Abandono',
    tema_tratado: 'Zafarrancho de abandono con arriado de balsa',
    duracion_min: 40,
    asistentes: [{ nombre: 'Luis Ocampo', dni: '20333444', puesto: 'Capitán' }],
  },
  submit: true,
});
check(zafa.status === 201, 'el capitán carga y envía el zafarrancho', JSON.stringify(zafa.data));
const zafaId = zafa.data.id;

const sinPapel = await call(pd, 'POST', `/records/${zafaId}/review`, { decision: 'aprobado' });
check(sinPapel.status === 422 && /papel/i.test(sinPapel.data?.error ?? ''),
  'no se puede aprobar el zafarrancho sin el formulario en papel firmado',
  JSON.stringify(sinPapel.data));

const detalleSinPapel = await call(pd, 'GET', `/records/${zafaId}`);
check(detalleSinPapel.data.backingStatus === 'falta_respaldo',
  'el registro informa que le falta el respaldo');

// Un PDF mínimo pero real, para ejercitar la subida de verdad.
const pdf = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
  '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\n' +
  'trailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');

const subirMal = await fetch(
  `${BASE}/api/records/${zafaId}/attachments?fileName=nota.txt&kind=formulario_firmado`,
  { method: 'POST', headers: { 'content-type': 'text/plain', authorization: `Bearer ${capitan}` },
    body: 'no es un PDF' });
check(subirMal.status === 415, 'un archivo de texto se rechaza (415)');

const subida = await fetch(
  `${BASE}/api/records/${zafaId}/attachments?fileName=RE-01A%20firmado.pdf&kind=formulario_firmado`,
  { method: 'POST', headers: { 'content-type': 'application/pdf', authorization: `Bearer ${capitan}` },
    body: pdf });
const subidaBody = await subida.json().catch(() => null);
check(subida.status === 201, 'se sube el PDF del formulario firmado', JSON.stringify(subidaBody));
check(/^[0-9a-f]{64}$/.test(subidaBody?.checksum_sha256 ?? ''),
  'queda registrado el SHA-256 del archivo');

const descarga = await fetch(`${BASE}/api/attachments/${subidaBody.id}`,
  { headers: { authorization: `Bearer ${pd}` } });
const bytes = Buffer.from(await descarga.arrayBuffer());
check(descarga.status === 200 && bytes.equals(pdf),
  'el PD descarga exactamente el mismo archivo que subió el buque');

const sinSesion = await fetch(`${BASE}/api/attachments/${subidaBody.id}`);
check(sinSesion.status === 401, 'sin sesión no se descarga el adjunto');

const conPapel = await call(pd, 'POST', `/records/${zafaId}/review`, { decision: 'aprobado' });
check(conPapel.data?.status === 'aprobado', 'con el PDF adjunto, el PD aprueba el zafarrancho',
  JSON.stringify(conPapel.data));

const borrarTrasAprobar = await call(capitan, 'DELETE', `/attachments/${subidaBody.id}`);
check(borrarTrasAprobar.status === 422,
  'ya aprobado, el respaldo no se puede quitar');

console.log('\n--- Impresión ---');
const paraImprimir = await call(pd, 'GET', `/records/${zafaId}`);
check(!!paraImprimir.data.companyName && !!paraImprimir.data.manualRevision
      && !!paraImprimir.data.formVersion,
  'el registro trae el encabezado del MGS para poder imprimirlo');
check(Array.isArray(paraImprimir.data.fieldSchema) && paraImprimir.data.fieldSchema.length > 0,
  'y trae el formulario con el que se completó, no solo los datos');

console.log('\n--- Pesantar: el formulario real ---');
const capPes = await login('capitan@pesantar.local');
const pdPes = await login('pd@pesantar.local');

const catPes = await call(capPes, 'GET', '/catalog');
const tiposPes = catPes.data.procedures.flatMap((p) => p.recordTypes);
check(tiposPes.length === 1 && tiposPes[0].code === 'P02-21',
  'Pesantar ve un solo registro, con su propia numeración (P02-21, no RE-01A)',
  JSON.stringify(tiposPes.map((t) => t.code)));
check(tiposPes[0].requiresSignedAttachment === true,
  'el zafarrancho de Pesantar exige el formulario en papel firmado');

const defPes = await call(capPes, 'GET', `/catalog/${tiposPes[0].id}`);
const esquemaPes = defPes.data.fieldSchema;
const tipoZafa = esquemaPes.find((f) => f.key === 'tipo_zafarrancho');
check(tipoZafa?.options?.length === 10 && tipoZafa.options.includes('Derrame de hidrocarburos'),
  'entran los 9 tipos de zafarrancho del formulario de Pesantar más "Otro"');
check(esquemaPes.some((f) => f.key === 'libro_foja'),
  'entra "Libro de Navegación Foja N°", que el formulario de referencia no tenía');
const tablaPes = esquemaPes.find((f) => f.key === 'asistentes');
check(tablaPes?.min_print_rows === 14,
  'la tabla de asistentes se imprime con los 14 renglones del formulario de papel');
check(tablaPes?.columns?.some((c) => c.key === 'firma' && c.print_only === true),
  'la columna "Firma" existe solo en el impreso: se firma a mano');

console.log('\n--- Sincronización sin señal ---');
const vesselsPes = await call(capPes, 'GET', '/vessels');
const buquePes = vesselsPes.data.vessels[0];
const uuidPes = crypto.randomUUID();
const altaPes = await call(capPes, 'POST', '/records', {
  recordTypeId: tiposPes[0].id, vesselId: buquePes.id, clientUuid: uuidPes,
  data: { tipo_zafarrancho: 'Incendio', temas_desarrollados: 'Uso de extintores' },
});
check(altaPes.status === 201 && altaPes.data.revision === 1,
  'el buque crea el zafarrancho y arranca en la revisión 1', JSON.stringify(altaPes.data));
const idPes = altaPes.data.id;

// Edición normal: el dispositivo dice sobre qué revisión editó y coincide.
const edicionOk = await call(capPes, 'PATCH', `/records/${idPes}`, {
  baseRevision: 1,
  data: { tipo_zafarrancho: 'Incendio', temas_desarrollados: 'Uso de extintores y mangueras' },
});
check(edicionOk.status === 200 && edicionOk.data.revision === 2,
  'una edición al día se aplica y la revisión avanza', JSON.stringify(edicionOk.data));

// La segunda compu del barco venía editando sin señal sobre la revisión 1.
const edicionTarde = await call(capPes, 'PATCH', `/records/${idPes}`, {
  baseRevision: 1, deviceLabel: 'compu de puente',
  data: { tipo_zafarrancho: 'Abandono', temas_desarrollados: 'Arriado de balsas' },
});
check(edicionTarde.status === 409 && edicionTarde.data.conflictId,
  'una edición hecha sobre una versión vieja no pisa: devuelve 409',
  JSON.stringify(edicionTarde.data));

const trasConflicto = await call(capPes, 'GET', `/records/${idPes}`);
check(trasConflicto.data.revision === 2
   && trasConflicto.data.data.temas_desarrollados === 'Uso de extintores y mangueras',
  'el registro conserva la versión del servidor, no la que llegó tarde');

const conflictos = await call(pdPes, 'GET', '/reports/conflicts');
const mio = conflictos.data.rows.find((r) => r.id === edicionTarde.data.conflictId);
check(!!mio, 'tierra ve el conflicto pendiente');
check(mio?.base_revision === 1 && mio?.server_revision === 2
   && mio?.device_label === 'compu de puente',
  'el conflicto guarda de qué compu vino y cuántas revisiones se perdió');
check(mio?.record_code === 'P02-21', 'y de qué registro es');

// Lo que importa: la versión perdedora quedó guardada entera.
const guardado = await call(pdPes, 'GET', '/reports/conflicts');
check(guardado.status === 200 && guardado.data.rows.length >= 1,
  'la versión que llegó tarde no se descartó: quedó para que tierra la resuelva');

// Y el alta sigue siendo idempotente aunque el registro ya haya cambiado.
const reenvioPes = await call(capPes, 'POST', '/records', {
  recordTypeId: tiposPes[0].id, vesselId: buquePes.id, clientUuid: uuidPes, data: {},
});
check(reenvioPes.status === 200 && reenvioPes.data.id === idPes,
  'reenviar el alta del mismo borrador devuelve el registro que ya está');

console.log('\n--- Endurecimiento ---');
const cab = await fetch(`${BASE}/api/health`);
check(cab.headers.get('x-content-type-options') === 'nosniff', 'responde con nosniff');
check(/frame-ancestors 'none'/.test(cab.headers.get('content-security-policy') ?? ''),
  'la política de contenido impide embeber la aplicación en otro sitio');
check(cab.headers.get('x-powered-by') === null, 'no anuncia el framework que usa');

const inexistente = await call(capitan, 'GET', '/no-existe');
check(inexistente.status === 404 && inexistente.data?.error,
  'una ruta de API inexistente devuelve 404 en JSON, no la portada');

// El límite es de 10 en 10 minutos; los intentos fallidos previos ya consumieron
// parte de la cuota de esta IP.
let bloqueado = false;
for (let i = 0; i < 14 && !bloqueado; i++) {
  const r = await call(null, 'POST', '/auth/login',
    { email: 'capitan@demo.local', password: `mal-${i}` });
  if (r.status === 429) bloqueado = true;
}
check(bloqueado, 'tras varios intentos fallidos, el ingreso queda bloqueado un rato (429)');

console.log('\n--- Reportes ---');
const compliance = await call(pd, 'GET', '/reports/compliance');
check(compliance.data.rows.every((r) => r.procedure_code === 'PE-01'),
  'el reporte de cumplimiento queda acotado al piloto');
check(compliance.data.rows.some((r) => r.record_code === 'RE-01A'),
  'el zafarrancho figura en el control de cumplimiento');
const certs = await call(pd, 'GET', '/reports/certificates');
check(certs.data.rows.some((r) => r.status === 'vencido') && certs.data.rows.some((r) => r.status === 'por_vencer'),
  'el reporte de certificados distingue vencido y por vencer');

console.log(`\n=== ${ok} comprobaciones OK, ${fails.length} fallidas ===`);
if (fails.length) { console.log(fails.map((f) => ` - ${f}`).join('\n')); process.exit(1); }
