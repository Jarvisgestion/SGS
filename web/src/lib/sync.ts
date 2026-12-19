/**
 * La subida automática: lo que pasa cuando vuelve la señal.
 *
 * Corre sola. La pantalla nunca la espera ni la llama para guardar: el capitán
 * guarda en la compu y sigue trabajando, y esto sube cuando puede. Esa
 * separación es la que hace que una señal intermitente no se note.
 *
 * Reglas que la gobiernan:
 *
 *  - **Nunca se pierde nada.** Si la subida falla, el registro queda en el
 *    depósito local exactamente como estaba, marcado para reintentar.
 *  - **Reintentar es gratis.** El alta manda siempre el mismo clientUuid, así
 *    que mandarla diez veces crea un solo registro.
 *  - **Falta de señal no es un error.** Es el estado normal a bordo: no se
 *    muestra un cartel rojo, se vuelve a intentar.
 *  - **Un choque de versiones no se resuelve acá.** Se marca y lo decide tierra,
 *    que es quien tiene con qué compararlo.
 */

import {
  type RegistroLocal, adjuntosDe, adjuntosSinSubir, guardarAdjunto,
  leerSesion, listarRegistros, modificarRegistro,
} from './almacen';
import {
  ErrorApi, SinSeñal, crearRegistro, editarRegistro, enviarARevision, subirAdjunto,
} from './api';

/** De qué compu vino, para que tierra sepa a quién preguntar ante un choque. */
function etiquetaDeEstaCompu(): string {
  const guardada = localStorage.getItem('sgs.compu');
  if (guardada) return guardada;
  // No identifica a la persona: identifica la máquina, que es lo que se necesita
  // para saber en qué compu quedó la otra versión.
  const nueva = `compu-${Math.random().toString(36).slice(2, 7)}`;
  localStorage.setItem('sgs.compu', nueva);
  return nueva;
}

export interface EstadoSincronizacion {
  enLinea: boolean;
  sincronizando: boolean;
  pendientes: number;
  conflictos: number;
  errores: number;
  /** El token venció: se puede seguir trabajando, pero no subir hasta reingresar. */
  necesitaIngresar: boolean;
  ultimaSincronizacion: string | null;
}

type Oyente = (estado: EstadoSincronizacion) => void;

let estado: EstadoSincronizacion = {
  enLinea: typeof navigator === 'undefined' ? false : navigator.onLine,
  sincronizando: false,
  pendientes: 0,
  conflictos: 0,
  errores: 0,
  necesitaIngresar: false,
  ultimaSincronizacion: null,
};

const oyentes = new Set<Oyente>();

export function suscribirse(fn: Oyente): () => void {
  oyentes.add(fn);
  fn(estado);
  return () => oyentes.delete(fn);
}

function emitir(cambio: Partial<EstadoSincronizacion>): void {
  estado = { ...estado, ...cambio };
  for (const fn of oyentes) fn(estado);
}

/** Recuenta lo que falta subir. Es lo que mira el cartel de la barra. */
export async function recontar(): Promise<void> {
  const todos = await listarRegistros();
  emitir({
    pendientes: todos.filter((r) => r.estadoSync === 'pendiente' || r.estadoSync === 'subiendo').length,
    conflictos: todos.filter((r) => r.estadoSync === 'conflicto').length,
    errores: todos.filter((r) => r.estadoSync === 'error').length,
  });
}

// Una sola corrida a la vez: dos corridas en paralelo subirían el mismo registro
// dos veces y competirían por la misma fila del depósito.
let corriendo = false;

export async function sincronizar(): Promise<void> {
  if (corriendo) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitir({ enLinea: false });
    return;
  }

  const sesion = await leerSesion();
  if (!sesion?.token) {
    emitir({ necesitaIngresar: true });
    return;
  }

  corriendo = true;
  emitir({ sincronizando: true });

  try {
    const todos = await listarRegistros();
    const aSubir = todos.filter(
      (r) => r.estadoSync === 'pendiente' || r.estadoSync === 'error' || r.estadoSync === 'subiendo',
    );

    for (const registro of aSubir) {
      await subirUno(sesion.token, registro);
    }

    await subirAdjuntosPendientes(sesion.token);

    emitir({
      enLinea: true,
      necesitaIngresar: false,
      ultimaSincronizacion: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof SinSeñal) emitir({ enLinea: false });
    else if (err instanceof ErrorApi && err.esDeSesion) emitir({ necesitaIngresar: true });
  } finally {
    corriendo = false;
    emitir({ sincronizando: false });
    await recontar();
  }
}

