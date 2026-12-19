/**
 * El depósito local de la compu del barco (IndexedDB).
 *
 * Es el único lugar donde el trabajo está a salvo mientras no hay señal, así que
 * manda él: la pantalla escribe acá en cada tecla y recién después, cuando y si
 * hay internet, un proceso aparte lo sube. Nunca al revés. Si se corta la luz en
 * mitad de un zafarrancho, lo que se recupera es lo que está acá.
 *
 * No se usa localStorage: guarda solo texto, es sincrónico (traba la pantalla) y
 * tiene unos pocos megas. Acá hay que guardar además el escaneo del formulario
 * firmado, que es un archivo.
 */

import type { Datos, DefinicionFormulario, Buque, Usuario } from './tipos';

const BASE = 'sgs';
const VERSION = 1;

export const ALMACEN_REGISTROS = 'registros';
export const ALMACEN_ADJUNTOS = 'adjuntos';
export const ALMACEN_CACHE = 'cache';

/** Por qué un registro local todavía no está igual que el del servidor. */
export type EstadoSync =
  /** Se está editando a bordo. Todavía no hay nada que subir. */
  | 'editando'
  /** Terminado y esperando señal para subir. */
  | 'pendiente'
  /** Subiendo ahora mismo. */
  | 'subiendo'
  /** Igual que en el servidor. */
  | 'subido'
  /** Alguien más lo cambió mientras esto se editaba sin señal. Lo resuelve tierra. */
  | 'conflicto'
  /** La subida falló por algo que no es falta de señal. Hay que mirarlo. */
  | 'error';

export interface RegistroLocal {
  /** Lo genera esta compu al abrir el formulario. Es la identidad del borrador
   *  mientras el servidor todavía no sabe que existe. */
  clientUuid: string;
  /** El id del servidor, una vez subido. */
  serverId: string | null;
  recordTypeId: string;
  recordCode: string;
  recordName: string;
  vesselId: string | null;
  occurredAt: string;
  marea: string | null;
  data: Datos;
  /** La revisión del servidor sobre la que se está editando. Se manda al subir
   *  para que el servidor detecte si mientras tanto el registro cambió. */
  baseRevision: number | null;
  estadoSync: EstadoSync;
  /** true cuando el capitán apretó "Enviar a tierra": al subir, además de
   *  guardar, hay que pasarlo a revisión. */
  enviarARevision: boolean;
  /** Qué salió mal, para poder mostrarlo en vez de un cartel genérico. */
  ultimoError: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface AdjuntoLocal {
  id: string;
  clientUuid: string;
  nombre: string;
  tipo: string;
  blob: Blob;
  kind: 'formulario_firmado' | 'evidencia';
  subido: boolean;
  creadoEn: string;
}

interface Cache {
  clave: string;
  valor: unknown;
}

let conexion: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (conexion) return conexion;
  conexion = new Promise((resolve, reject) => {
    const req = indexedDB.open(BASE, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ALMACEN_REGISTROS)) {
        const s = db.createObjectStore(ALMACEN_REGISTROS, { keyPath: 'clientUuid' });
        s.createIndex('estadoSync', 'estadoSync');
        s.createIndex('serverId', 'serverId');
      }
      if (!db.objectStoreNames.contains(ALMACEN_ADJUNTOS)) {
        const s = db.createObjectStore(ALMACEN_ADJUNTOS, { keyPath: 'id' });
        s.createIndex('clientUuid', 'clientUuid');
        s.createIndex('subido', 'subido');
      }
      if (!db.objectStoreNames.contains(ALMACEN_CACHE)) {
        db.createObjectStore(ALMACEN_CACHE, { keyPath: 'clave' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir el depósito local'));
  });
  return conexion;
}

function correr<T>(
  almacen: string,
  modo: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return abrir().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(almacen, modo);
    const req = fn(tx.objectStore(almacen));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error en el depósito local'));
  }));
}

// --- Registros -------------------------------------------------------------

export const guardarRegistro = (r: RegistroLocal): Promise<IDBValidKey> =>
  correr(ALMACEN_REGISTROS, 'readwrite', (s) => s.put(r));

