/**
 * Prueba de la app de a bordo con un navegador real, cortando la conexión.
 *
 * Lo que verifica es exactamente lo que se decidió para el barco, y no se puede
 * verificar de otra forma: que la app abra sin internet, que lo tipeado siga ahí
 * después de cerrarla, que el cartel diga "pendiente de subir", y que al volver
 * la señal suba sola y llegue entero al servidor.
 *
 * Una prueba de API no alcanza acá: el service worker, IndexedDB y el evento de
 * reconexión solo existen dentro de un navegador.
 *
 * Playwright no es dependencia del proyecto: pesa cientos de megas y no tiene
 * por qué viajar a la imagen que corre en el servidor.
 *
 *   npm i --no-save playwright && npx playwright install chromium
 *   BASE_URL=http://localhost:3000 node scripts/ui-check.mjs
 *
 * Si el navegador ya está en la máquina: CHROMIUM_PATH=/ruta/al/chrome
 */

import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const USUARIO = process.env.USUARIO ?? 'capitan@pesantar.local';
// Una sola variable para todas las suites: cada despliegue elige su
// contraseña de semilla, así que contra un servidor publicado hay que pasarla.
const CLAVE = process.env.DEMO_PASSWORD ?? process.env.CLAVE ?? 'demo1234';

let ok = 0;
const fallas = [];

const check = (cond, nombre, extra = '') => {
  if (cond) { ok++; console.log(`  ok  ${nombre}`); }
  else { fallas.push(nombre); console.log(`  FALLO  ${nombre} ${extra}`); }
};

const navegador = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
const contexto = await navegador.newContext({ viewport: { width: 1280, height: 950 } });
const pagina = await contexto.newPage();

const erroresDeConsola = [];
pagina.on('console', (m) => { if (m.type() === 'error') erroresDeConsola.push(m.text()); });
pagina.on('pageerror', (e) => erroresDeConsola.push(String(e)));

