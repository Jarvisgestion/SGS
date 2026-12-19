/**
 * Genera el service worker después del build.
 *
 * Se genera y no se escribe a mano porque los nombres de los archivos que
 * produce Next llevan un hash que cambia en cada build (app-4f2a1c.js). Una
 * lista escrita a mano quedaría vieja al primer cambio, y el síntoma sería el
 * peor posible: la app abre sin internet pero con la versión de la semana
 * pasada, o directamente en blanco.
 *
 * Uso: se corre solo como parte de `npm run build`.
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const SALIDA = 'out';

/** Todo lo que el navegador necesita tener guardado para abrir sin señal. */
function listarArchivos(dir) {
  const encontrados = [];
  for (const entrada of readdirSync(dir)) {
    const ruta = join(dir, entrada);
    if (statSync(ruta).isDirectory()) {
      encontrados.push(...listarArchivos(ruta));
      continue;
    }
    encontrados.push(ruta);
  }
  return encontrados;
}

const archivos = listarArchivos(SALIDA)
  .map((r) => '/' + relative(SALIDA, r).split(sep).join('/'))
  // El propio service worker no se precachea a sí mismo, y los mapas de fuentes
  // no hacen falta a bordo (pesan y nadie va a depurar en un barco).
  .filter((u) => u !== '/sw.js' && !u.endsWith('.map'))
  // /ruta/index.html también se pide como /ruta/, que es como navega la app.
  .flatMap((u) => (u.endsWith('/index.html') ? [u, u.replace(/index\.html$/, '')] : [u]))
  .sort();

// La versión sale del contenido: si no cambió nada, el service worker es
// idéntico y el navegador no reinstala. Si cambió algo, cambia y se actualiza.
const version = createHash('sha256')
  .update(archivos.join('\n'))
  .update(listarArchivos(SALIDA).map((r) => readFileSync(r)).join(''))
  .digest('hex')
  .slice(0, 12);

const sw = `/* Generado por scripts/generar-sw.mjs. No editar a mano. */

const VERSION = '${version}';
const CACHE = 'sgs-' + VERSION;
const ARCHIVOS = ${JSON.stringify(archivos, null, 2)};

// Al instalar se baja la app entera y queda guardada en la compu. Esto es lo que
// después permite abrirla en medio del mar.
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ARCHIVOS))
      // Si un archivo falla, igual se activa con lo que pudo guardar: media app
      // cacheada es mejor que ninguna.
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

// Al activarse se borran las versiones viejas, que si no se acumulan build tras
// build hasta llenar el disco de la compu del barco.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(
        claves.filter((k) => k.startsWith('sgs-') && k !== CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // La API NUNCA se cachea. Devolver un catálogo viejo o, peor, una respuesta
  // guardada de "se subió bien", haría que el buque crea que mandó algo que
  // nunca salió. Sin señal, que falle: el sincronizador reintenta.
  if (url.pathname.startsWith('/api/')) return;

  // Dos tipos de pedido hay que buscarlos ignorando los parámetros de la URL:
  //
  //  - Las navegaciones, porque la app navega a /registro/?b=<uuid> y lo que
  //    está guardado es /registro/. Sin esto la app abre con internet y no abre
  //    sin internet, que es el peor de los dos mundos.
  //  - Los pedidos internos de Next para moverse entre pantallas, que van con un
  //    ?_rsc=<hash> distinto en cada build. El archivo está guardado; lo que no
  //    coincide es el parámetro. Sin esto, cambiar de pantalla sin señal
  //    funciona igual pero recargando la página entera, y deja un error en la
  //    consola que confunde a quien venga a revisar.
  const esNavegacionInterna = req.headers.get('RSC') === '1' || url.searchParams.has('_rsc');
  const opciones = req.mode === 'navigate' || esNavegacionInterna
    ? { ignoreSearch: true }
    : undefined;

  e.respondWith(
    caches.match(req, opciones).then((guardado) => {
      if (guardado) {
        // Se devuelve lo guardado al instante y se refresca de fondo: la app
        // abre rápido y al próximo arranque ya tiene lo último.
        e.waitUntil(
          fetch(req)
            .then((res) => (res.ok ? caches.open(CACHE).then((c) => c.put(req, res)) : undefined))
            .catch(() => undefined),
        );
        return guardado;
      }

      return fetch(req).catch(() =>
        // Una navegación a una ruta que no está guardada (un enlace con
        // parámetros raros) cae en la portada, que sí está. Mejor la app que la
        // pantalla de "no se puede acceder a este sitio".
        (req.mode === 'navigate'
          ? caches.match('/').then((p) => p ?? Response.error())
          : Response.error()),
      );
    }),
  );
});
`;

writeFileSync(join(SALIDA, 'sw.js'), sw);
console.log(`sw.js generado · versión ${version} · ${archivos.length} archivos en caché`);

// ---------------------------------------------------------------------------
// Huellas de los scripts en línea, para no aflojar la política de contenido
// ---------------------------------------------------------------------------
//
// Next pone en cada página un script en línea con los datos de hidratación. La
// política del servidor es `script-src 'self'`, que los bloquea: sin esto la app
// se vería pero no respondería a nada.
//
// La salida fácil sería agregar 'unsafe-inline', que es justamente abrir la
// puerta que esa política cierra. En vez de eso se calcula la huella SHA-256 de
// cada script y se la declara: el navegador ejecuta exactamente esos y ningún
// otro. Se generan acá porque cambian en cada build.

const PATRON_INLINE = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;

const huellas = new Set();
for (const archivo of listarArchivos(SALIDA)) {
  if (!archivo.endsWith('.html')) continue;
  const html = readFileSync(archivo, 'utf8');
  for (const m of html.matchAll(PATRON_INLINE)) {
    huellas.add(`'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  }
}

writeFileSync(
  join(SALIDA, 'csp-script-hashes.json'),
  JSON.stringify([...huellas].sort(), null, 2),
);
console.log(`csp-script-hashes.json generado · ${huellas.size} scripts en línea declarados`);
