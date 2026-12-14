# Nice G.O.

Puertas de garaje Nice G.O.: abrir, cerrar, estado, luz

Esta integración conecta Gladys con la **nube de Nice G.O.**, el servicio de la aplicación Nice G.O. Lee y controla las puertas de garaje de tu cuenta. Funciona por Internet: no hay conexión local.

## Instalación

1. En Gladys, abre **Integraciones** y luego la tienda de integraciones externas.
2. Busca **Nice G.O.** y haz clic en **Instalar**.
3. Espera a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abre la pestaña **Configuración** de la integración:

- **Correo electrónico** y **Contraseña**: los de tu cuenta Nice G.O. (la de la aplicación Nice G.O.). La contraseña solo sirve para iniciar sesión y nunca se escribe en los registros.
- **Intervalo de actualización (s)**: cada cuánto se leen las puertas en la nube (mínimo 60 s, 60 por defecto).

Guarda y usa **Probar la conexión**: el mensaje indica cuántas puertas se han encontrado, o por qué falló el inicio de sesión.

## Uso

Abre **Descubrimiento** y añade las puertas de garaje de tu cuenta. Cada puerta se convierte en un dispositivo de Gladys con:

- **Puerta**: abierta (1) / cerrada (0). Una puerta que se abre o se cierra cuenta como abierta (ya no está cerrada). Enviar un valor abre o cierra la puerta.
- **Luz**: la luz de la puerta, si la tiene.

Los estados se actualizan según el intervalo elegido, y unos segundos después de cada orden.

## Escenas y paneles

**Disparadores**

- _El estado de una puerta de garaje ha cambiado_: una puerta se abre, está abierta, se cierra o está cerrada. Filtro por puerta y nuevo estado; variables: nombre de la puerta, nuevo estado, estado anterior.
- _Puerta de garaje en línea o sin conexión_: una puerta ha perdido o recuperado la conexión con la nube.

**Acciones**

- _Abrir una puerta de garaje_, _Cerrar una puerta de garaje_ y _Luz de la puerta de garaje_ (encender / apagar). Cada una devuelve `sent`.
- _Leer el estado de una puerta de garaje_: devuelve `status` (open, closed, opening, closing), `light` y `online` para las siguientes acciones de la escena.

**Widget del panel** _Puerta de garaje_: elige una puerta; muestra el estado, la conexión, la luz en directo y los botones para abrir (con confirmación), cerrar y encender o apagar la luz.

## Límites

La nube de Nice G.O. no es una API pública: Nice puede cambiarla sin aviso. Las órdenes pasan por Internet y dejan de funcionar si tu conexión o la nube fallan.

## Ayuda

¿Una pregunta o un problema? Pregunta en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abre una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-nice-g-o/issues).
