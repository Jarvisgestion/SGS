'use client';

/**
 * La pantalla donde se carga el registro. Es la que tiene que aguantar un corte
 * de luz en el peor momento.
 *
 * Cómo lo logra: **cada cambio se escribe en la compu antes de que pase nada
 * más**. No hay botón de guardar que alguien pueda olvidarse de apretar, ni un
 * "guardando…" que dependa de la señal. Si se corta la luz mientras se escribe
 * el séptimo asistente, al volver están los seis primeros y el séptimo a medias.
 *
 * El botón "Enviar a tierra" no manda nada por internet: marca el registro como
 * terminado y lo deja en la cola. Subirlo es problema del sincronizador, que lo
 * hará cuando haya señal, esta tarde o en tres días.
 */

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import BarraEstado from '@/componentes/BarraEstado';
import FormularioDinamico from '@/componentes/FormularioDinamico';
import { useSesion } from '@/lib/sesion';
import {
  type AdjuntoLocal, type RegistroLocal, adjuntosDe, borrarAdjunto, borrarRegistro,
  guardarAdjunto, leerBuques, leerCatalogo, leerRegistro, modificarRegistro,
} from '@/lib/almacen';
import type { Buque, Datos, DefinicionFormulario } from '@/lib/tipos';
import { recontar, sincronizar } from '@/lib/sync';

const TIPOS_ACEPTADOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'];
const POR_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', heic: 'image/heic', webp: 'image/webp',
};

