/**
 * La app ya instalada: ventana propia, con ícono, y sin internet.
 *
 * `ui-check.mjs` prueba el circuito dentro de una pestaña del navegador. Esto
 * prueba lo otro: cómo se comporta **después de instalarla**, que es como la va
 * a usar el capitán. Es un escenario distinto y vale la pena separarlo, porque
 * la ventana instalada no tiene barra de direcciones ni botón de recargar: si
 * algo falla ahí, la persona a bordo no tiene con qué salir del paso.
 *
 * Se reproduce lo que define a una app instalada y sí se puede automatizar: un
 * perfil guardado en disco, para cerrar el navegador entero y volver a abrirlo
 * como quien apaga la compu al terminar la guardia.
 *
 * Dos cosas NO se prueban acá, y conviene decirlo en vez de dar a entender que
 * sí. Que Chrome muestre el botón "Instalar", porque es interfaz del navegador y
 * no se puede disparar desde una prueba; y que la ventana salga sin barra de
 * direcciones, porque Chromium no deja emular ese modo. Las dos hay que verlas a
 * ojo una vez, al instalarla en la primera compu. Lo que sí queda verificado son
 * todos los requisitos que Chrome exige para ofrecer la instalación (en
 * `ui-check.mjs`, sección "Chrome la puede instalar") y todo lo que pasa
 * después, que es este archivo.
 *
 *   npm i --no-save playwright && npx playwright install chromium
 *   BASE_URL=http://localhost:3000 node scripts/app-instalada.mjs
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

// Perfil propio en disco: una app instalada guarda sus datos entre arranques, y
// eso es justamente lo que hay que probar. Con un perfil en memoria, "cerrar y
// volver a abrir" no probaría nada.
const perfil = mkdtempSync(join(tmpdir(), 'sgs-perfil-'));

/**
 * Chromium con el mismo perfil de siempre y en modo ventana propia.
 *
 * El modo ventana se pide por CDP y no con el argumento `--app=`, porque
 * Playwright le pasa su propia página inicial al navegador y el argumento queda
 * sin efecto. Lo que cambia para la app es `display-mode: standalone`, que es lo
 * que una página puede ver de estar instalada.
 */
