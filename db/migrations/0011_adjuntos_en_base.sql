-- 0011_adjuntos_en_base.sql
--
-- Permite guardar el contenido del adjunto dentro de la base, no sólo en disco.
--
-- Por qué hace falta: los planes gratuitos de los proveedores administrados
-- (Render, entre otros) no ofrecen disco persistente. El sistema de archivos del
-- servicio se borra cada vez que el servicio se reinicia, se redespliega o se
-- duerme por falta de uso —en Render, a los 15 minutos sin tráfico—. Con el
-- almacén en disco, el formulario firmado desaparecería en minutos mientras la
-- fila de attachments seguiría ahí: la vista v_record_backing diría
-- "con_respaldo" y el archivo no existiría. Un registro aprobado sin evidencia
-- es exactamente lo que el esquema quiere impedir, así que la opción de disco
-- no sirve en esos planes y el contenido tiene que ir donde van los datos.
--
-- No cambia el modo por omisión: sin ATTACHMENTS_STORAGE=base, la aplicación
-- sigue escribiendo en disco y esta columna queda nula.

ALTER TABLE attachments ADD COLUMN content bytea;

COMMENT ON COLUMN attachments.content IS
  'Contenido del archivo cuando no hay disco persistente (ATTACHMENTS_STORAGE=base). '
  'Nulo cuando el archivo vive en disco bajo storage_key.';

-- storage_key se sigue completando en los dos modos: es la identidad lógica del
-- archivo, y permite mudar de un almacén al otro sin reescribir las filas. Por
-- eso attachments_ubicacion_chk no cambia.
