# La app de a bordo — instalación y funcionamiento sin internet

Qué se instala en la compu de cada barco, cómo se instala, y qué pasa cuando no
hay señal. Está escrito para quien va a hacerlo en el barco, no para quien
programa.

## 1. Qué es

Es una **app web instalable**: se abre una vez desde Chrome, se aprieta
"Instalar", y queda el ícono en el escritorio igual que cualquier programa. Desde
ahí abre en su propia ventana, sin barra de direcciones, y **funciona sin
internet**.

No es un `.exe` que haya que bajar y actualizar barco por barco. Es la misma
aplicación que se ve desde tierra, pero guardada en la compu.

| | |
|---|---|
| **Dónde corre** | La compu fija del barco, Windows 11 |
| **Qué navegador necesita** | Chrome. Si en el barco no está, sirve igual Edge, que ya viene con Windows 11 |
| **Internet** | Hace falta **una sola vez**, para instalar e ingresar. Después no |
| **Dónde quedan los datos** | En el disco de esa compu, hasta que hay señal |
| **Impresora** | La que tenga el barco. Se imprime desde la app |

## 2. Instalación en el barco (una vez por compu)

1. Con internet, abrir **Chrome** e ir a la dirección de la plataforma.
2. Ingresar con el correo y la contraseña del capitán.
3. Esperar el cartel **"Descargando los formularios para poder usarlos sin
   internet"**. Son unos segundos. **Este paso es el importante:** acá la app se
   baja los formularios del manual y los guarda en la compu. Si se saltea, en el
   mar no va a haber formularios que cargar.
4. Instalar el ícono:
   - **En Chrome:** menú `⋮` (arriba a la derecha) → **Enviar, guardar y
     compartir** → **Instalar página como aplicación**. En algunas versiones
     aparece además un ícono de pantalla con una flecha ⊕ a la derecha de la
     barra de direcciones: es el mismo atajo.
   - **En Edge** (si en el barco no hay Chrome): menú `…` → **Aplicaciones** →
     **Instalar este sitio como una aplicación**.

   Queda el ícono en el escritorio.
5. Probar que quedó bien: cerrar todo, **desconectar el wifi**, y abrir el ícono.
   Tiene que abrir igual, con el cartel naranja *"Sin internet · se guarda en
   esta compu"*. Si abre, está listo.

El paso 5 no es opcional. Es la única forma de saber que la instalación quedó
bien antes de que el barco se vaya.

**Dos cosas hay que mirarlas con el ojo, una sola vez**, porque ningún test las
puede comprobar solo:

- Que en el paso 4 el navegador **ofrezca** "Instalar". Si la opción no aparece,
  no está instalando nada: falta HTTPS (ver punto 7) o la app no se cargó bien.
  No seguir: avisar.
- Que la ventana que abre el ícono **no tenga barra de direcciones**. Si la
  tiene, se abrió el sitio en una pestaña común, no la app instalada.

Las pruebas automáticas sí comprueban que la app cumple todos los requisitos para
que Chrome ofrezca instalarla, y que una vez instalada abre y funciona sin
internet.

## 3. Cómo se trabaja a bordo

```
   Se carga en la compu  →  Se imprime  →  Se firma a mano  →  Se escanea o
                                                               se saca foto
                                                                     ↓
   Tierra lo revisa  ←  Se sube solo  ←  Se adjunta al registro
        y aprueba        cuando hay
                            señal
```

El orden importa y es el que se acordó: **la firma digital no está habilitada por
PNA**, así que lo que vale ante una inspección es el papel firmado a mano. Los
datos cargados en la app sirven para operar, controlar vencimientos y reportar,
pero no acreditan solos.

Por eso el sistema **no deja aprobar un zafarrancho sin el escaneo del formulario
firmado adjunto**. Tierra lo puede observar para pedirlo, pero no aprobarlo.

### Mientras se carga

- **Se guarda en cada tecla.** No hay botón de guardar. Si se corta la luz
  mientras se escribe el séptimo asistente, al volver están los seis primeros y
  el séptimo a medias.
- **No importa si hay señal o no.** La pantalla funciona igual.
- **"Enviar a tierra" no manda nada por internet.** Marca el registro como
  terminado y lo deja en la cola. Se sube cuando haya señal: esta tarde o en
  tres días.

### Qué dice la barra de arriba

