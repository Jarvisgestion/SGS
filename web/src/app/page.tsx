'use client';

/**
 * La bandeja de a bordo: lo que hay cargado en esta compu.
 *
 * Lee del depósito local, no del servidor. Eso no es una limitación del modo sin
 * internet: es cómo tiene que ser. Lo que el capitán necesita ver al abrir la app
 * es su propio trabajo, y su propio trabajo está acá.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import BarraEstado from '@/componentes/BarraEstado';
import { useSesion } from '@/lib/sesion';
import {
  type EstadoSync, type RegistroLocal, guardarRegistro, leerBuques, leerCatalogo, listarRegistros,
} from '@/lib/almacen';
import type { Buque, DefinicionFormulario } from '@/lib/tipos';
import { recontar, suscribirse } from '@/lib/sync';

const ETIQUETA: Record<EstadoSync, { texto: string; clase: string }> = {
  editando:  { texto: 'En edición',          clase: 'chip-espera' },
  pendiente: { texto: 'Pendiente de subir',  clase: 'chip-espera' },
  subiendo:  { texto: 'Subiendo…',           clase: 'chip-espera' },
  subido:    { texto: 'Subido',              clase: 'chip-ok' },
  conflicto: { texto: 'En conflicto',        clase: 'chip-problema' },
  error:     { texto: 'Con error',           clase: 'chip-problema' },
};

const fecha = (iso: string) => new Date(iso).toLocaleString('es-AR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export default function PaginaBandeja() {
  const router = useRouter();
  const { cargando, sesion, salir } = useSesion();
  const [registros, setRegistros] = useState<RegistroLocal[]>([]);
  const [catalogo, setCatalogo] = useState<DefinicionFormulario[]>([]);
  const [buques, setBuques] = useState<Buque[]>([]);

  const recargar = useCallback(async () => {
    setRegistros(await listarRegistros());
    setCatalogo((await leerCatalogo()) ?? []);
    setBuques((await leerBuques()) ?? []);
    await recontar();
  }, []);

  useEffect(() => { if (sesion) void recargar(); }, [sesion, recargar]);

  // La lista se vuelve a leer cada vez que el sincronizador cambia de estado.
  // Sin esto, un registro que se sube solo mientras la bandeja está abierta
  // seguiría mostrándose como "pendiente de subir" hasta que alguien recargue
  // la página — y la persona pensaría que no subió.
  useEffect(() => {
    if (!sesion) return;
    let anterior = '';
    return suscribirse((estado) => {
      const huella = `${estado.sincronizando}|${estado.pendientes}|${estado.conflictos}|${estado.errores}`;
      if (huella === anterior) return;
      anterior = huella;
      void (async () => { setRegistros(await listarRegistros()); })();
    });
  }, [sesion]);

  async function nuevo(def: DefinicionFormulario) {
    const ahora = new Date().toISOString();
    // El identificador lo pone esta compu, no el servidor: el borrador tiene que
    // existir y tener nombre propio aunque nunca haya habido señal.
    const clientUuid = crypto.randomUUID();
    const registro: RegistroLocal = {
      clientUuid,
      serverId: null,
      recordTypeId: def.id,
      recordCode: def.code,
      recordName: def.name,
      vesselId: sesion?.usuario.defaultVesselId ?? buques[0]?.id ?? null,
      occurredAt: ahora,
      marea: null,
      data: {},
      baseRevision: null,
      estadoSync: 'editando',
      enviarARevision: false,
      ultimoError: null,
      creadoEn: ahora,
      actualizadoEn: ahora,
    };
    await guardarRegistro(registro);
    router.push(`/registro/?b=${clientUuid}`);
  }

  if (cargando) return <div className="contenedor"><p>Abriendo…</p></div>;
  if (!sesion) return null;

  return (
    <>
      <BarraEstado nombreUsuario={sesion.usuario.fullName} />
      <div className="contenedor">
        <h1>Registros a bordo</h1>
        <p className="ayuda">
          Todo lo que cargás queda guardado en esta compu al instante y se sube solo
          cuando hay señal.
        </p>

        <h2 id="cargar">Cargar un registro</h2>
        {catalogo.length === 0 ? (
          <div className="aviso aviso-espera">
            Todavía no se descargaron los formularios en esta compu. Conectate a internet
            y volvé a ingresar para bajarlos.
          </div>
        ) : (
          <div className="lista" aria-labelledby="cargar">
            {catalogo.map((def) => (
              <button
                key={def.id}
                type="button"
                className="item item-nuevo"
                style={{ textAlign: 'left' }}
                onClick={() => { void nuevo(def); }}
              >
                <span>
                  <span className="titulo">{def.name}</span>
                  <br />
                  <span className="detalle">
                    {def.code}
                    {def.requiresSignedAttachment && ' · requiere el formulario firmado en papel'}
                  </span>
                </span>
                <span className="espacio" />
                <span aria-hidden>+</span>
              </button>
            ))}
          </div>
        )}

        <h2 id="cargados">Cargados en esta compu</h2>
        {registros.length === 0 ? (
          <p className="vacio">Todavía no hay registros cargados acá.</p>
        ) : (
          <div className="lista" aria-labelledby="cargados">
            {registros.map((r) => {
              const e = ETIQUETA[r.estadoSync];
              return (
                <Link
                  key={r.clientUuid}
                  href={`/registro/?b=${r.clientUuid}`}
                  className="item item-cargado"
                >
                  <span>
                    <span className="titulo">{r.recordName}</span>
                    <br />
                    <span className="detalle">
                      {r.recordCode} · {fecha(r.occurredAt)}
                      {r.marea && ` · marea ${r.marea}`}
                    </span>
                  </span>
                  <span className="espacio" />
                  <span className={`chip ${e.clase}`}>{e.texto}</span>
                </Link>
              );
            })}
          </div>
        )}

        <div className="botonera">
          <button type="button" onClick={() => { void salir(); }}>Salir</button>
        </div>
      </div>
    </>
  );
}
