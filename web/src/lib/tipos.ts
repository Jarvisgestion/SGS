/**
 * Las formas que viajan entre la API y la pantalla.
 *
 * Nada de esto nombra un registro concreto. "P02-21" o "RE-01A" son datos que
 * llegan del catálogo de cada empresa; si aparecieran acá, agregar una empresa
 * nueva pasaría a ser un cambio de programa.
 */

export type TipoCampo =
  | 'section' | 'text' | 'textarea' | 'number' | 'date' | 'time' | 'datetime'
  | 'select' | 'boolean' | 'checklist' | 'multiselect' | 'table'
  | 'signature_block' | 'file' | 'user_reference' | 'risk_reference';

export interface Columna {
  key: string;
  type: TipoCampo;
  label?: string;
  options?: string[];
  /** La columna existe solo en el impreso, para firmar a mano. No se carga. */
  print_only?: boolean;
}

export interface Campo {
  key: string;
  type: TipoCampo;
  label?: string;
  required?: boolean;
  options?: string[];
  columns?: Columna[];
  signer_role?: string;
  triggers_record_type?: string;
  /** La tabla se imprime con al menos esta cantidad de renglones. */
  min_print_rows?: number;
  /** El campo solo se muestra si otro campo tiene cierto valor. */
  visible_si?: { campo: string; igual_a: string };
}

export type Esquema = Campo[];

/** Lo que carga el usuario, con las claves del esquema. */
export type Datos = Record<string, unknown>;

export interface Usuario {
  id: string;
  fullName: string;
  email: string | null;
  roles: string[];
  companyId: string | null;
  defaultVesselId: string | null;
}

export interface Buque {
  id: string;
  name: string;
  matricula: string | null;
}

export interface TipoRegistro {
  id: string;
  code: string;
  name: string;
  scope: string;
  canCreate: boolean;
  canReview: boolean;
  requiresSignedAttachment: boolean;
  recurrenceType: string;
  recurrenceDays: number | null;
}

export interface Procedimiento {
  code: string;
  name: string;
  recordTypes: TipoRegistro[];
}

/** Definición completa de un formulario, la que se guarda para usar sin señal. */
export interface DefinicionFormulario {
  id: string;
  code: string;
  name: string;
  procedureCode: string;
  procedureName: string | null;
  version: number;
  requiresSignedAttachment: boolean;
  fieldSchema: Esquema;
  /** Encabezado del MGS, para poder imprimir el formulario completo sin señal. */
  companyName: string;
  manualRevision: string | null;
  regulationReference: string | null;
  manualEffectiveDate: string | null;
}

export type EstadoRegistro =
  | 'borrador' | 'pendiente_revision' | 'aprobado' | 'observado';

/** Lo que el servidor devuelve de un registro ya subido. */
export interface RegistroServidor {
  id: string;
  code: string;
  name: string;
  procedureCode: string;
  procedureName: string | null;
  formVersion: number;
  companyName: string;
  manualRevision: string | null;
  regulationReference: string | null;
  manualEffectiveDate: string | null;
  vesselId: string | null;
  vesselName: string | null;
  matricula: string | null;
  marea: string | null;
  singladura: string | null;
  occurredAt: string;
  data: Datos;
  status: EstadoRegistro;
  revision: number;
  clientUuid: string | null;
  fieldSchema: Esquema;
  createdByName: string;
  createdAt: string;
  submittedAt: string | null;
  canReview: boolean;
  requiresSignedAttachment: boolean;
  backingStatus: 'con_respaldo' | 'falta_respaldo' | 'no_requiere';
  signatures: Firma[];
  reviews: Revision[];
  attachments: Adjunto[];
}

export interface Firma {
  signer_role: string;
  field_key: string | null;
  method: string;
  signed_at: string;
  signer_name: string;
}

export interface Revision {
  decision: 'aprobado' | 'observado';
  comment: string | null;
  reviewed_at: string;
  reviewer_name: string;
}

export interface Adjunto {
  id: string;
  kind: string;
  file_name: string | null;
  mime_type: string | null;
  byte_size: number | null;
  uploaded_at: string;
  checksum_sha256: string | null;
  uploaded_by_name: string | null;
  descargable: boolean;
}