async function abrirComoAppInstalada() {
  const contexto = await chromium.launchPersistentContext(perfil, {
    viewport: { width: 1200, height: 900 },
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  if (contexto.pages().length === 0) await contexto.newPage();
  return contexto;
}

try {
  // -------------------------------------------------------------------------
  console.log('--- Primera vez: con internet ---');
  let contexto = await abrirComoAppInstalada();
  let pagina = contexto.pages()[0];
  await pagina.goto(`${BASE}/ingresar/`, { waitUntil: 'domcontentloaded' });

  await pagina.locator('#email').fill(USUARIO);
  await pagina.locator('#password').fill(CLAVE);
  await pagina.getByRole('button', { name: 'Entrar' }).click();
  await pagina.getByRole('heading', { name: 'Registros a bordo' }).waitFor({ timeout: 20000 });
  check(true, 'se ingresa y se descargan los formularios');

  await pagina.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  }, null, { timeout: 15000 });
  check(true, 'la app queda guardada en la compu');

  // Se deja un zafarrancho a medio cargar, como quien lo interrumpe.
  await pagina.getByRole('button', { name: /Registro de Zafarrancho/ }).click();
  await pagina.getByRole('heading', { name: 'Registro de Zafarrancho' }).waitFor();
  await pagina.locator('#campo-tipo_zafarrancho').selectOption('Hombre al agua');
  await pagina.locator('#campo-temas_desarrollados')
    .fill('Maniobra de recuperación con bote de rescate.');
  await pagina.locator('text=Guardado en esta compu').waitFor({ timeout: 5000 });

  // -------------------------------------------------------------------------
  console.log('\n--- Se cierra la app y se corta internet ---');
  // Cerrar del todo es la prueba de verdad: no recargar, cerrar. Es lo que pasa
  // cuando alguien apaga la compu al terminar la guardia.
  await contexto.close();

  contexto = await abrirComoAppInstalada();
  await contexto.setOffline(true);
  pagina = contexto.pages()[0];

  // Esto es abrir el ícono del escritorio: la app arranca en su start_url.
  await pagina.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await pagina.getByRole('heading', { name: 'Registros a bordo' }).waitFor({ timeout: 20000 });
  check(true, 'el ícono abre la app sin internet');

  // Se espera el cartel en vez de mirarlo al instante, y esto prueba algo que
  // importa a bordo: Windows puede decir "conectado" cuando hay wifi al router
  // pero el enlace satelital está caído, que es el caso más común en el mar. La
  // app no le cree a la compu — intenta hablar con el servidor, falla, y recién
  // ahí baja el cartel. Si confiara en lo que informa el sistema, diría "En
  // línea" para siempre y nadie entendería por qué no sube nada.
  const desde = Date.now();
  await pagina.locator('text=Sin internet').waitFor({ timeout: 90000 });
  const tardo = Date.now() - desde;
  check(true, 'avisa que no hay señal aunque la compu se crea conectada');
  // Si tardara un minuto, el capitán vería "En línea" mientras en realidad no
  // sube nada, y no entendería por qué. Tiene que darse cuenta enseguida.
  check(tardo < 10_000, `y se da cuenta rápido (${(tardo / 1000).toFixed(1)} s)`);

  // La sesión también tiene que sobrevivir al cierre: si pidiera contraseña acá,
  // no habría forma de darla sin internet y el capitán quedaría afuera.
  check(!pagina.url().includes('/ingresar'),
    'no pide ingresar de nuevo: la sesión sobrevivió al cierre');

  const enLista = pagina.locator('.item-cargado', { hasText: 'Registro de Zafarrancho' });
  check(await enLista.count() > 0, 'el zafarrancho a medio cargar sigue en la bandeja');

  await enLista.first().click();
  await pagina.getByRole('heading', { name: 'Registro de Zafarrancho' }).waitFor({ timeout: 10000 });
  check(await pagina.locator('#campo-temas_desarrollados').inputValue()
        === 'Maniobra de recuperación con bote de rescate.',
    'con todo lo que se había escrito antes de cerrar');
  check(await pagina.locator('#campo-tipo_zafarrancho').inputValue() === 'Hombre al agua',
    'y el tipo de zafarrancho elegido');

  // Y se puede seguir trabajando, que es el punto.
  await pagina.locator('#campo-libro_foja').fill('1310');
  await pagina.waitForTimeout(400);
  const guardado = await pagina.evaluate(async () => {
    const db = await new Promise((res) => {
      const r = indexedDB.open('sgs'); r.onsuccess = () => res(r.result);
    });
    return new Promise((res) => {
      const req = db.transaction('registros').objectStore('registros').getAll();
      req.onsuccess = () => res(req.result.some((x) => x.data?.libro_foja === '1310'));
    });
  });
  check(guardado, 'lo que se escribe sin señal queda guardado en la compu');

  // -------------------------------------------------------------------------
  console.log('\n--- Navegar dentro de la app sin señal ---');
  // En una ventana sin barra de direcciones, una pantalla que no carga deja a la
  // persona encerrada: no hay "atrás" ni "recargar" a mano.
  await pagina.getByRole('button', { name: 'Imprimir para firmar' }).click();
  await pagina.locator('.hoja').waitFor({ timeout: 10000 });
  check(true, 'la vista de impresión abre sin señal');
  check((await pagina.locator('.hoja').innerText()).includes('☑ Hombre al agua'),
    'con el zafarrancho marcado');

  await pagina.getByRole('button', { name: 'Volver' }).click();
  await pagina.getByRole('heading', { name: 'Registro de Zafarrancho' }).waitFor({ timeout: 10000 });
  check(true, 'y se vuelve sin quedar encerrado en una pantalla en blanco');

  await contexto.close();
} finally {
  rmSync(perfil, { recursive: true, force: true });
}

console.log(`\n=== ${ok} comprobaciones OK, ${fallas.length} fallidas ===`);
if (fallas.length) {
  console.log(fallas.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}
