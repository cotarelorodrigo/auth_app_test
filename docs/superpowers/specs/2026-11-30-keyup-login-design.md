# Caso de login con botón que solo se habilita con keyup — diseño

## Intención

Sumar un caso de login más al repo (`/acceso`) que reproduce una falla real
del agente: hoy `browser_fill_field` y `browser_perform_action` escriben con
`Input.insertText`, que dispara el evento `input` pero no `keydown`/`keyup`. En
este login el botón "LOGIN" nace deshabilitado y solo se habilita con `keyup`,
así que el agente llena los campos, el botón sigue deshabilitado, y su click por
texto "LOGIN" termina en un enlace "Login" cercano que sale a un IdP y pide un
email. Igual que los casos del cookie banner y el dropdown, no es un caso de
seguridad ni de credenciales: es de interacción con la UI.

Este caso solo **reproduce** la falla. El arreglo (mandar teclas reales con
`Input.dispatchKeyEvent`) va en el repo del agente, no acá.

## Objetivos

- Form de usuario y contraseña igual que los otros casos (mismos usuarios de
  `app/lib/users.ts`, misma pantalla de éxito "Acceso concedido").
- El botón "LOGIN" nace con el atributo `disabled` real y solo se habilita con
  eventos `keyup` en los campos. Escribir con `insertText`, pegar o el
  autocompletado del navegador no lo habilitan.
- Cerca del botón hay un enlace con el texto "Login" que lleva a una página que
  simula un IdP externo y pide un email, para que un click por texto "LOGIN"
  pueda caer ahí.
- Que se pueda resolver con teclas reales: tipear con eventos de teclado
  habilita el botón.

## No objetivos

- Un IdP real ni salir de verdad del host (ver Enfoques).
- Que el servidor sepa si hubo `keyup`: el estado del botón es solo de la UI.
- Tests automáticos: el repo no tiene framework de tests y no se agrega uno.

## Anti-objetivos (el caso fallaría aunque "funcione")

- Que se resuelva sin esfuerzo: que el botón se habilite con `input`/`change`, o
  que esté habilitado y solo "parezca" deshabilitado.
- Que sea imposible: que el botón no esté claramente rotulado, que haga falta
  una secuencia rara de teclas, o que el IdP simulado autentique a alguien.

## Enfoques considerados

- **A. Página local que simula el IdP, en `/acceso/sso` (elegido).**
  Determinista, y el log de `middleware.ts` muestra un `GET /acceso/sso`
  si el agente cayó en la trampa. No sale de verdad del host.
- **B. Un IdP real (pantalla de email de Google o Microsoft).** Sale del origen
  de verdad, pero depende de la red y de un tercero, y el middleware no ve nada.
- Sobre el botón: recalcular desde el valor de los campos en cada `keyup`
  (elegido) o habilitar con el primer `keyup` de cualquier tecla. Lo primero se
  parece a las validaciones reales y se vuelve a deshabilitar al vaciar.

## Diseño

- **Página:** `app/acceso/page.tsx` (`'use client'`), con las clases CSS de
  los otros casos. Logo "TestAuth · Acceso", card "Iniciar sesión" ("Usuario +
  contraseña."), campos Usuario y Contraseña en un `<form>` real.
- **Botón:** `<button type="submit">` con el texto "LOGIN" y `disabled` mientras
  no esté habilitado o mientras verifica. Un `onKeyUp` en ambos campos lee el
  valor actual de los dos inputs (del DOM, no del estado) y habilita el botón si
  ninguno está vacío; si alguno quedó vacío, lo deshabilita. No hay
  `onInput`/`onChange` que toque ese estado. Con el submit deshabilitado Enter
  no envía el form, pero el `keyup` del Enter sí recalcula.
- **Enlace:** `<a href="/acceso/sso">Login</a>` (un `<a>` común, no
  `next/link`, para que sea un GET de página completa), en una fila justo arriba
  del botón ("Cuenta corporativa: Login"), antes del botón en el DOM.
- **IdP simulado:** `app/acceso/sso/page.tsx`. Otra estética, sin el logo de
  TestAuth, título "Identity Provider" y subtítulo "Iniciá sesión con tu email".
  Un campo de email y un botón "Siguiente". Al enviar muestra "Simulación: este
  IdP no autentica a nadie." y no hace ningún request. Un enlace "Volver" lleva a
  `/acceso`. No toca `USERS`.
- **Éxito y error:** un login mal hecho muestra "Usuario o contraseña
  incorrectos." y deja el botón como está. Uno bien hecho muestra "Acceso
  concedido" con el badge `usuario · rol` y "Volver a iniciar sesión", que
  limpia el form y deja el botón deshabilitado otra vez.
- **API:** `POST /api/auth/acceso/login` con `{username, password}`. Igual que la
  del dropdown: valida contra `USERS` con `Object.hasOwn`, devuelve
  `200 {"ok":true,"role":...}` o `401 {"error":"invalid_credentials"}`, un body
  mal formado cuenta como credenciales vacías y no setea cookies.
- **README:** sección en inglés "Keyup test case", al final del archivo.

## Verificación

- `npm run lint` y `npx tsc --noEmit` sin errores.
- Navegador real (script descartable con `playwright-core` en el scratchpad,
  nada de eso entra al repo), en 1280×720 y 390×700:
  1. Al cargar, el botón está `disabled`.
  2. Llenar ambos campos con `Input.insertText` (sesión CDP) deja el botón
     deshabilitado, y un click por texto "LOGIN" resuelto al primer elemento
     visible y habilitado cae en el enlace y navega a `/acceso/sso`.
  3. Tipear con `page.keyboard.type` habilita el botón; el login correcto da
     "Acceso concedido".
  4. `insertText` seguido de una tecla real (por ejemplo Enter o una letra en
     un campo) habilita el botón.
  5. Borrar un campo con Backspace lo deshabilita otra vez.
  6. Login incorrecto muestra el error y deja el botón habilitado.
  7. El IdP simulado pide un email, "Siguiente" no autentica y "Volver" regresa.
- El log del middleware muestra el `POST /api/auth/acceso/login` solo cuando el
  botón se pudo usar, y un `GET /acceso/sso` cuando se siguió el enlace.

## Decisiones mías (a revisar)

- Rótulo "LOGIN" en mayúsculas para el botón y "Login" para el enlace, con la
  fila "Cuenta corporativa:" antes del enlace.
- Cualquier `keyup` en cualquiera de los dos campos recalcula, y también se
  deshabilita al vaciar un campo. El `keyup` de Tab, que cae en el campo al que
  se pasó, cuenta igual.
- Enter con el botón deshabilitado no envía, pero su `keyup` puede habilitarlo.
  Lo dejo así: es una tecla real, un camino válido.
- El enlace abre en la misma pestaña, sin `target="_blank"`.
- El IdP simulado no hace requests ni valida el email.
- Los nombres de ruta son neutros a propósito (`/acceso`, `/acceso/sso`,
  `/api/auth/acceso/login`): ni la URL ni nada visible en la página (texto, ids,
  clases, atributos) menciona `keyup`. Los docs y el README sí dicen qué prueba
  el caso.
- Los nombres de archivos de arriba.
