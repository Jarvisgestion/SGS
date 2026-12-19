'use client';

/**
 * La página que se manda a la impresora.
 *
 * Arma los datos desde el depósito local, no desde el servidor: hay que poder
 * imprimir el formulario para firmarlo estando en el mar, que es exactamente
 * cuando se hace el zafarrancho.
 */

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Impresion, { type DatosImpresion } from '@/componentes/Impresion';
import { useSesion } from '@/lib/sesion';
import { leerBuques, leerCatalogo, leerRegistro } from '@/lib/almacen';
import './impresion.css';

function Contenido() {
  const params = useSearchParams();
  const clientUuid = params.get('b');
  const { cargando, sesion } = useSesion();
  const [datos, setDatos] = useState<DatosImpresion | null>(null);
  const [sinDatos, setSinDatos] = useState(false);

  useEffect(() => {
    if (!clientUuid || !sesion) return;
    let vigente = true;
    void (async () => {
      const r = await leerRegistro(clientUuid);
      const catalogo = (await leerCatalogo()) ?? [];
      const buques = (await leerBuques()) ?? [];
      if (!vigente) return;
      const def = r ? catalogo.find((d) => d.id === r.recordTypeId) : null;
      if (!r || !def) { setSinDatos(true); return; }
      const buque = buques.find((b) => b.id === r.vesselId) ?? null;
      setDatos({
        codigo: def.code,
        nombre: def.name,
        procedimiento: def.procedureName
          ? `${def.procedureCode} — ${def.procedureName}`
          : def.procedureCode,
        versionFormulario: def.version,
        // Todo el encabezado sale del catálogo de la empresa, que se descargó al
        // ingresar y está guardado en esta compu. Ningún dato de Pesantar está
        // escrito en el programa: otra empresa imprime su propio encabezado sin
        // tocar una línea de código.
        empresa: def.companyName,
        revisionManual: def.manualRevision,
        referenciaNormativa: def.regulationReference,
        vigenciaManual: def.manualEffectiveDate,
        buque: buque?.name ?? null,
        matricula: buque?.matricula ?? null,
        marea: r.marea,
        fecha: r.occurredAt,
        esquema: def.fieldSchema,
        datos: r.data,
        sinSubir: r.estadoSync !== 'subido',
      });
    })();
    return () => { vigente = false; };
  }, [clientUuid, sesion]);

  if (cargando) return <div className="contenedor"><p>Abriendo…</p></div>;
  if (!sesion) return null;
  if (sinDatos) {
    return (
      <div className="contenedor">
        <div className="aviso aviso-problema">Ese registro no está en esta compu.</div>
        <Link href="/">Volver</Link>
      </div>
    );
  }
  if (!datos) return <div className="contenedor"><p>Armando el formulario…</p></div>;

  return (
    <div className="contenedor">
      <div className="botonera no-imprimir" style={{ marginTop: 0, marginBottom: '1rem' }}>
        <button type="button" className="principal" onClick={() => window.print()}>
          Imprimir
        </button>
        <Link href={`/registro/?b=${clientUuid}`}><button type="button">Volver</button></Link>
        <span className="ayuda" style={{ alignSelf: 'center', margin: 0 }}>
          Imprimilo, que se firme a mano, y después sacale una foto o escaneálo para
          adjuntarlo al registro.
        </span>
      </div>
      <Impresion r={datos} />
    </div>
  );
}

export default function PaginaImpresion() {
  return (
    <Suspense fallback={<div className="contenedor"><p>Abriendo…</p></div>}>
      <Contenido />
    </Suspense>
  );
}
