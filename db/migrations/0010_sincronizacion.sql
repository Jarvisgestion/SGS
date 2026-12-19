-- 0010_sincronizacion.sql
--
-- Lo que hace falta para que el buque pueda trabajar sin internet y subir después
-- sin perder nada.
--
-- Sin esto, el modo sin conexión destruye datos de dos maneras distintas:
--
--   1. El buque guarda un registro, la subida sale pero la respuesta se pierde
--      (que es lo normal con señal mala). El dispositivo reintenta, y el segundo
--      intento choca contra el índice único de client_uuid: el capitán ve un
--      error sobre un registro que en realidad sí se guardó. La idempotencia se
--      resuelve en la API (ON CONFLICT), pero necesita que esta migración deje el
--      índice en condiciones de ser usado como destino del ON CONFLICT.
--
--   2. Dos personas editan el mismo registro en dos momentos sin señal. Al
--      sincronizar, el último que sube pisa al primero y el trabajo del primero
--      desaparece sin que nadie se entere. Eso es lo que esta migración impide.
--
-- La decisión de producto es que no se pierde ninguna de las dos versiones y la
-- resolución la hace tierra. Esta migración implementa la mitad que no se puede
-- postergar — detectar el choque y guardar la versión perdedora — y deja la
-- pantalla de resolución para después. El orden importa: una pantalla se puede
-- agregar cuando se quiera, pero los datos que no se guardaron no vuelven.

-- ---------------------------------------------------------------------------
-- revision: el contador que permite detectar una edición sobre una base vieja
-- ---------------------------------------------------------------------------
ALTER TABLE record_instances
  ADD COLUMN revision integer NOT NULL DEFAULT 1;

COMMENT ON COLUMN record_instances.revision IS
  'Se incrementa en cada cambio de contenido. El dispositivo manda la revisión '
  'sobre la que editó; si no coincide con la actual, la edición llegó tarde y se '
  'guarda como conflicto en vez de pisar lo que ya estaba.';

-- Sube sola en cada UPDATE que toque el contenido. Que lo haga la base y no la
-- aplicación es deliberado: cualquier camino que modifique el registro —la API,
-- un arreglo a mano por psql, una migración futura— queda contado igual.
CREATE OR REPLACE FUNCTION sgs_record_instance_bump_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.data        IS DISTINCT FROM OLD.data
     OR NEW.marea       IS DISTINCT FROM OLD.marea
     OR NEW.singladura  IS DISTINCT FROM OLD.singladura
     OR NEW.occurred_at IS DISTINCT FROM OLD.occurred_at
     OR NEW.status      IS DISTINCT FROM OLD.status THEN
    NEW.revision := OLD.revision + 1;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER record_instances_bump_revision
  BEFORE UPDATE ON record_instances
  FOR EACH ROW EXECUTE FUNCTION sgs_record_instance_bump_revision();

-- ---------------------------------------------------------------------------
-- record_instance_conflicts: la versión que llegó tarde, guardada entera
-- ---------------------------------------------------------------------------
CREATE TABLE record_instance_conflicts (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id           uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  record_instance_id   uuid NOT NULL REFERENCES record_instances(id) ON DELETE CASCADE,

  -- La revisión sobre la que el dispositivo creía estar editando, y la que había
  -- de verdad en el servidor cuando llegó. La distancia entre las dos dice
  -- cuántos cambios se perdió el que subió tarde.
  base_revision        integer NOT NULL,
  server_revision      integer NOT NULL,

  -- El contenido completo que mandó el dispositivo, sin recortar: es la versión
  -- que tierra puede llegar a elegir.
  data                 jsonb NOT NULL,
  marea                text,
  singladura           text,
  occurred_at          timestamptz,

  submitted_by         uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  device_label         text,          -- de qué compu vino, para que tierra sepa a quién preguntar
  detected_at          timestamptz NOT NULL DEFAULT now(),

  -- 'pendiente' hasta que tierra decida. Cuando haya pantalla de resolución,
  -- pasa a 'descartado' (gana el servidor) o 'aplicado' (gana esta versión).
  resolution           text NOT NULL DEFAULT 'pendiente'
                         CHECK (resolution IN ('pendiente','descartado','aplicado')),
  resolved_by          uuid REFERENCES users(id) ON DELETE RESTRICT,
  resolved_at          timestamptz,
  resolution_comment   text
);

CREATE INDEX record_instance_conflicts_pendientes_idx
  ON record_instance_conflicts (company_id, detected_at DESC)
  WHERE resolution = 'pendiente';

CREATE INDEX record_instance_conflicts_instance_idx
  ON record_instance_conflicts (record_instance_id);

COMMENT ON TABLE record_instance_conflicts IS
  'Ediciones que llegaron sobre una revisión vieja. No se pierden: quedan acá '
  'enteras hasta que tierra decida cuál vale.';

ALTER TABLE record_instance_conflicts ENABLE ROW LEVEL SECURITY;
CREATE POLICY record_instance_conflicts_tenant_isolation ON record_instance_conflicts
  USING (sgs_rls_visible(company_id)) WITH CHECK (sgs_rls_visible(company_id));

GRANT SELECT, INSERT, UPDATE ON record_instance_conflicts TO sgs_app;

-- Un conflicto ya resuelto no se vuelve a tocar, y uno guardado no se borra: es
-- la prueba de que el trabajo de alguien no se tiró.
CREATE OR REPLACE FUNCTION sgs_conflict_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.resolution <> 'pendiente' THEN
    RAISE EXCEPTION 'el conflicto % ya fue resuelto como %', OLD.id, OLD.resolution
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.data IS DISTINCT FROM OLD.data THEN
    RAISE EXCEPTION 'el contenido de un conflicto no se modifica'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.resolution <> 'pendiente' THEN
    NEW.resolved_at := coalesce(NEW.resolved_at, now());
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER record_instance_conflicts_guard
  BEFORE UPDATE ON record_instance_conflicts
  FOR EACH ROW EXECUTE FUNCTION sgs_conflict_guard();
