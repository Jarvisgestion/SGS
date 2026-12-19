# Cómo la probás vos

Escrito para Javier, para probar la app de a bordo en una compu con Windows 11
sin saber programar. Lo técnico está en los documentos 06 y 07; esto es sólo la
secuencia de lo que hay que hacer.

## Lo primero: hoy no hay dirección web para abrir

La app está terminada y probada acá, pero **vive en el repositorio, no en
internet**. Para abrirla desde tu compu tiene que estar publicada en algún lado.
Yo no tengo acceso a ninguna cuenta tuya: ese paso lo tenés que apretar vos.

**Para probar sin pagar, es Render.** El repositorio ya trae todo preparado y el
paso a paso está en **`docs/09-despliegue-render.md`**. En resumen: entrar a
Render con la cuenta de GitHub, New → Blueprint, elegir el repositorio y la rama
`claude/model-testing-successful-z4a1u6`, poner una contraseña de prueba y
esperar. Render crea el servicio y la base de datos solo.

Si en algún momento volvés a Railway, está `docs/06-despliegue-railway.md`.

## Cómo sabés que desplegó bien

En el log del servicio, al arrancar, tiene que decir:

```
Interfaz: web/out (Next)
```

Si dice `app/public (prototipo)`, se desplegó la interfaz vieja: la rama quedó
mal elegida. Avisame y lo miramos.

## Y recién ahí, la prueba en la compu

Con la dirección en la mano, en la compu con Windows 11:

1. **Abrir Chrome** e ir a la dirección.

   En el plan gratuito de Render, si hace rato que nadie la usa, la primera
   carga tarda **cerca de un minuto**: la página queda girando y parece colgada.
   No está colgada. Pasa sólo la primera vez.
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
  a "Subido". Con Render gratis puede tardar un par de minutos: si el servidor
  estaba dormido, el primer intento lo despierta y el siguiente entra. No se
  pierde nada.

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
- **La fecha en que creaste la base de datos.** La base gratuita de Render vence
  a los 30 días y después Render la borra con todo adentro. Para probar está
  bien; sólo hay que saberlo.
- Si algo de los seis puntos falló, en cuál y qué decía la pantalla.
- Y una que quedó pendiente desde el principio: **¿el barco tiene escáner, o van
  a sacarle foto con el celular al formulario firmado?** Si es con el celular,
  falta resolver cómo pasa esa foto del celular a la compu, y eso cambia una
  parte de la app.