| Cartel | Qué significa | Qué hacer |
|---|---|---|
| `En línea` | Hay señal, todo al día | Nada |
| `Sin internet · se guarda en esta compu` | Lo normal en el mar | Nada. Seguir trabajando |
| `N pendientes de subir` | Terminados, esperando señal | Nada. Suben solos |
| `Subiendo…` | Está subiendo ahora | Nada |
| `N en conflicto` | Dos personas tocaron el mismo registro | Avisar a tierra. Ver punto 5 |
| `Reingresar para subir` | Pasaron más de 12 horas desde el último ingreso | Cuando haya señal, volver a entrar |

Un detalle pensado para la marea: **el vencimiento de la sesión no cierra la
app**. Pasadas las doce horas se sigue cargando normalmente; lo único que queda
bloqueado es subir, y eso recién importa cuando vuelve la señal, que es
justamente cuando se puede reingresar.

## 4. Si el barco está semanas sin señal

No pasa nada. Todo queda en la compu y se sube cuando llega a puerto o toma
señal. Lo único que conviene saber:

- **No borrar los datos del navegador** de esa compu mientras haya registros
  pendientes. Es el único lugar donde están.
- **No desinstalar la app** con registros pendientes por la misma razón.
- Si hay que reinstalar Windows en esa compu, primero conseguir señal y subir
  todo.

## 5. Si dos personas cargan lo mismo

Puede pasar que dos compus, o la misma compu en dos momentos sin señal, editen el
mismo registro. Cuando suben, el sistema **no pisa una versión con la otra**:

- Se queda con la que ya estaba en el servidor.
- **Guarda la otra entera**, con qué compu la mandó y cuándo.
- Marca el registro como `En conflicto` en el barco, y lo lista en tierra.

La pantalla para que tierra elija cuál vale **todavía no está construida**: está
el dato guardado y la lista (`GET /api/reports/conflicts`), no la pantalla. El
orden fue deliberado — una pantalla se agrega cuando se quiera, pero los datos
que no se guardaron no vuelven.

## 6. Qué pasa cuando se actualiza la app

Cuando se publica una versión nueva, la compu del barco la toma sola la próxima
vez que tenga señal y se reinicie la app. No hay que ir barco por barco.

## 7. Para quien la pone en marcha

```bash
# Base de datos
export DATABASE_URL="postgres://dueño@host/sgs"
db/scripts/migrate.sh
psql "$DATABASE_URL" -f db/seed/03_pesantar.sql      # catálogo de Pesantar
db/scripts/create-app-role.sh

# Front (deja web/out, que el Express sirve como archivos)
cd web && npm install && npm run build

# API + front, un solo proceso
cd ../app && npm install && npm run build
DATABASE_URL="postgres://sgs_web@host/sgs" SESSION_SECRET=... npm start
```

Al arrancar, el servidor dice qué interfaz está sirviendo:

```
SGS escuchando en http://localhost:3000
Interfaz: web/out (Next)
```

Si dice `app/public (prototipo)` es que falta correr el build de `web/`.

**La app tiene que servirse por HTTPS** (o `localhost`). Sin eso el navegador no
instala el ícono ni guarda la app para usarla sin internet: es una exigencia del
navegador, no de este sistema. En Railway ya viene por HTTPS.

### Pruebas

```bash
# Todas toman DEMO_PASSWORD: cada despliegue elige la suya. Sin la variable,
# usan demo1234, que es la de desarrollo.
cd app && BASE_URL=http://localhost:3000 npm run smoke      # 67 sobre la API

# Adjuntos sin disco persistente (el modo de los planes gratuitos). Hay que
# levantar el servidor con ATTACHMENTS_STORAGE=base y un ATTACHMENTS_DIR que no
# exista: si algo todavía tocara el disco, falla acá y no en producción.
cd app && BASE_URL=http://localhost:3000 npm run adjuntos-sin-disco   # 7
# reiniciar el servidor acá (ver más abajo por qué)
cd web && BASE_URL=http://localhost:3000 node scripts/ui-check.mjs       # 50 con navegador real
cd web && BASE_URL=http://localhost:3000 node scripts/app-instalada.mjs  # 13 como app instalada
```

Dos cosas que hacen tropezar al correrlas seguidas, y no son fallas:

- `smoke` termina probando el bloqueo por intentos fallidos, y deja la IP
  bloqueada diez minutos. El contador vive en memoria: **reiniciar el servidor
  entre una suite y la otra** lo limpia.