const pesar = (n: number) =>
  n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} kB`;

function Contenido() {
  const router = useRouter();
  const params = useSearchParams();
  const clientUuid = params.get('b');
  const { cargando: cargandoSesion, sesion } = useSesion();

  const [registro, setRegistro] = useState<RegistroLocal | null>(null);
  const [definicion, setDefinicion] = useState<DefinicionFormulario | null>(null);
  const [buques, setBuques] = useState<Buque[]>([]);
  const [adjuntos, setAdjuntos] = useState<AdjuntoLocal[]>([]);
  const [guardadoEn, setGuardadoEn] = useState<string | null>(null);
  const [faltantes, setFaltantes] = useState<string[]>([]);
  const [errorAdjunto, setErrorAdjunto] = useState<string | null>(null);
  const [noExiste, setNoExiste] = useState(false);

  // El último estado conocido, para no depender de que React haya terminado de
  // renderizar cuando hay que escribir en el depósito.
  const ultimo = useRef<RegistroLocal | null>(null);

  const recargarAdjuntos = useCallback(async (uuid: string) => {
    setAdjuntos(await adjuntosDe(uuid));
  }, []);

  useEffect(() => {
    if (!clientUuid || !sesion) return;
    let vigente = true;
    void (async () => {
      const r = await leerRegistro(clientUuid);
      if (!vigente) return;
      if (!r) { setNoExiste(true); return; }
      ultimo.current = r;
      setRegistro(r);
      const catalogo = (await leerCatalogo()) ?? [];
      setDefinicion(catalogo.find((d) => d.id === r.recordTypeId) ?? null);
      setBuques((await leerBuques()) ?? []);
      await recargarAdjuntos(clientUuid);
    })();
    return () => { vigente = false; };
  }, [clientUuid, sesion, recargarAdjuntos]);

  /**
   * El corazón de todo esto: escribir en la compu en cada cambio.
   *
   * Sin rebote ni esperas. Una escritura en IndexedDB cuesta menos de un
   * milisegundo y nadie tipea tan rápido como para que se note; en cambio, un
   * rebote de 300 ms es exactamente la ventana en la que se corta la luz y se
   * pierde lo último que alguien escribió.
   */
  const guardar = useCallback(async (cambio: Partial<RegistroLocal>) => {
    const base = ultimo.current;
    if (!base) return;
    // Si el cambio trae un estado explícito manda ese: es el caso de "Enviar a
    // tierra", que justamente lo que hace es cambiar el estado. Si no lo trae,
    // es una edición: volver a tocar un registro que ya estaba en la cola lo
    // devuelve a "editando", para que el sincronizador no lo suba a mitad de
    // una corrección.
    const estadoSync: RegistroLocal['estadoSync'] = cambio.estadoSync
      ?? (base.estadoSync === 'subido' || base.estadoSync === 'conflicto'
        ? base.estadoSync
        : 'editando');

    const nuevo: RegistroLocal = {
      ...base,
      ...cambio,
      estadoSync,
      actualizadoEn: new Date().toISOString(),
    };
    ultimo.current = nuevo;
    setRegistro(nuevo);
    await modificarRegistro(nuevo.clientUuid, () => nuevo);
    setGuardadoEn(new Date().toLocaleTimeString('es-AR'));
  }, []);

  const cambiarCampo = useCallback((clave: string, valor: unknown) => {
    const base = ultimo.current;
    if (!base) return;
    const datos: Datos = { ...base.data };
    if (valor === null || valor === '' || (Array.isArray(valor) && valor.length === 0)) {
      delete datos[clave];
    } else {
      datos[clave] = valor;
    }
    void guardar({ data: datos });
  }, [guardar]);

  async function adjuntar(archivo: File) {
    setErrorAdjunto(null);
    const ext = archivo.name.split('.').pop()?.toLowerCase() ?? '';
    const tipo = archivo.type || POR_EXTENSION[ext] || '';
    if (!TIPOS_ACEPTADOS.includes(tipo)) {
      setErrorAdjunto(`No se puede adjuntar "${archivo.name}": se aceptan PDF y fotos `
                    + '(JPEG, PNG, HEIC, WebP).');
      return;
    }
    if (archivo.size > 25 * 1024 * 1024) {
      setErrorAdjunto(`"${archivo.name}" pesa ${pesar(archivo.size)}. El máximo es 25 MB.`);
      return;
    }
    if (!registro) return;
    // Se guarda el archivo entero en la compu. Sacar la foto del formulario
    // firmado en alta mar y que la app diga "subí cuando tengas señal" es el
    // caso normal, no la excepción.
    await guardarAdjunto({
      id: crypto.randomUUID(),
      clientUuid: registro.clientUuid,
      nombre: archivo.name,
      tipo,
      blob: archivo,
      kind: 'formulario_firmado',
      subido: false,
      creadoEn: new Date().toISOString(),
    });
    await recargarAdjuntos(registro.clientUuid);
  }

  /** Marca el registro como terminado y lo deja en la cola. No manda nada ahora. */
  async function enviarATierra() {
    if (!registro || !definicion) return;

    // Los obligatorios se avisan acá y no al subir: si el error apareciera recién
    // cuando vuelve la señal, el capitán ya no se acuerda del zafarrancho.
    const faltan = definicion.fieldSchema
      .filter((c) => c.required && c.type !== 'signature_block')
      .filter((c) => {
        const v = registro.data[c.key];
        return v === undefined || v === null || v === ''
          || (Array.isArray(v) && v.length === 0);
      })
      .map((c) => c.label ?? c.key);
    setFaltantes(faltan);
    if (faltan.length) return;

    await guardar({ estadoSync: 'pendiente', enviarARevision: true });
    await recontar();
    void sincronizar();
    router.push('/');
  }

  async function descartar() {
    if (!registro) return;
    if (!confirm('¿Borrar este registro de esta compu? No se puede deshacer.')) return;
    for (const a of adjuntos) await borrarAdjunto(a.id);
    await borrarRegistro(registro.clientUuid);
    await recontar();
    router.push('/');
  }

  if (cargandoSesion) return <div className="contenedor"><p>Abriendo…</p></div>;
  if (!sesion) return null;
  if (noExiste) {
    return (
      <div className="contenedor">
        <div className="aviso aviso-problema">Ese registro no está en esta compu.</div>
        <Link href="/">Volver</Link>
      </div>
    );
  }
  if (!registro || !definicion) return <div className="contenedor"><p>Abriendo…</p></div>;

  const cerrado = registro.estadoSync === 'subido' || registro.estadoSync === 'conflicto';
  const tieneRespaldo = adjuntos.length > 0;

  return (
    <>
      <BarraEstado nombreUsuario={sesion.usuario.fullName} />
      <div className="contenedor">
        <h1>{definicion.name}</h1>
        <p className="ayuda">
          {definicion.code} · formulario v{definicion.version}
        </p>

        {registro.estadoSync === 'conflicto' && (
          <div className="aviso aviso-problema">
            <strong>Este registro cambió en el servidor mientras se editaba acá.</strong>
            <br />
            Tu versión quedó guardada entera y la resuelve tierra. No se perdió nada,
            pero no sigas editando esta copia hasta que te avisen.
          </div>
        )}

        {registro.estadoSync === 'error' && registro.ultimoError && (
          <div className="aviso aviso-problema">
            No se pudo subir: {registro.ultimoError}
          </div>
        )}

        {registro.estadoSync === 'pendiente' && (
          <div className="aviso aviso-espera">
            Terminado y esperando señal. Se sube solo; no hace falta hacer nada más.
          </div>
        )}

        {registro.estadoSync === 'subido' && (
          <div className="aviso aviso-ok">Subido a tierra.</div>
        )}

        <div className="panel">
          <h3>Identificación</h3>

          <div className="campo">
            <label htmlFor="buque">Buque</label>
            <select
              id="buque"
              value={registro.vesselId ?? ''}
              disabled={cerrado}
              onChange={(e) => { void guardar({ vesselId: e.target.value || null }); }}
            >
              <option value="">—</option>
              {buques.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}{b.matricula ? ` (${b.matricula})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="campo">
            <label htmlFor="fecha">Fecha y hora</label>
            <input
              id="fecha"
              type="datetime-local"
              disabled={cerrado}
              value={registro.occurredAt.slice(0, 16)}
              onChange={(e) => {
                const v = e.target.value;
                if (v) void guardar({ occurredAt: new Date(v).toISOString() });
              }}
            />
          </div>

          <div className="campo">
            <label htmlFor="marea">Marea / Singladura</label>
            <input
              id="marea"
              type="text"
              disabled={cerrado}
              value={registro.marea ?? ''}
              onChange={(e) => { void guardar({ marea: e.target.value || null }); }}
            />
          </div>
        </div>

        <div className="panel">
          <FormularioDinamico
            esquema={definicion.fieldSchema}
            datos={registro.data}
            deshabilitado={cerrado}
            alCambiar={cambiarCampo}
          />
        </div>

        {definicion.requiresSignedAttachment && (
          <div className="panel">
            <h3>Formulario en papel firmado</h3>
            <p className="ayuda">
              La firma digital todavía no está habilitada por PNA. El respaldo válido
              es este formulario impreso, firmado a mano y escaneado o fotografiado.
              Tierra no puede aprobar el registro sin él.
            </p>

            <div className={`aviso ${tieneRespaldo ? 'aviso-ok' : 'aviso-espera'}`}>
              {tieneRespaldo
                ? 'Respaldo adjunto. Se sube junto con el registro.'
                : 'Falta adjuntar el formulario firmado.'}
            </div>

            {adjuntos.map((a) => (
              <div className="item" key={a.id}>
                <span>
                  <span className="titulo">{a.nombre}</span>
                  <br />
                  <span className="detalle">
                    {pesar(a.blob.size)} · {a.subido ? 'subido' : 'en esta compu, pendiente de subir'}
                  </span>
                </span>
                <span className="espacio" />
                {!a.subido && (
                  <button
                    type="button"
                    className="chico peligro"
                    onClick={() => {
                      void borrarAdjunto(a.id).then(() => recargarAdjuntos(registro.clientUuid));
                    }}
                  >
                    Quitar
                  </button>
                )}
              </div>
            ))}

            {errorAdjunto && <div className="aviso aviso-problema">{errorAdjunto}</div>}

            {!cerrado && (
              <div className="campo" style={{ marginTop: '.8rem' }}>
                <label htmlFor="archivo">Adjuntar el formulario firmado</label>
                <input
                  id="archivo"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.heic,.webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void adjuntar(f);
                    e.target.value = '';
                  }}
                />
              </div>
            )}
          </div>
        )}

        {faltantes.length > 0 && (
          <div className="aviso aviso-problema">
            Falta completar: {faltantes.join(', ')}.
          </div>
        )}

        <div className="botonera no-imprimir">
          {!cerrado && (
            <button type="button" className="principal" onClick={() => { void enviarATierra(); }}>
              Enviar a tierra
            </button>
          )}
          <Link href={`/imprimir/?b=${registro.clientUuid}`}>
            <button type="button">Imprimir para firmar</button>
          </Link>
          <Link href="/"><button type="button">Volver</button></Link>
          <span style={{ flex: 1 }} />
          {guardadoEn && (
            <span className="ayuda" style={{ alignSelf: 'center', margin: 0 }}>
              Guardado en esta compu a las {guardadoEn}
            </span>
          )}
          {!cerrado && (
            <button type="button" className="peligro" onClick={() => { void descartar(); }}>
              Borrar
            </button>
          )}
        </div>
      </div>
    </>
  );
}

export default function PaginaRegistro() {
  // useSearchParams necesita un límite de Suspense en el export estático.
  return (
    <Suspense fallback={<div className="contenedor"><p>Abriendo…</p></div>}>
      <Contenido />
    </Suspense>
  );
}
