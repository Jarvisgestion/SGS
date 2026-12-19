/**
 * Asigna contraseña y PIN a los usuarios de la semilla de demo.
 *
 * El hash vive acá y no en el SQL porque el esquema de hashing (scrypt) es una
 * decisión de la aplicación: la base guarda el resultado, no el método.
 *
 * Uso: DATABASE_URL=... node dist/scripts/seed-credenciales.js
 */
import pg from 'pg';
import { config } from '../config.js';
import { hashSecret } from '../auth.js';

// Va con la credencial del dueño, no con la de la aplicación: `users` está bajo
// Row Level Security y sin contexto de empresa el UPDATE no alcanzaría ninguna
// fila — y lo haría en silencio, sin error.
const pool = new pg.Client({ connectionString: config.adminDatabaseUrl });
await pool.connect();

const DEMO = [
  { email: 'pd@demo.local',      password: 'demo1234', pin: '1234' },
  { email: 'capitan@demo.local', password: 'demo1234', pin: '2345' },
  { email: 'jm@demo.local',      password: 'demo1234', pin: '3456' },
  { email: 'guardia@demo.local', password: 'demo1234', pin: '4567' },
  // Pesantar, la empresa del piloto (db/seed/03_pesantar.sql).
  { email: 'capitan@pesantar.local', password: 'demo1234', pin: '2345' },
  { email: 'pd@pesantar.local',      password: 'demo1234', pin: '1234' },
];

const rows = await Promise.all(DEMO.map(async (u) => {
  const res = await pool.query(
    `UPDATE users SET password_hash = $2, pin_hash = $3 WHERE lower(email) = lower($1)
     RETURNING full_name, email`,
    [u.email, hashSecret(u.password), hashSecret(u.pin)],
  );
  return res.rows[0];
}));

for (const r of rows) {
  if (r) console.log(`credenciales asignadas: ${r.full_name} <${r.email}>`);
}
console.log('\nContraseña de todos: demo1234');
console.log('PIN: PD 1234 · Capitán 2345 · Jefe de Máquinas 3456 · Guardia 4567');
await pool.end();