try {
  // -------------------------------------------------------------------------
  console.log('--- Ingreso y descarga del catálogo ---');
  await pagina.goto(`${BASE}/ingresar/`, { waitUntil: 'networkidle' });
  await pagina.locator('#email').fill(USUARIO);
  await pagina.locator('#password').fill(CLAVE);
  await pagina.getByRole('button', { name: 'Entrar' }).click();

  await pagina.getByRole('heading', { name: 'Registros a bordo' }).waitFor({ timeout: 15000 });
  check(true, 'el capitán entra y llega a la bandeja');

  const zafarrancho = pagina.getByRole('button', { name: /Registro de Zafarrancho/ });
  await zafarrancho.waitFor({ timeout: 5000 });
  check(await zafarrancho.isVisible(),
    'el formulario de Pesantar quedó descargado en esta compu');

  // El catálogo tiene que estar guardado en el depósito local, no solo en
  // pantalla: de eso depende poder abrir el formulario sin señal.
  const catalogoGuardado = await pagina.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('sgs');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return new Promise((res) => {
      const req = db.transaction('cache').objectStore('cache').get('catalogo');
      req.onsuccess = () => res(req.result?.valor?.length ?? 0);
    });
  });
  check(catalogoGuardado > 0, `el catálogo está guardado en la compu (${catalogoGuardado} formulario/s)`);

  // -------------------------------------------------------------------------
  console.log('\n--- Chrome la puede instalar ---');
  //
  // Chrome se niega a instalar una app si falta cualquiera de estos requisitos,
  // y no dice cuál: simplemente no ofrece "Instalar". Se comprueban uno por uno
  // porque el síntoma en el barco sería "no me aparece la opción" y nadie
  // sabría por qué.

  const manifiesto = await pagina.evaluate(async (base) => {
    const res = await fetch(`${base}/manifest.webmanifest`);
    return { status: res.status, tipo: res.headers.get('content-type'), cuerpo: await res.json() };
  }, BASE);

  check(manifiesto.status === 200, 'el manifiesto se sirve');
  const m = manifiesto.cuerpo ?? {};
  check(typeof m.name === 'string' && m.name.length > 0, 'tiene nombre');
  check(typeof m.short_name === 'string' && m.short_name.length > 0,
    'tiene nombre corto, que es el que va debajo del ícono');
  check(m.start_url === '/', 'tiene dirección de arranque');
  check(['standalone', 'fullscreen', 'minimal-ui'].includes(m.display),
    `abre en ventana propia y no en una pestaña (display: ${m.display})`);

  // Los tamaños declarados tienen que coincidir con los archivos de verdad: un
  // manifiesto que promete 512x512 y entrega 192 hace que Chrome no instale.
  const iconos = await pagina.evaluate(async (lista) => {
    const salida = [];
    for (const icono of lista) {
      const res = await fetch(icono.src);
      if (!res.ok) { salida.push({ src: icono.src, error: res.status }); continue; }
      const bytes = new Uint8Array(await res.arrayBuffer());
      // En un PNG, el ancho y el alto están en el trozo IHDR: cuatro bytes
      // cada uno, a partir del byte 16.
      const vista = new DataView(bytes.buffer);
      const esPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      salida.push({
        src: icono.src,
        declarado: icono.sizes,
        real: esPng ? `${vista.getUint32(16)}x${vista.getUint32(20)}` : 'no es PNG',
        proposito: icono.purpose,
      });
    }
    return salida;
  }, m.icons ?? []);

  check(iconos.every((i) => !i.error), 'todos los íconos del manifiesto existen',
    JSON.stringify(iconos.filter((i) => i.error)));
  check(iconos.every((i) => i.declarado === i.real),
    'y su tamaño real coincide con el declarado', JSON.stringify(iconos));
  check(iconos.some((i) => i.real === '192x192'), 'hay un ícono de 192x192');
  check(iconos.some((i) => i.real === '512x512'), 'hay uno de 512x512');
  check(iconos.some((i) => (i.proposito ?? '').includes('maskable')),
    'y uno recortable, para que no salga un cuadrado en la barra de tareas');

  // Sin el alcance correcto, la ventana instalada expulsa al navegador apenas
  // se navega a otra pantalla de la propia app.
  check(m.scope === '/', 'el alcance cubre toda la app');

  // -------------------------------------------------------------------------
  console.log('\n--- El service worker guarda la app ---');
  await pagina.waitForFunction(
    () => navigator.serviceWorker.controller !== null || navigator.serviceWorker.ready,
    null, { timeout: 10000 },
  );
  const swListo = await pagina.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  });
  check(swListo, 'el service worker quedó instalado y activo');

  // -------------------------------------------------------------------------
  console.log('\n--- Carga del zafarrancho ---');
  await zafarrancho.click();
  await pagina.getByRole('heading', { name: 'Registro de Zafarrancho' }).waitFor({ timeout: 8000 });

  const tipo = pagina.locator('#campo-tipo_zafarrancho');
  await tipo.waitFor({ timeout: 5000 });
  const opciones = await tipo.locator('option').allTextContents();
  check(opciones.includes('Derrame de hidrocarburos') && opciones.includes('Buque – Tierra'),
    'el desplegable trae los tipos de zafarrancho del formulario de Pesantar');

  await tipo.selectOption('Incendio');
  await pagina.locator('#campo-libro_foja').fill('1247');
  await pagina.locator('#campo-temas_desarrollados').fill('Uso de extintores y mangueras.');

  // "Otro" es el único campo condicional del formulario: aparece solo si hace falta.
  check(!(await pagina.locator('#campo-tipo_otro').isVisible()),
    'el campo "Otro" está oculto mientras no se elige Otro');
  await tipo.selectOption('Otro');
  await pagina.locator('#campo-tipo_otro').waitFor({ state: 'visible', timeout: 3000 });
  check(true, 'al elegir "Otro" aparece el campo para especificar cuál');
  await tipo.selectOption('Incendio');

  // Tabla de asistentes.
  const tabla = pagina.locator('.tabla-campo').first();
  await tabla.locator('tbody tr').first().locator('input').first().fill('Gómez, Juan');
  await tabla.locator('tbody tr').first().locator('input').nth(1).fill('28111222');
  await tabla.locator('tbody tr').first().locator('input').nth(2).fill('Contramaestre');
  await pagina.getByRole('button', { name: '+ Agregar fila' }).click();
  await tabla.locator('tbody tr').nth(1).locator('input').first().fill('Pérez, Ana');
  await tabla.locator('tbody tr').nth(1).locator('input').nth(1).fill('29333444');

  const columnas = await tabla.locator('thead th').allTextContents();
  check(!columnas.some((c) => c.trim() === 'Firma'),
    'la columna "Firma" no se pide en pantalla: se firma sobre el papel');

  await pagina.locator('text=Guardado en esta compu').waitFor({ timeout: 5000 });
  check(true, 'la pantalla confirma que se va guardando en la compu');

  const url = pagina.url();

  // -------------------------------------------------------------------------
  console.log('\n--- Se corta internet ---');
  await contexto.setOffline(true);

  // Lo decisivo: cerrar y volver a abrir sin señal. Es el corte de luz.
  await pagina.goto(url, { waitUntil: 'domcontentloaded' });
  await pagina.getByRole('heading', { name: 'Registro de Zafarrancho' }).waitFor({ timeout: 10000 });
  check(true, 'la app abre sin internet');

  check(await pagina.locator('#campo-temas_desarrollados').inputValue()
        === 'Uso de extintores y mangueras.',
    'lo que se había tipeado sigue ahí después de reabrir sin señal');
  check(await pagina.locator('#campo-libro_foja').inputValue() === '1247',
    'y también los campos cortos');
  const fila1 = pagina.locator('.tabla-campo').first().locator('tbody tr').first();
  check(await fila1.locator('input').first().inputValue() === 'Gómez, Juan',
    'y los asistentes cargados en la tabla');

  check(await pagina.locator('text=Sin internet').isVisible(),
    'la barra avisa que no hay señal y que se guarda en la compu');

  // Se sigue trabajando sin señal, que es el punto de todo esto.
  await pagina.locator('#campo-observaciones').fill('Ejercicio sin novedad.');
  await pagina.waitForTimeout(300);

  // Adjuntar el escaneo del formulario firmado, también sin señal.
  const PDF = Buffer.from(
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n'
    + '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n'
    + '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n'
    + 'trailer<</Root 1 0 R>>\n%%EOF\n',
  );
  await pagina.locator('#archivo').setInputFiles({
    name: 'zafarrancho-firmado.pdf', mimeType: 'application/pdf', buffer: PDF,
  });
  await pagina.locator('text=Respaldo adjunto').waitFor({ timeout: 5000 });
  check(true, 'el formulario firmado se adjunta sin señal y queda esperando');

  // -------------------------------------------------------------------------
  console.log('\n--- Enviar a tierra sin señal ---');
  await pagina.getByRole('button', { name: 'Enviar a tierra' }).click();
  await pagina.getByRole('heading', { name: 'Registros a bordo' }).waitFor({ timeout: 8000 });
  check(await pagina.locator('.chip', { hasText: 'Pendiente de subir' }).first().isVisible(),
    'queda marcado como pendiente de subir, sin error ni cartel rojo');

  // -------------------------------------------------------------------------
  console.log('\n--- Vuelve la señal ---');
  await contexto.setOffline(false);
  await pagina.evaluate(() => window.dispatchEvent(new Event('online')));

  await pagina.locator('.chip', { hasText: 'Subido' }).first().waitFor({ timeout: 20000 });
  check(true, 'al volver la señal se sube solo, sin que nadie apriete nada');

  // -------------------------------------------------------------------------
  console.log('\n--- Llegó entero al servidor ---');
  const enServidor = await pagina.evaluate(async (base) => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('sgs');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    const sesion = await new Promise((res) => {
      const req = db.transaction('cache').objectStore('cache').get('sesion');
      req.onsuccess = () => res(req.result?.valor);
    });
    const registros = await new Promise((res) => {
      const req = db.transaction('registros').objectStore('registros').getAll();
      req.onsuccess = () => res(req.result);
    });
    const subido = registros.find((r) => r.serverId);
    if (!subido) return { error: 'ningún registro tiene id del servidor' };
    const res = await fetch(`${base}/api/records/${subido.serverId}`, {
      headers: { authorization: `Bearer ${sesion.token}` },
    });
    return { status: res.status, cuerpo: await res.json() };
  }, BASE);

  check(enServidor.status === 200, 'el registro existe en el servidor',
    JSON.stringify(enServidor).slice(0, 200));
  const r = enServidor.cuerpo ?? {};
  check(r.code === 'P02-21', 'con el código de Pesantar');
  check(r.data?.temas_desarrollados === 'Uso de extintores y mangueras.',
    'con los temas desarrollados');
  check(r.data?.observaciones === 'Ejercicio sin novedad.',
    'con lo que se escribió estando sin señal');
  check(r.data?.libro_foja === '1247', 'con la foja del libro de navegación');
  check(Array.isArray(r.data?.asistentes) && r.data.asistentes.length === 2
        && r.data.asistentes[0].apellido_nombre === 'Gómez, Juan',
    'con los dos asistentes de la tabla', JSON.stringify(r.data?.asistentes));
  check(r.status === 'pendiente_revision', 'y ya figura pendiente de revisión en tierra');
  check((r.attachments ?? []).some((a) => a.kind === 'formulario_firmado'),
    'el escaneo del formulario firmado también subió');
  check(r.backingStatus === 'con_respaldo',
    'y el servidor lo da por respaldado, así que tierra ya lo puede aprobar');

  // -------------------------------------------------------------------------
  console.log('\n--- El formulario impreso ---');
  const registros = await pagina.evaluate(async () => {
    const db = await new Promise((res) => {
      const r = indexedDB.open('sgs'); r.onsuccess = () => res(r.result);
    });
    return new Promise((res) => {
      const req = db.transaction('registros').objectStore('registros').getAll();
      req.onsuccess = () => res(req.result.map((x) => x.clientUuid));
    });
  });
  await pagina.goto(`${BASE}/imprimir/?b=${registros[0]}`, { waitUntil: 'networkidle' });
  await pagina.locator('.hoja').waitFor({ timeout: 8000 });

  const hoja = await pagina.locator('.hoja').innerText();
  check(hoja.includes('SISTEMA DE GESTIÓN DE SEGURIDAD'), 'el impreso lleva el encabezado del MGS');
  check(hoja.includes('REGISTRO DE ZAFARRANCHO'), 'y el nombre del registro');
  check(hoja.includes('☑ Incendio'), 'el tipo elegido sale marcado con casillero');
  check(hoja.includes('☐ Abandono'), 'y los no elegidos salen sin marcar');
  check(hoja.includes('marque con una X'), 'con la leyenda del formulario de papel');

  const renglones = await pagina.locator('.p-tabla tbody tr').count();
  check(renglones === 14,
    `la planilla de asistentes sale con los 14 renglones del formulario (${renglones})`);

  const encabezadosImpresos = await pagina.locator('.p-tabla thead th').allTextContents();
  check(encabezadosImpresos.some((c) => c.trim() === 'Firma'),
    'y con la columna "Firma" en blanco, para firmar a mano');

  check(hoja.includes('La firma digital no se encuentra habilitada'),
    'el impreso aclara que la firma digital no está habilitada');

  // El encabezado sale del catálogo de la empresa, no de constantes del
  // programa: si estos datos aparecen, otra empresa imprimirá los suyos.
  check(hoja.includes('Pesantar'), 'el impreso lleva el nombre de la empresa');
  check(hoja.includes('Rev. 5'), 'y la revisión del manual que declaró la empresa');
  check(hoja.includes('Ord. PNA 05/18'), 'y la norma de referencia');
  check(!hoja.includes('N° de Revisión: —'),
    'sin casilleros del encabezado en blanco');

  await pagina.screenshot({ path: '/tmp/sgs-impreso.png', fullPage: true });

  // -------------------------------------------------------------------------
  const ruido = erroresDeConsola.filter((e) =>
    !e.includes('Failed to load resource') && !e.includes('net::ERR_INTERNET_DISCONNECTED'));
  check(ruido.length === 0, 'sin errores de JavaScript en la consola', ruido.slice(0, 3).join(' | '));
} finally {
  await navegador.close();
}

console.log(`\n=== ${ok} comprobaciones OK, ${fallas.length} fallidas ===`);
if (fallas.length) {
  console.log(fallas.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}
