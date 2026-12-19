/**
 * Comprueba que el formulario firmado sobrevive sin disco persistente.
 *
 * Por qué existe: los planes gratuitos (Render, entre otros) no dan disco
 * persistente. El sistema de archivos del servicio se borra en cada reinicio,
 * redespliegue y siesta por falta de uso. Si el escaneo del formulario firmado
 * viviera ahí, desaparecería en minutos y la base seguiría diciendo que el
 * registro tiene respaldo: un registro aprobable sin evidencia, que es
 * exactamente lo que el esquema quiere impedir.
 *
 * Cómo se corre. El servidor tiene que estar levantado así:
 *
 *   ATTACHMENTS_STORAGE=base ATTACHMENTS_DIR=/ruta/que/no/existe node dist/server.js
 *
 * El ATTACHMENTS_DIR inexistente es a propósito: si alguna parte del código
 * todavía tocara el disco, fallaría acá en vez de fallar en producción.
 *
 *   DEMO_PASSWORD=... BASE_URL=http://localhost:3000 node scripts/adjuntos-sin-disco.mjs
 */
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const PASSWORD = process.env.DEMO_PASSWORD;
if (!PASSWORD) {
  console.error('Falta DEMO_PASSWORD.');
  process.exit(2);
}

let ok = 0;
let mal = 0;
const check = (cond, que, detalle) => {
  console.log(`  ${cond ? 'ok ' : 'MAL'}  ${que}`);
  if (!cond && detalle) console.log(`        ${detalle}`);
  cond ? ok++ : mal++;
};

const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'capitan@pesantar.local', password: PASSWORD }),
});
if (!login.ok) {
  console.error(`No se pudo ingresar (HTTP ${login.status}): ${await login.text()}`);
  console.error('Si dice 429, reiniciá el servidor: el contador de intentos vive en memoria.');
  process.exit(2);
}
const { token } = await login.json();
const h = { authorization: `Bearer ${token}` };

const cat = await (await fetch(`${BASE}/api/catalog`, { headers: h })).json();
const tipo = cat.procedures.flatMap((p) => p.recordTypes).find((t) => t.code === 'P02-21');
const buques = await (await fetch(`${BASE}/api/vessels`, { headers: h })).json();

const alta = await fetch(`${BASE}/api/records`, {
  method: 'POST',
  headers: { ...h, 'content-type': 'application/json' },
  body: JSON.stringify({
    recordTypeId: tipo.id,
    vesselId: buques.vessels[0].id,
    occurredAt: new Date().toISOString(),
    clientUuid: crypto.randomUUID(),
    data: { tipo_zafarrancho: 'Incendio', temas_desarrollados: 'Prueba de adjunto sin disco' },
  }),
});
const registro = await alta.json();

// Bytes no-ASCII a propósito: cualquier corrupción en el camino se nota.
const pdf = Buffer.concat([
  Buffer.from('%PDF-1.4\n'),
  Buffer.from([0x00, 0xff, 0xfe, 0x80, 0x7f, 0x0a]),
  Buffer.from('zafarrancho firmado a mano\n'),
  Buffer.from([0xc3, 0xb1, 0xc3, 0xa9]),
  Buffer.from('\n%%EOF\n'),
]);

console.log('\n--- El escaneo del formulario firmado, sin disco donde guardarlo ---');

const subida = await fetch(
  `${BASE}/api/records/${registro.id}/attachments?kind=formulario_firmado&fileName=firmado.pdf`,
  { method: 'POST', headers: { ...h, 'content-type': 'application/pdf' }, body: pdf },
);
check(subida.status === 201, 'sube aunque no haya disco donde escribir',
  `HTTP ${subida.status}: ${await subida.clone().text()}`);
const adjunto = await subida.json();
check(Number(adjunto.byte_size) === pdf.length,
  `queda registrado con su tamaño real (${adjunto.byte_size} bytes)`);

const lista = await (await fetch(
  `${BASE}/api/records/${registro.id}/attachments`, { headers: h })).json();
check(lista.attachments[0]?.descargable === true, 'la lista lo da por descargable');

const bajada = await fetch(`${BASE}/api/attachments/${adjunto.id}`, { headers: h });
check(bajada.status === 200, 'se puede volver a descargar', `HTTP ${bajada.status}`);
const vuelta = Buffer.from(await bajada.arrayBuffer());
check(vuelta.equals(pdf), 'y vuelve byte por byte idéntico al que se subió',
  `subieron ${pdf.length} bytes y volvieron ${vuelta.length}`);
check(bajada.headers.get('content-type') === 'application/pdf', 'con su tipo de archivo');

const detalle = await (await fetch(`${BASE}/api/records/${registro.id}`, { headers: h })).json();
check(detalle.backingStatus === 'con_respaldo',
  'el registro queda con respaldo, así que tierra lo puede aprobar');

console.log(`\n=== ${ok} comprobaciones OK, ${mal} fallidas ===`);
process.exit(mal ? 1 : 0);
