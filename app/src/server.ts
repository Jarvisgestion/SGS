import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { errorHandler } from './errors.js';
import { httpsOnly, rateLimit, securityHeaders } from './security.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter } from './routes/catalog.js';
import { recordsRouter } from './routes/records.js';
import { reportsRouter } from './routes/reports.js';
import { pool } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Qué interfaz se sirve.
 *
 * El front de producción es el de web/ (Next, export estático): un solo
 * despliegue sirve la API y la aplicación, y a bordo esos archivos quedan
 * guardados en la compu por el service worker.
 *
 * Si web/out no está —porque todavía no se construyó— se cae al cliente de
 * referencia en app/public, que es el del prototipo. Así el servidor nunca
 * arranca sin interfaz, y queda claro en el arranque cuál de las dos está.
 */
const frontNext = path.resolve(here, '..', '..', 'web', 'out');
const frontPrototipo = path.resolve(here, '..', 'public');
const publicDir = existsSync(path.join(frontNext, 'index.html')) ? frontNext : frontPrototipo;

export const app = express();

// El proveedor termina TLS por delante: sin esto, req.ip sería la del proxy y el
// límite de intentos contaría a todo el mundo como un solo visitante.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(httpsOnly);
app.use(securityHeaders);

// Las firmas manuscritas viajan como data URL de un canvas.
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch (err) {
    res.status(503).json({ ok: false, error: (err as Error).message });
  }
});

// Contraseñas y PIN son lo único adivinable a fuerza de intentos.
app.use('/api/auth/login', rateLimit({
  ventanaMs: 10 * 60_000, maximo: 10,
  mensaje: 'Demasiados intentos de ingreso.',
}));
app.use('/api/records/:id/signatures', rateLimit({
  ventanaMs: 10 * 60_000, maximo: 20,
  mensaje: 'Demasiados intentos de firma.',
}));

app.use('/api', authRouter);
app.use('/api', catalogRouter);
app.use('/api', recordsRouter);
app.use('/api', reportsRouter);

// Una ruta de API inexistente es un error, no la portada: devolverle el HTML a
// quien esperaba JSON produce diagnósticos desconcertantes.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Recurso inexistente' });
});

// El service worker no se cachea: si el navegador se quedara con uno viejo, la
// compu del barco seguiría abriendo una versión vieja de la app para siempre.
app.get('/sw.js', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  res.sendFile(path.join(publicDir, 'sw.js'));
});

app.use(express.static(publicDir));

// Cualquier otra ruta es navegación dentro de la app: se devuelve la portada y
// el front resuelve. Vale para /registro/?b=... cuando el archivo no existe.
app.get('*', (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));

app.use(errorHandler);

const isMain = process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`;
if (isMain) {
  app.listen(config.port, () => {
    console.log(`SGS escuchando en http://localhost:${config.port}`);
    console.log(`Interfaz: ${publicDir === frontNext ? 'web/out (Next)' : 'app/public (prototipo)'}`);
  });
}
