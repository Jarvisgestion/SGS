# Cómo la probás vos

Escrito para Javier, para probar la app de a bordo en una compu con Windows 11
sin saber programar. Lo técnico está en los documentos 06 y 07; esto es sólo la
secuencia de lo que hay que hacer.

## Lo primero: hoy no hay dirección web para abrir

La app está terminada y probada acá, pero **vive en el repositorio, no en
internet**. Para abrirla desde tu compu tiene que estar publicada en algún lado,
y eso es Railway (o cualquier servidor equivalente). Yo no tengo acceso a tu
cuenta de Railway: eso lo tenés que apretar vos, o decirme que te arme las
instrucciones más masticadas todavía.

Hay dos situaciones:

- **Si ya tenés un proyecto de SGS en Railway**: hay que apuntarlo a la rama
  nueva y redesplegar. Son dos campos.
- **Si no lo tenés**: hay que crearlo una vez. Es un rato, pero después no se
  toca más.

## Si el proyecto ya existe

1. Entrar a Railway → el proyecto de SGS → el servicio de la aplicación.
2. En **Settings → Source**, poner la rama
   `claude/model-testing-successful-z4a1u6`.
   Esto es lo importante: las ramas anteriores sirven el cliente viejo, que **no
   se instala ni funciona sin internet**. Es la diferencia entre probar lo nuevo
   y probar lo de antes sin darte cuenta.
3. En **Variables**, revisar que estén estas dos, y agregarlas si no están:
   - `PILOT_PROCEDURES` = `PE-01,P02` — sin esto no aparece el zafarrancho de
     Pesantar.
   - `DEMO_PASSWORD` = la contraseña que quieras usar para entrar.
4. **Redeploy**.

## Si hay que crearlo de cero

Está todo en `docs/06-despliegue-railway.md`, paso por paso y con la tabla de
variables. Resumido: un proyecto con dos servicios (PostgreSQL y la aplicación
desde GitHub), rama `claude/model-testing-successful-z4a1u6`, y las variables de
esa tabla. El `Dockerfile` hace el resto solo.

## Cómo sabés que desplegó bien

En el log de Railway, al arrancar, tiene que decir:

```
Interfaz: web/out (Next)
```

Si dice `app/public (prototipo)`, se desplegó la interfaz vieja: la rama quedó
mal apuntada. Avisame y lo miramos.

## Y recién ahí, la prueba en la compu

Con la dirección en la mano, en la compu con Windows 11:

1. **Abrir Chrome** e ir a la dirección.
2. Entrar con `capitan@pesantar.local` y la contraseña (`DEMO_PASSWORD`).
3. Tiene que aparecer **"Registro de Zafarrancho"**. Si no aparece, falta
   `PILOT_PROCEDURES`.
4. Esperar el cartel **"Descargando los formularios para poder usarlos sin
   internet"**. Son unos segundos y es el paso que hace que después funcione en
   el mar.
5. Instalar el ícono: menú `⋮` → **Enviar, guardar y compartir** → **Instalar
   página como aplicación**.
6. **Cerrar todo. Desconectar el wifi.** Abrir el ícono del escritorio.

El punto 6 es la prueba de verdad. Tiene que abrir igual, con el cartel naranja
*"Sin internet · se guarda en esta compu"*.

### Qué conviene probar sin señal, para que no quede la duda

- Cargar un zafarrancho entero: tipo, temas, la planilla de asistentes.
- **Cerrar la app a mitad de carga y volver a abrirla.** Tiene que estar todo lo
  tipeado, incluso lo último. No hay botón de guardar: guarda en cada tecla.
- Imprimirlo (o ver la vista de impresión). Tiene que salir con el encabezado de
  Pesantar, el tipo marcado con casillero, los 14 renglones de asistentes y la
  columna "Firma" en blanco para firmar a mano.
- Marcarlo como terminado. Va a quedar como **"pendiente de subir"**.
- **Volver a conectar el wifi** y esperar. Solo, sin tocar nada, tiene que pasar
  a "Subido".

Si los seis puntos andan, la app sirve a bordo.

## Dos cosas que ninguna prueba automática puede comprobar

Las corrí todas acá (50 comprobaciones con un navegador de verdad, 13 más con la
app instalada y el navegador cerrándose en el medio), pero estas dos las tenés
que ver vos:

1. Que Chrome **ofrezca** "Instalar página como aplicación". Si esa opción no
   está, no está instalando nada. Casi siempre es que la dirección no quedó por
   HTTPS.
2. Que la ventana que abre el ícono **no tenga barra de direcciones**. Si la
   tiene, se abrió el sitio en una pestaña común, no la app instalada.

## Qué me contás después

- La dirección que quedó publicada, para que yo pueda verificar desde acá.
- Si algo de los seis puntos falló, en cuál y qué decía la pantalla.
- Y una que quedó pendiente desde el principio: **¿el barco tiene escáner, o van
  a sacarle foto con el celular al formulario firmado?** Si es con el celular,
  falta resolver cómo pasa esa foto del celular a la compu, y eso cambia una
  parte de la app.