- `db/scripts/test.sh` **recrea el esquema**. Después de correrlo hay que volver
  a asignar las contraseñas de demo (`node dist/scripts/seed-credenciales.js`
  con la credencial del dueño), o todo lo demás falla con "Credenciales
  incorrectas".

`ui-check` abre un navegador de verdad, carga un zafarrancho, **corta la
conexión**, reabre la app, comprueba que lo tipeado sigue ahí, adjunta el
formulario firmado sin señal, la envía, **devuelve la conexión** y verifica que
subió entera al servidor. También revisa, uno por uno, todos los requisitos que
Chrome exige para ofrecer "Instalar" — incluso que cada ícono declarado exista y
mida de verdad lo que dice — porque Chrome, si falta alguno, no avisa cuál:
simplemente no ofrece instalar.

`app-instalada` es la que más se parece a lo que va a pasar en el barco: usa un
perfil guardado en disco como el de la compu real, ingresa con internet,
**cierra el navegador entero**, lo reabre sin internet y comprueba que la app
abre igual, que no pide ingresar de nuevo, que el zafarrancho a medio cargar
sigue ahí con todo lo tipeado, que lo que se escriba sin señal se guarda, y que
la vista de impresión abre y se vuelve sin dejar a nadie en una pantalla en
blanco.

Las dos necesitan Playwright instalado.

### Probar la imagen entera, como la va a correr el proveedor

Las cuatro suites corren igual contra el contenedor, que es la prueba que más
se parece al despliegue de verdad: construye la imagen con el `Dockerfile`,
arranca contra una base **vacía** y deja que el arranque aplique las
migraciones, cree el rol acotado y cargue la semilla, igual que en el primer
despliegue.

```bash
docker build -t sgs .
createdb sgs_prueba    # vacía a propósito
docker run -d --name sgs --network host \
  -e DATABASE_URL="postgres://dueño:clave@127.0.0.1:5432/sgs_prueba" \
  -e APP_DB_USER=sgs_web -e APP_DB_PASSWORD=otra-clave \
  -e SESSION_SECRET=una-cadena-larga-y-aleatoria \
  -e ATTACHMENTS_STORAGE=base -e PILOT_PROCEDURES=PE-01,P02 \
  -e DEMO_PASSWORD=loquesea -e PORT=10000 sgs
docker logs sgs        # tiene que decir "Interfaz: web/out (Next)"
```

Y después las suites con `BASE_URL=http://localhost:10000`. Acordarse de
reiniciar el contenedor entre `smoke` y las demás: `smoke` termina probando el
bloqueo por intentos fallidos y deja la IP bloqueada diez minutos.

## 8. Dónde se guardan los escaneos

El escaneo del formulario firmado puede guardarse de dos maneras, según
`ATTACHMENTS_STORAGE`:

| Valor | Dónde va el archivo | Cuándo se usa |
|---|---|---|
| `disco` (por omisión) | En el sistema de archivos, bajo `ATTACHMENTS_DIR` | Cuando hay un disco persistente montado |
| `base` | Dentro de la base, en `attachments.content` | Cuando no lo hay |

El segundo modo no es una preferencia: los planes gratuitos de los proveedores
administrados no dan disco persistente, y borran el sistema de archivos del
servicio en cada reinicio, redespliegue y siesta por falta de uso. En Render,
eso es cada 15 minutos sin tráfico. Con el archivo en disco, el escaneo
desaparecería en minutos y `v_record_backing` seguiría diciendo `con_respaldo`:
un registro aprobable sin evidencia, que es justamente lo que el esquema está
hecho para impedir.

En los dos modos se guarda el `storage_key` y el SHA-256, así que se puede mudar
de un almacén al otro sin reescribir las filas.

## 9. Lo que todavía no está

Para que no se confunda lo construido con lo decidido:

- **La pantalla de tierra** para resolver conflictos (punto 5). El dato se guarda;
  falta la pantalla.
- **La bandeja de revisión en el nuevo front.** Tierra revisa y aprueba por la
  interfaz anterior o por la API. La app de a bordo es la que se rehízo.
- **El resto del manual.** Solo está el zafarrancho, que es lo acordado para la
  primera versión. Agregar otro registro es cargarlo en el catálogo, no programar.
- **El MGS definitivo de Pesantar.** El formulario cargado es el que la empresa
  supone que va a quedar; por eso el manual figura como `borrador` en el catálogo.
