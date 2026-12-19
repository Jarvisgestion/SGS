'use client';

/**
 * Dibuja un formulario a partir del field_schema que define cada empresa.
 *
 * Igual que el renderer del prototipo, acá no hay una sola referencia a "P02-21"
 * ni a ningún registro concreto: si Pesantar cambia su formulario, o entra otra
 * empresa con uno distinto, esto no se toca. Esa es la razón de ser del modelo.
 *
 * Lo propio de la versión de a bordo: cada tecla avisa hacia arriba, para que el
 * trabajo quede guardado en la compu antes de que pase nada más.
 */

import { useCallback } from 'react';
import type { Campo, Columna, Datos, Esquema } from '@/lib/tipos';

interface Props {
  esquema: Esquema;
  datos: Datos;
  deshabilitado?: boolean;
  /** Se llama en cada cambio, campo por campo. Quien escucha guarda. */
  alCambiar: (clave: string, valor: unknown) => void;
}

const TIPO_INPUT: Partial<Record<Campo['type'], string>> = {
  text: 'text', number: 'number', date: 'date', time: 'time', datetime: 'datetime-local',
};

/** Un campo con `visible_si` solo aparece cuando la condición se cumple. */
function visible(campo: Campo, datos: Datos): boolean {
  if (!campo.visible_si) return true;
  return datos[campo.visible_si.campo] === campo.visible_si.igual_a;
}