async function subirUno(token: string, registro: RegistroLocal): Promise<void> {
  await modificarRegistro(registro.clientUuid, (r) => ({ ...r, estadoSync: 'subiendo' }));

  try {
    let serverId = registro.serverId;
    let revision = registro.baseRevision;

    if (!serverId) {
      // Alta. Si la respuesta de un intento anterior se perdió, el servidor
      // devuelve el registro que ya tenía en vez de crear otro.
      const creado = await crearRegistro(token, {
        recordTypeId: registro.recordTypeId,
        vesselId: registro.vesselId,
        occurredAt: registro.occurredAt,
        marea: registro.marea,
        data: registro.data,
        clientUuid: registro.clientUuid,
      });
      serverId = creado.id;
      revision = creado.revision;
    } else {
      // Edición. baseRevision es sobre qué versión se editó: si el servidor ya
      // tiene otra, responde 409 y guarda esta versión en vez de pisar la suya.
      const editado = await editarRegistro(token, serverId, {
        data: registro.data,
        marea: registro.marea,
        occurredAt: registro.occurredAt,
        baseRevision: registro.baseRevision,
        deviceLabel: etiquetaDeEstaCompu(),
      });
      revision = editado.revision;
    }

    // Los adjuntos tienen que estar arriba antes de mandar a revisión: tierra no
    // puede aprobar un zafarrancho sin el papel firmado, y recibirlo sin el
    // adjunto solo genera una observación evitable.
    await subirAdjuntosDe(token, registro.clientUuid, serverId);

    if (registro.enviarARevision) {
      await enviarARevision(token, serverId);
    }

    await modificarRegistro(registro.clientUuid, (r) => ({
      ...r,
      serverId,
      baseRevision: revision,
      estadoSync: 'subido',
      enviarARevision: false,
      ultimoError: null,
    }));
  } catch (err) {
    if (err instanceof SinSeñal) {
      // Se cortó en el medio. Vuelve a la cola tal como estaba.
      await modificarRegistro(registro.clientUuid, (r) => ({ ...r, estadoSync: 'pendiente' }));
      throw err;
    }
    if (err instanceof ErrorApi && err.esConflicto) {
      // El servidor ya guardó esta versión como conflicto: no se perdió. Acá solo
      // se marca para que la pantalla lo diga y nadie siga editando en falso.
      await modificarRegistro(registro.clientUuid, (r) => ({
        ...r,
        estadoSync: 'conflicto',
        ultimoError: err.message,
      }));
      return;
    }
    if (err instanceof ErrorApi && err.esDeSesion) {
      await modificarRegistro(registro.clientUuid, (r) => ({ ...r, estadoSync: 'pendiente' }));
      throw err;
    }
    await modificarRegistro(registro.clientUuid, (r) => ({
      ...r,
      estadoSync: 'error',
      ultimoError: err instanceof Error ? err.message : 'Error desconocido',
    }));
  }
}

async function subirAdjuntosDe(token: string, clientUuid: string, serverId: string): Promise<void> {
  for (const a of await adjuntosDe(clientUuid)) {
    if (a.subido) continue;
    await subirAdjunto(token, serverId, a.blob, a.nombre, a.tipo, a.kind);
    await guardarAdjunto({ ...a, subido: true });
  }
}

/** Adjuntos de registros que ya se subieron en una corrida anterior. */
async function subirAdjuntosPendientes(token: string): Promise<void> {
  const registros = new Map((await listarRegistros()).map((r) => [r.clientUuid, r]));
  for (const a of await adjuntosSinSubir()) {
    const registro = registros.get(a.clientUuid);
    if (!registro?.serverId) continue;
    try {
      await subirAdjunto(token, registro.serverId, a.blob, a.nombre, a.tipo, a.kind);
      await guardarAdjunto({ ...a, subido: true });
    } catch (err) {
      if (err instanceof SinSeñal) throw err;
      // Un adjunto rechazado (tipo o tamaño) no puede frenar al resto.
    }
  }
}

/**
 * Arranca la subida automática.
 *
 * Tres disparadores, porque ninguno alcanza solo: el evento `online` del
 * navegador avisa tarde o nunca con las conexiones satelitales, volver a la
 * ventana es cuando la persona espera ver el estado al día, y el intervalo es la
 * red de seguridad para los dos casos anteriores.
 */
export function arrancarSincronizacionAutomatica(cadaMs = 60_000): () => void {
  if (typeof window === 'undefined') return () => {};

  const alVolverLaSeñal = () => { emitir({ enLinea: true }); void sincronizar(); };
  const alPerderla = () => emitir({ enLinea: false });
  const alVolverALaVentana = () => { if (!document.hidden) void sincronizar(); };

  window.addEventListener('online', alVolverLaSeñal);
  window.addEventListener('offline', alPerderla);
  document.addEventListener('visibilitychange', alVolverALaVentana);
  const reloj = window.setInterval(() => { void sincronizar(); }, cadaMs);

  void recontar();
  void sincronizar();

  return () => {
    window.removeEventListener('online', alVolverLaSeñal);
    window.removeEventListener('offline', alPerderla);
    document.removeEventListener('visibilitychange', alVolverALaVentana);
    window.clearInterval(reloj);
  };
}
