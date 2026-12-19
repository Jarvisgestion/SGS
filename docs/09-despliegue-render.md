# Publicar la plataforma en Render, gratis

Para probar sin pagar nada. Escrito para quien no programa: es lo que hay que
apretar, en orden, y qué esperar que pase.

Render es un servicio que toma el código del repositorio, lo arma y lo deja
publicado en una dirección de internet. El plan gratuito alcanza de sobra para
probar; tiene tres límites que importan y están explicados al final, sin vueltas.

## Antes de empezar

Hace falta una cuenta de Render (gratis, se crea con la cuenta de GitHub) y que
Render pueda ver el repositorio `Jarvisgestion/SGS`.

No hay que configurar nada a mano: el repositorio ya trae un archivo
`render.yaml` que le dice a Render qué crear. Render lo llama **Blueprint**.

## Los pasos

1. Entrar a **dashboard.render.com** e iniciar sesión con GitHub.

2. Arriba a la derecha, **New** → **Blueprint**.

3. Elegir el repositorio **SGS**. Si no aparece en la lista, hay un enlace para
   darle permiso a Render sobre el repositorio; después vuelve a esta pantalla.

4. En **Branch**, elegir `claude/model-testing-successful-z4a1u6`.

   Esto es lo más importante de toda la página. La rama por omisión del
   repositorio sólo tiene los documentos, sin código.

5. Render lee el archivo y muestra lo que va a crear: un servicio web llamado
   `sgs` y una base de datos llamada `sgs-db`, las dos en plan **Free**.

6. Va a pedir **un solo dato**: `DEMO_PASSWORD`. Es la contraseña con la que se
   va a entrar a probar. Poner una que te acuerdes; no es la contraseña
   definitiva de nadie, son las cuentas de prueba.

7. **Apply** / **Create**. Y esperar.

El primer armado tarda varios minutos: Render tiene que bajar todo, construir la
aplicación y la interfaz, crear la base y cargarla. Es la única vez que tarda
tanto.

## Cómo saber que salió bien

Cuando termine, entrar al servicio `sgs` y mirar la pestaña **Logs**. Tiene que
aparecer, al final:

```
SGS escuchando en http://localhost:10000
Interfaz: web/out (Next)
```

Dos cosas a mirar:

- Si dice **`Interfaz: app/public (prototipo)`**, se publicó la interfaz vieja.
  Casi siempre es que quedó elegida la rama equivocada en el paso 4.
- Si el armado **falló**, el log dice en qué paso. El armado está hecho para
  fallar a propósito si la interfaz de a bordo no se construyó entera, en vez de
  publicar algo a medias que nadie note hasta abrirlo desde un barco.

Arriba del todo, en la página del servicio, está la dirección: algo como
`https://sgs.onrender.com`. Esa es la que va al barco. Viene por HTTPS sola, que
es lo que Chrome exige para dejar instalar la app.

A partir de acá, seguir con **`docs/08-como-la-pruebo.md`**, desde el punto "Y
recién ahí, la prueba en la compu".

## Los tres límites del plan gratuito, y a qué afectan

Son de Render, no del sistema. Conviene conocerlos antes de que aparezcan.

### 1. El servicio se duerme a los 15 minutos sin uso

Si nadie lo usa durante 15 minutos, Render lo apaga. La siguiente vez que alguien
entra, tarda **alrededor de un minuto** en despertar: la página queda cargando y
parece colgada. No está colgada.

| A qué afecta | Cómo |
|---|---|
| Instalar la app desde Chrome | Sólo a la primera vez: hay que tener paciencia ese minuto |
| Trabajar sin internet a bordo | **En nada.** Una vez instalada, la app no depende del servidor |
| Subir lo cargado cuando vuelve la señal | La app reintenta sola. Puede que el primer intento tarde el minuto, o que falle y el siguiente (un minuto después) funcione. **No se pierde nada**: el registro queda "pendiente de subir" hasta que entra |

Esto es, justamente, para lo que se diseñó la sincronización del barco. Un
servidor lento o caído es lo mismo que no tener señal, y de eso la app ya sabe.

### 2. La base de datos gratuita vence a los 30 días

Render lo dice sin eufemismos: una base gratuita **vence 30 días después de
creada**. Queda inaccesible, y hay 14 días más para pasarla a un plan pago. Si no,
**Render la borra con todos los datos adentro**.

Esto es lo que hay que tener presente de verdad:

- **Anotá la fecha en que la creás.** Render avisa por correo cuando se acerca,
  pero mejor saberlo desde el día uno.
- Todo lo que se cargue probando —los zafarranchos, los escaneos firmados— vive
  ahí. A los 30 días, si no se paga, no está más.
- Para **probar** está perfecto. Para datos de verdad de un barco, no.
- La base gratuita **no tiene copia de respaldo** de ningún tipo.

### 3. No hay disco, y por eso los escaneos van en la base

El plan gratuito no tiene disco que se conserve: Render borra los archivos del
servicio **cada vez que se redespliega, se reinicia o se duerme** — o sea, cada
15 minutos sin uso.

Si el escaneo del formulario firmado se guardara como archivo, desaparecería en
minutos y la base seguiría diciendo que el registro tiene respaldo. Un registro
aprobable sin evidencia es exactamente lo que el sistema está hecho para impedir,
así que en este despliegue **el contenido del escaneo se guarda dentro de la base
de datos**, junto con el resto.

Eso ya está resuelto y probado; no hay que hacer nada. Lo que sí conviene saber:

- La base gratuita tiene **1 GB**. Un escaneo típico pesa uno o dos megas, así
  que para probar sobra.
- Al vencer la base a los 30 días, se van también los escaneos. Es el mismo
  límite de arriba, no uno nuevo.
- El día que esto pase a un plan pago con disco, se cambia una variable
  (`ATTACHMENTS_STORAGE`) y vuelve a guardar en disco. No hay que tocar código.

### Un cuarto, menor

El plan gratuito da **750 horas de servicio por mes** por cuenta, y permite **una
sola base gratuita**. Como el servicio duerme cuando nadie lo usa, las horas no
se gastan: para una prueba no se llega ni cerca.

## Si querés que deje de gastar

Borrar el servicio y la base desde el panel de Render los elimina y no genera
nada. No hace falta avisar ni cancelar: el plan gratuito no cobra.
