/**
 * El cliente de la API que ya existe (app/src/routes).
 *
 * Una sola regla, y es la que hace que todo lo demás funcione sin internet:
 * **ninguna pantalla llama a esto directamente para mostrar lo que el capitán
 * está cargando**. La pantalla lee y escribe en el depósito local; este módulo lo
 * usa el sincronizador, y las pantallas solo para lo que de verdad necesita
 * estar en línea (ingresar, mirar la bandeja de tierra, bajar el catálogo).
 */

import type {
  Buque, DefinicionFormulario, Procedimiento, RegistroServidor, Usuario, Datos,
} from './tipos';

/** Mismo origen: el Express sirve la app y la API. Un solo despliegue. */
const BASE = '/api';

export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    mensaje: string,
    readonly cuerpo?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }

  /** El token venció o no sirve: hay que volver a ingresar para poder subir. */
  get esDeSesion(): boolean {
    return this.status === 401 || this.status === 403;
  }

  /** El registro cambió en el servidor mientras esto se editaba sin señal. */
  get esConflicto(): boolean {
    return this.status === 409;
  }
}

/** Falta de red, no una respuesta del servidor. Se reintenta solo. */
export class SinSeñal extends Error {
  constructor() {
    super('Sin conexión con el servidor');
    this.name = 'SinSeñal';
  }
}

async function pedir<T>(
  token: string | null,
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${ruta}`, {
      method: metodo,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    // fetch solo tira excepción cuando no llegó a hablar con nadie. Eso es falta
    // de señal, que a bordo es lo normal: no es un error que haya que mostrar.
    throw new SinSeñal();
  }

  const datos = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const mensaje = (datos as { error?: string } | null)?.error ?? `Error ${res.status}`;
    throw new ErrorApi(res.status, mensaje, datos);
  }
  return datos as T;
}

// --- Sesión ----------------------------------------------------------------

export const ingresar = (email: string, password: string) =>
  pedir<{ token: string; user: Usuario }>(null, 'POST', '/auth/login', { email, password });

export const quienSoy = (token: string) =>
  pedir<{ user: Usuario }>(token, 'GET', '/me');

// --- Catálogo --------------------------------------------------------------

export const traerCatalogo = (token: string) =>
  pedir<{ procedures: Procedimiento[]; pilotProcedures: string[] | null }>(
    token, 'GET', '/catalog');

export const traerFormulario = (token: string, recordTypeId: string) =>
  pedir<DefinicionFormulario>(token, 'GET', `/catalog/${recordTypeId}`);

export const traerBuques = (token: string) =>
  pedir<{ vessels: Buque[] }>(token, 'GET', '/vessels');

// --- Registros -------------------------------------------------------------

export interface AltaRegistro {
  recordTypeId: string;
  vesselId: string | null;
  occurredAt: string;
  marea: string | null;
  data: Datos;
  clientUuid: string;
  submit?: boolean;
}

/**
 * Alta idempotente: mandar dos veces el mismo clientUuid no duplica nada. Es lo
 * que permite reintentar sin miedo cuando la respuesta se perdió en el camino,
 * que con señal de barco pasa seguido.
 */
export const crearRegistro = (token: string, alta: AltaRegistro) =>
  pedir<{ id: string; status: string; revision: number; yaExistia?: boolean }>(
    token, 'POST', '/records', alta);

export interface EdicionRegistro {
  data: Datos;
  marea?: string | null;
  occurredAt?: string;
  /** La revisión sobre la que se editó. Si el servidor ya tiene otra, responde
   *  409 y guarda esta versión en vez de pisar la suya. */
  baseRevision: number | null;
  deviceLabel?: string;
}

export const editarRegistro = (token: string, id: string, edicion: EdicionRegistro) =>
  pedir<{ id: string; status: string; revision: number }>(
    token, 'PATCH', `/records/${id}`, edicion);

export const enviarARevision = (token: string, id: string) =>
  pedir<{ id: string; status: string }>(token, 'POST', `/records/${id}/submit`, {});

export const traerRegistro = (token: string, id: string) =>
  pedir<RegistroServidor>(token, 'GET', `/records/${id}`);

export const listarRegistrosServidor = (token: string) =>
  pedir<{ records: Array<Record<string, unknown>> }>(token, 'GET', '/records');

// --- Adjuntos --------------------------------------------------------------

/**
 * El escaneo del formulario firmado. Va como cuerpo crudo con su content-type,
 * no como multipart: así es como lo recibe la API.
 */
export async function subirAdjunto(
  token: string,
  recordId: string,
  archivo: Blob,
  nombre: string,
  tipo: string,
  kind: 'formulario_firmado' | 'evidencia',
): Promise<{ id: string }> {
  const qs = new URLSearchParams({ fileName: nombre, kind });
  let res: Response;
  try {
    res = await fetch(`${BASE}/records/${recordId}/attachments?${qs}`, {
      method: 'POST',
      headers: { 'content-type': tipo, authorization: `Bearer ${token}` },
      body: archivo,
    });
  } catch {
    throw new SinSeñal();
  }
  if (!res.ok) {
    const cuerpo = await res.json().catch(() => null);
    throw new ErrorApi(res.status, (cuerpo as { error?: string } | null)?.error
      ?? `Error ${res.status} al subir el archivo`, cuerpo);
  }
  return res.json() as Promise<{ id: string }>;
}

// --- Tierra ----------------------------------------------------------------

export const traerPendientesDeRevision = (token: string) =>
  pedir<{ rows: Array<Record<string, unknown>> }>(token, 'GET', '/reports/pending');

export const traerConflictos = (token: string) =>
  pedir<{ rows: Array<Record<string, unknown>> }>(token, 'GET', '/reports/conflicts');

export const revisar = (
  token: string, id: string, decision: 'aprobado' | 'observado', comment?: string,
) => pedir<unknown>(token, 'POST', `/records/${id}/review`, { decision, comment });