export const leerRegistro = (clientUuid: string): Promise<RegistroLocal | undefined> =>
  correr(ALMACEN_REGISTROS, 'readonly', (s) => s.get(clientUuid));

export const listarRegistros = (): Promise<RegistroLocal[]> =>
  correr<RegistroLocal[]>(ALMACEN_REGISTROS, 'readonly', (s) => s.getAll())
    .then((rs) => rs.sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn)));

export const borrarRegistro = (clientUuid: string): Promise<undefined> =>
  correr(ALMACEN_REGISTROS, 'readwrite', (s) => s.delete(clientUuid));

/** Los que esperan señal. Es lo que cuenta el cartel "pendiente de subir". */
export async function listarPendientes(): Promise<RegistroLocal[]> {
  const todos = await listarRegistros();
  return todos.filter((r) => r.estadoSync === 'pendiente' || r.estadoSync === 'error');
}

/**
 * Cambia un registro sin pisar lo que haya cambiado en el medio.
 *
 * Importa porque la pantalla y el proceso de subida escriben sobre el mismo
 * registro: si el sync guardara el objeto entero que leyó hace dos segundos,
 * borraría lo que el capitán tipeó mientras tanto.
 */
export async function modificarRegistro(
  clientUuid: string,
  cambio: (r: RegistroLocal) => RegistroLocal,
): Promise<RegistroLocal | null> {
  const actual = await leerRegistro(clientUuid);
  if (!actual) return null;
  const nuevo = cambio(actual);
  await guardarRegistro(nuevo);
  return nuevo;
}

// --- Adjuntos --------------------------------------------------------------

export const guardarAdjunto = (a: AdjuntoLocal): Promise<IDBValidKey> =>
  correr(ALMACEN_ADJUNTOS, 'readwrite', (s) => s.put(a));

export const borrarAdjunto = (id: string): Promise<undefined> =>
  correr(ALMACEN_ADJUNTOS, 'readwrite', (s) => s.delete(id));

export async function adjuntosDe(clientUuid: string): Promise<AdjuntoLocal[]> {
  const todos = await correr<AdjuntoLocal[]>(ALMACEN_ADJUNTOS, 'readonly', (s) => s.getAll());
  return todos.filter((a) => a.clientUuid === clientUuid);
}

export async function adjuntosSinSubir(): Promise<AdjuntoLocal[]> {
  const todos = await correr<AdjuntoLocal[]>(ALMACEN_ADJUNTOS, 'readonly', (s) => s.getAll());
  return todos.filter((a) => !a.subido);
}

// --- Cache de catálogo y sesión -------------------------------------------
//
// Sin esto la app no abre sin señal: necesita saber qué formularios existen,
// cómo son sus campos y quién está usando la compu, y nada de eso se puede
// pedir en medio del mar.

async function leerCache<T>(clave: string): Promise<T | null> {
  const fila = await correr<Cache | undefined>(ALMACEN_CACHE, 'readonly', (s) => s.get(clave));
  return (fila?.valor as T) ?? null;
}

const escribirCache = (clave: string, valor: unknown): Promise<IDBValidKey> =>
  correr(ALMACEN_CACHE, 'readwrite', (s) => s.put({ clave, valor }));

export interface SesionGuardada {
  token: string;
  usuario: Usuario;
  /** Cuándo se consiguió el token. El servidor lo vence a las 12 horas, pero la
   *  app igual tiene que abrir después: lo que vence es la capacidad de subir,
   *  no la de trabajar. */
  obtenidoEn: string;
}

export const guardarSesion = (s: SesionGuardada) => escribirCache('sesion', s);
export const leerSesion = () => leerCache<SesionGuardada>('sesion');
export const borrarSesion = () => escribirCache('sesion', null);

export const guardarCatalogo = (defs: DefinicionFormulario[]) => escribirCache('catalogo', defs);
export const leerCatalogo = () => leerCache<DefinicionFormulario[]>('catalogo');

export const guardarBuques = (b: Buque[]) => escribirCache('buques', b);
export const leerBuques = () => leerCache<Buque[]>('buques');