function ControlSimple({
  campo, valor, deshabilitado, alCambiar, id,
}: {
  campo: Campo | Columna;
  valor: unknown;
  deshabilitado: boolean;
  alCambiar: (v: unknown) => void;
  id?: string;
}) {
  const comun = { id, disabled: deshabilitado, name: campo.key };

  if (campo.type === 'textarea') {
    return (
      <textarea
        {...comun}
        value={(valor as string) ?? ''}
        onChange={(e) => alCambiar(e.target.value === '' ? null : e.target.value)}
      />
    );
  }

  if (campo.type === 'select') {
    return (
      <select
        {...comun}
        value={(valor as string) ?? ''}
        onChange={(e) => alCambiar(e.target.value === '' ? null : e.target.value)}
      >
        <option value="">—</option>
        {(campo.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }

  if (campo.type === 'boolean') {
    return (
      <label className="opciones">
        <input
          {...comun}
          type="checkbox"
          checked={valor === true}
          onChange={(e) => alCambiar(e.target.checked)}
        />
        <span>{valor === true ? 'Sí' : 'No'}</span>
      </label>
    );
  }

  return (
    <input
      {...comun}
      type={TIPO_INPUT[campo.type] ?? 'text'}
      step={campo.type === 'number' ? 'any' : undefined}
      value={(valor as string | number | undefined) ?? ''}
      onChange={(e) => {
        const crudo = e.target.value;
        if (crudo === '') { alCambiar(null); return; }
        alCambiar(campo.type === 'number' ? Number(crudo) : crudo);
      }}
    />
  );
}

/** Tabla de filas repetibles: asistentes al zafarrancho, ítems de un pedido. */
function CampoTabla({
  campo, valor, deshabilitado, alCambiar,
}: {
  campo: Campo;
  valor: unknown;
  deshabilitado: boolean;
  alCambiar: (v: unknown) => void;
}) {
  const filas = (Array.isArray(valor) ? valor : []) as Array<Record<string, unknown>>;
  // La columna de firma del formulario de papel no se carga en pantalla: se firma
  // a mano sobre el impreso. Acá se omite para no pedir algo que nadie puede dar.
  const columnas = (campo.columns ?? []).filter((c) => !c.print_only);

  const cambiarCelda = (i: number, clave: string, v: unknown) => {
    const copia = filas.map((f) => ({ ...f }));
    while (copia.length <= i) copia.push({});
    copia[i] = { ...copia[i], [clave]: v };
    alCambiar(copia);
  };

  const agregarFila = () => alCambiar([...filas, {}]);
  const quitarFila = (i: number) => alCambiar(filas.filter((_, j) => j !== i));

  // Siempre una fila vacía a mano: tener que apretar "Agregar" para escribir el
  // primer asistente es una fricción que no aporta nada.
  const visibles = deshabilitado ? filas : (filas.length ? filas : [{}]);

  return (
    <>
      <div className="desborde">
        <table className="tabla-campo">
          <thead>
            <tr>
              <th className="num">#</th>
              {columnas.map((c) => <th key={c.key}>{c.label ?? c.key}</th>)}
              {!deshabilitado && <th aria-label="Quitar" />}
            </tr>
          </thead>
          <tbody>
            {visibles.map((fila, i) => (
              <tr key={i}>
                <td className="num">{i + 1}</td>
                {columnas.map((c) => (
                  <td key={c.key}>
                    <ControlSimple
                      campo={c}
                      valor={fila[c.key]}
                      deshabilitado={deshabilitado}
                      alCambiar={(v) => cambiarCelda(i, c.key, v)}
                    />
                  </td>
                ))}
                {!deshabilitado && (
                  <td>
                    <button
                      type="button"
                      className="chico peligro"
                      onClick={() => quitarFila(i)}
                      aria-label={`Quitar fila ${i + 1}`}
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!deshabilitado && (
        <button type="button" className="chico" onClick={agregarFila}>
          + Agregar fila
        </button>
      )}
    </>
  );
}

export default function FormularioDinamico({
  esquema, datos, deshabilitado = false, alCambiar,
}: Props) {
  const cambiar = useCallback(
    (clave: string, valor: unknown) => alCambiar(clave, valor),
    [alCambiar],
  );

  return (
    <div>
      {esquema.map((campo) => {
        if (campo.type === 'section') {
          return <h3 key={campo.key}>{campo.label ?? campo.key}</h3>;
        }
        if (!visible(campo, datos)) return null;

        const id = `campo-${campo.key}`;
        const etiqueta = (
          <label htmlFor={id}>
            {campo.label ?? campo.key}
            {campo.required && <span className="req"> *</span>}
          </label>
        );

        // La firma digital no está habilitada por PNA: el bloque de firma existe
        // en el formulario, pero se firma sobre el papel impreso. Decirlo acá
        // evita que alguien busque el botón de firmar que no está.
        if (campo.type === 'signature_block') {
          return (
            <div className="campo" key={campo.key}>
              {etiqueta}
              <p className="ayuda">
                Se firma a mano sobre el formulario impreso. La firma digital todavía
                no está habilitada por PNA.
              </p>
            </div>
          );
        }

        if (campo.type === 'file') {
          return (
            <div className="campo" key={campo.key}>
              {etiqueta}
              <p className="ayuda">
                Los archivos se adjuntan más abajo, en “Formulario en papel firmado”.
              </p>
            </div>
          );
        }

        if (campo.type === 'checklist' || campo.type === 'multiselect') {
          const marcados = (Array.isArray(datos[campo.key]) ? datos[campo.key] : []) as string[];
          return (
            <div className="campo" key={campo.key}>
              {etiqueta}
              <div className="opciones">
                {(campo.options ?? []).map((o) => (
                  <label key={o}>
                    <input
                      type="checkbox"
                      disabled={deshabilitado}
                      checked={marcados.includes(o)}
                      onChange={(e) => cambiar(
                        campo.key,
                        e.target.checked
                          ? [...marcados, o]
                          : marcados.filter((x) => x !== o),
                      )}
                    />
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            </div>
          );
        }

        if (campo.type === 'table') {
          return (
            <div className="campo" key={campo.key}>
              {etiqueta}
              <CampoTabla
                campo={campo}
                valor={datos[campo.key]}
                deshabilitado={deshabilitado}
                alCambiar={(v) => cambiar(campo.key, v)}
              />
            </div>
          );
        }

        return (
          <div className="campo" key={campo.key}>
            {etiqueta}
            <ControlSimple
              id={id}
              campo={campo}
              valor={datos[campo.key]}
              deshabilitado={deshabilitado}
              alCambiar={(v) => cambiar(campo.key, v)}
            />
          </div>
        );
      })}
    </div>
  );
}
