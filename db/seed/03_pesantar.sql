-- 03_pesantar.sql
--
-- Catálogo de Pesantar, la empresa con la que arranca el piloto.
--
-- A diferencia de 01_catalogo_referencia.sql, que es el relevamiento estructural
-- hecho sobre el manual de Chiarmar, este seed carga UN formulario real de UNA
-- empresa real: el registro de zafarrancho que Pesantar entregó.
--
-- Pesantar todavía no tiene su MGS nuevo. Lo que hay es este formulario, que la
-- empresa supone que va a ser el registro de zafarrancho del manual en revisión.
-- Por eso el manual se carga como 'borrador' y no como 'vigente': el catálogo
-- refleja que esto está sujeto a confirmación. Cuando llegue el MGS definitivo se
-- crea la revisión siguiente, no se edita esta.
--
-- Es, además, la prueba de que el modelo dinámico sirve: el formulario de
-- Pesantar NO coincide con el de Chiarmar (tiene foja del libro de navegación,
-- nueve tipos de zafarrancho en vez de ocho, una opción "Otro" con texto libre y
-- una tabla de catorce asistentes con columna de firma). Entra entero en
-- field_schema, sin una sola migración.

BEGIN;

DO $seed$
DECLARE
  v_company uuid;
  v_manual  uuid;
  v_proc    uuid;
  v_vessel  uuid;
  v_rt      uuid;
  v_ver     uuid;
  u_pd      uuid;
  u_capitan uuid;
BEGIN

-- ---------------------------------------------------------------------------
-- Empresa, manual y procedimiento
-- ---------------------------------------------------------------------------
INSERT INTO companies (name, legal_name, status, contact_emails)
VALUES ('Pesantar', 'Pesquera Santa Elena S.A.', 'activo', ARRAY['sgs@pesantar.local'])
RETURNING id INTO v_company;

-- 'borrador': el MGS está en revisión y este formulario es el que la empresa
-- supone que va a quedar. Es información del catálogo, no una nota al margen.
INSERT INTO manual_versions (company_id, revision_number, regulation_reference,
                             effective_date, status, notes)
VALUES (v_company, 'Rev. 5', 'Ord. PNA 05/18', current_date, 'borrador',
        'MGS en revisión. El registro de zafarrancho P02-21 se cargó a partir del '
        'formulario que entregó la empresa, pendiente de confirmar contra el '
        'manual definitivo.')
RETURNING id INTO v_manual;

-- El formulario trae "Código/procedimiento P02-21": P02 es el procedimiento y 21
-- el registro dentro de él. Pesantar numera distinto que Chiarmar (PE-01/RE-01A),
-- que es exactamente el motivo por el que los códigos son datos y no constantes
-- del programa.
INSERT INTO procedures (manual_version_id, company_id, code, name, sort_order, purpose)
VALUES (v_manual, v_company, 'P02', 'Preparación para Emergencias a Bordo', 20,
        'Numeración propia de Pesantar. Equivale a PE-01 en el manual de referencia.')
RETURNING id INTO v_proc;

-- ---------------------------------------------------------------------------
-- P02-21 — Registro de Zafarrancho
-- ---------------------------------------------------------------------------
INSERT INTO record_types (procedure_id, company_id, code, name, category, scope, sort_order)
VALUES (v_proc, v_company, 'P02-21', 'Registro de Zafarrancho',
        'scheduled_checklist', 'vessel', 10)
RETURNING id INTO v_rt;

-- BUQUE, MATRÍCULA, FECHA y HORA no están en el field_schema: son metadatos de la
-- instancia (vessel_id, occurred_at) y los pone el encabezado, igual que en el
-- formulario de papel. Repetirlos como campos sería cargarlos dos veces.
--
-- Dos claves de impresión que el formulario de papel exige y la pantalla no:
--   min_print_rows  la tabla sale con 14 renglones aunque haya menos asistentes
--   print_only      la columna "Firma" existe solo en el impreso; se firma a mano
INSERT INTO record_type_versions (
  record_type_id, company_id, version, recurrence_type, recurrence_days,
  allowed_creator_roles, allowed_reviewer_roles, signature_requirement,
  field_schema, requires_signed_attachment, change_description, effective_from, status)
VALUES (
  v_rt, v_company, 1, 'fixed_interval_days', 30,
  ARRAY['capitan'], ARRAY['persona_designada'], 'configurable_por_firmante',
  $j$[
    {"key":"libro_foja","type":"text","label":"Libro de Navegación Foja N°"},
    {"key":"tipo_zafarrancho","type":"select","label":"Zafarrancho de","required":true,
     "options":["Incendio","Abandono","Colisión","Hombre al agua","Sin Gobierno",
                "Varadura","Derrame de hidrocarburos","Buque – Tierra",
                "Entrada y salvamento en espacios confinados","Otro"]},
    {"key":"tipo_otro","type":"text","label":"Otro (especificar cuál)",
     "visible_si":{"campo":"tipo_zafarrancho","igual_a":"Otro"}},
    {"key":"temas_desarrollados","type":"textarea","label":"Temas desarrollados","required":true},
    {"key":"asistentes","type":"table","label":"Asistentes","required":true,
     "min_print_rows":14,
     "columns":[
       {"key":"apellido_nombre","type":"text","label":"Apellido y Nombre"},
       {"key":"dni","type":"text","label":"DNI"},
       {"key":"puesto","type":"text","label":"Puesto"},
       {"key":"firma","type":"text","label":"Firma","print_only":true}]},
    {"key":"observaciones","type":"textarea","label":"Observaciones"},
    {"key":"firma_capitan","type":"signature_block","label":"Firma Capitán o Responsable",
     "signer_role":"capitan"}
  ]$j$::jsonb,
  -- La firma digital no está habilitada por PNA: sin el papel firmado adjunto,
  -- este registro no se puede aprobar.
  true,
  'Versión inicial, cargada del formulario que entregó Pesantar (Revisión N° 5).',
  current_date, 'vigente')
RETURNING id INTO v_ver;

UPDATE record_types SET current_version_id = v_ver WHERE id = v_rt;

-- ---------------------------------------------------------------------------
-- Buque y dotación mínima para poder cargar
-- ---------------------------------------------------------------------------
INSERT INTO vessels (company_id, name, matricula, vessel_type, service, status)
VALUES (v_company, 'Pesantar I', 'PES-0001', 'buque motor', 'pesquero', 'activo')
RETURNING id INTO v_vessel;

INSERT INTO users (company_id, full_name, dni, email, status, default_vessel_id) VALUES
  (v_company, 'Capitán Pesantar I', '30111222', 'capitan@pesantar.local', 'activo', v_vessel),
  (v_company, 'Persona Designada',  '30333444', 'pd@pesantar.local',      'activo', NULL);

SELECT id INTO u_capitan FROM users WHERE email = 'capitan@pesantar.local';
SELECT id INTO u_pd      FROM users WHERE email = 'pd@pesantar.local';

INSERT INTO user_roles (user_id, role_id, company_id, vessel_id, valid_from)
SELECT u_capitan, id, v_company, v_vessel, current_date - 30 FROM roles WHERE code = 'capitan';
INSERT INTO user_roles (user_id, role_id, company_id, vessel_id, valid_from)
SELECT u_pd, id, v_company, NULL, current_date - 30 FROM roles WHERE code = 'persona_designada';

RAISE NOTICE 'Pesantar cargada: empresa %, buque %, registro P02-21 %', v_company, v_vessel, v_rt;

END $seed$;

COMMIT;
