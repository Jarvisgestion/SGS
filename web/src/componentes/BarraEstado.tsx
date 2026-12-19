'use client';

/**
 * La barra de arriba: dice si hay señal y cuánto falta subir.
 *
 * Es la pieza que hace que trabajar sin internet no dé miedo. Sin un cartel que
 * diga "esto está guardado acá y se sube solo", la reacción natural de cualquiera
 * ante una app que no responde es volver a cargar todo, o imprimir por las dudas.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  type EstadoSincronizacion, arrancarSincronizacionAutomatica, sincronizar, suscribirse,
} from '@/lib/sync';

export default function BarraEstado({ nombreUsuario }: { nombreUsuario?: string }) {
  const [estado, setEstado] = useState<EstadoSincronizacion | null>(null);

  useEffect(() => {
    const desuscribir = suscribirse(setEstado);
    const detener = arrancarSincronizacionAutomatica();
    return () => { desuscribir(); detener(); };
  }, []);

  if (!estado) {
    return (
      <div className="barra">
        <span className="marca">SGS</span>
      </div>
    );
  }

  const { enLinea, sincronizando, pendientes, conflictos, errores, necesitaIngresar } = estado;

  return (
    <div className="barra">
      <Link href="/" className="marca" style={{ color: '#fff', textDecoration: 'none' }}>
        SGS
      </Link>

      {sincronizando ? (
        <span className="chip chip-espera"><span className="punto" />Subiendo…</span>
      ) : !enLinea ? (
        // Sin señal no es un problema: es el estado normal a bordo. El cartel lo
        // dice en ese tono, porque si parece una falla alguien va a intentar
        // "arreglarlo" en medio de una marea.
        <span className="chip chip-espera">
          <span className="punto" />Sin internet · se guarda en esta compu
        </span>
      ) : (
        <span className="chip chip-ok"><span className="punto" />En línea</span>
      )}

      {pendientes > 0 && (
        <span className="chip chip-espera">
          {pendientes} pendiente{pendientes === 1 ? '' : 's'} de subir
        </span>
      )}

      {conflictos > 0 && (
        <span className="chip chip-problema">
          {conflictos} en conflicto
        </span>
      )}

      {errores > 0 && (
        <span className="chip chip-problema">
          {errores} con error
        </span>
      )}

      <span className="espacio" />

      {necesitaIngresar && (
        <Link href="/ingresar/">Reingresar para subir</Link>
      )}

      {enLinea && !sincronizando && pendientes > 0 && (
        <button
          type="button"
          className="chico"
          onClick={() => { void sincronizar(); }}
        >
          Subir ahora
        </button>
      )}

      {nombreUsuario && <span>{nombreUsuario}</span>}
    </div>
  );
}
