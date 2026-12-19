'use client';

/**
 * El formulario impreso.
 *
 * Esta pantalla es el centro del circuito que se acordó, no un extra: se carga en
 * la compu, se imprime **esto**, se firma a mano sobre el papel, y el escaneo de
 * ese papel es la evidencia válida ante PNA. Si el impreso no se parece al
 * formulario del manual, no sirve.
 *
 * Por eso reproduce el encabezado del MGS, la identificación, los casilleros con
 * ☑/☐ y la tabla de asistentes con sus catorce renglones y su columna de firma en
 * blanco — todo armado desde el mismo field_schema con el que se cargó, no
 * dibujado a mano para un registro en particular.
 */

import type { Campo, Columna, Datos, Esquema } from '@/lib/tipos';

export interface DatosImpresion {
  codigo: string;
  nombre: string;
  procedimiento: string;
  versionFormulario: number;
  empresa: string;
  revisionManual: string | null;
  referenciaNormativa: string | null;
  vigenciaManual: string | null;
  buque: string | null;
  matricula: string | null;
  marea: string | null;
  fecha: string;
  esquema: Esquema;
  datos: Datos;
  /** Si el registro todavía no se subió, el impreso lo dice. */
  sinSubir: boolean;
}

const soloFecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-AR') : '';
const soloHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';

function textoSimple(campo: Campo | Columna, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '';
  if (campo.type === 'boolean') return valor === true ? 'Sí' : 'No';
  if (campo.type === 'date') return soloFecha(String(valor));
  if (campo.type === 'datetime') return new Date(String(valor)).toLocaleString('es-AR');
  return String(valor);
}

function visible(campo: Campo, datos: Datos): boolean {
  if (!campo.visible_si) return true;
  return datos[campo.visible_si.campo] === campo.visible_si.igual_a;
}

function Bloque({ campo, datos }: { campo: Campo; datos: Datos }) {
  const valor = datos[campo.key];

  if (campo.type === 'section') return <h3 className="p-seccion">{campo.label ?? campo.key}</h3>;
  if (campo.type === 'signature_block') return null;  // van al pie
  if (campo.type === 'file') return null;

  // Un `select` del formulario de papel no es una lista desplegable: es una fila
  // de casilleros donde se marca con una X. Se imprime como tal.
  if (campo.type === 'select') {
    return (
      <div className="p-campo">
        <div className="p-etiqueta">{campo.label ?? campo.key}: (marque con una X)</div>
        <div className="p-opciones">
          {(campo.options ?? []).map((o) => (
            <span className="p-opcion" key={o}>{valor === o ? '☑' : '☐'} {o}</span>
          ))}
        </div>
      </div>
    );
  }

  if (campo.type === 'checklist' || campo.type === 'multiselect') {
    const marcados = (Array.isArray(valor) ? valor : []) as string[];
    return (
      <div className="p-campo">
        <div className="p-etiqueta">{campo.label ?? campo.key}</div>
        <div className="p-opciones">
          {(campo.options ?? []).map((o) => (
            <span className="p-opcion" key={o}>{marcados.includes(o) ? '☑' : '☐'} {o}</span>
          ))}
        </div>
      </div>
    );
  }

  if (campo.type === 'table') {
    const filas = (Array.isArray(valor) ? valor : []) as Array<Record<string, unknown>>;
    const columnas = campo.columns ?? [];
    // min_print_rows viene del formulario de papel: la planilla de asistentes de
    // Pesantar tiene catorce renglones, y los que sobran se completan a mano
    // durante el ejercicio. Imprimir solo los cargados dejaría sin lugar al
    // tripulante que aparece a último momento.
    const total = Math.max(filas.length, campo.min_print_rows ?? 4);
    return (
      <div className="p-campo">
        <div className="p-etiqueta">{campo.label ?? campo.key}</div>
        <table className="p-tabla">
          <thead>
            <tr>
              <th className="p-num">N°</th>
              {columnas.map((c) => <th key={c.key}>{c.label ?? c.key}</th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: total }, (_, i) => (
              <tr key={i}>
                <td className="p-num">{i + 1}</td>
                {columnas.map((c) => (
                  // La columna marcada print_only sale siempre vacía: es donde
                  // cada tripulante firma de puño y letra.
                  <td key={c.key}>
                    {c.print_only ? '' : textoSimple(c, filas[i]?.[c.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const largo = campo.type === 'textarea';
  return (
    <div className={`p-campo ${largo ? '' : 'p-linea'}`}>
      <span className="p-etiqueta">{campo.label ?? campo.key}{largo ? '' : ':'}</span>
      {/* Un campo largo vacío se imprime como recuadro: así el impreso también
          sirve de formulario en blanco para completar a mano. */}
      <div className={largo ? 'p-valor p-caja' : 'p-valor'}>{textoSimple(campo, valor)}</div>
    </div>
  );
}

export default function Impresion({ r }: { r: DatosImpresion }) {
  const firmas = r.esquema.filter((c) => c.type === 'signature_block');

  return (
    <div className="hoja">
      <table className="p-encabezado">
        <tbody>
          <tr>
            <td className="p-empresa" rowSpan={3}>{r.empresa}</td>
            <td className="p-titulo" rowSpan={2}>
              <div>{r.referenciaNormativa ? `MGS ${r.referenciaNormativa}` : 'MGS'}</div>
              <div className="p-titulo-fuerte">SISTEMA DE GESTIÓN DE SEGURIDAD</div>
            </td>
            <td className="p-meta">N° de Revisión: {r.revisionManual ?? '—'}</td>
          </tr>
          <tr>
            <td className="p-meta">Fecha de vigencia: {soloFecha(r.vigenciaManual) || '—'}</td>
          </tr>
          <tr>
            <td className="p-meta">Procedimiento: {r.procedimiento}</td>
            <td className="p-meta">Código: {r.codigo} · Formulario v{r.versionFormulario}</td>
          </tr>
        </tbody>
      </table>

      <h2 className="p-nombre">{r.nombre.toUpperCase()}</h2>

      <table className="p-ident">
        <tbody>
          <tr>
            <th>Buque</th><th>Matrícula</th><th>Marea / Singladura</th><th>Fecha</th><th>Hora</th>
          </tr>
          <tr>
            <td>{r.buque ?? ''}</td>
            <td>{r.matricula ?? ''}</td>
            <td>{r.marea ?? ''}</td>
            <td>{soloFecha(r.fecha)}</td>
            <td>{soloHora(r.fecha)}</td>
          </tr>
        </tbody>
      </table>

      <div className="p-cuerpo">
        {r.esquema
          .filter((c) => visible(c, r.datos))
          .map((campo) => <Bloque key={campo.key} campo={campo} datos={r.datos} />)}
      </div>

      {firmas.length > 0 && (
        <div className="p-firmas">
          {firmas.map((f) => (
            <div className="p-firma" key={f.key}>
              <div className="p-firma-linea" />
              <div className="p-firma-rol">{f.label ?? f.signer_role}</div>
              <div className="p-firma-aclara">Aclaración y fecha</div>
            </div>
          ))}
        </div>
      )}

      <div className="p-pie">
        {/* Que nadie confunda este papel recién salido de la impresora con la
            evidencia: la evidencia es este mismo papel DESPUÉS de firmarlo. */}
        <div>
          La firma digital no se encuentra habilitada. Este impreso reproduce los datos
          cargados en la plataforma; la evidencia válida es este formulario firmado a mano.
        </div>
        {r.sinSubir && (
          <div>
            Registro todavía no sincronizado con tierra al momento de imprimir.
          </div>
        )}
      </div>
    </div>
  );
}
