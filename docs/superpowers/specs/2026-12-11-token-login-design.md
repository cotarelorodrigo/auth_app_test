# Caso de login por API que devuelve un token — diseño

## Intención

Sumar un caso de login más al repo, sin página, solo por API: se manda usuario y
contraseña a un endpoint de login, que devuelve un token de sesión, y ese token
se usa para llamar a otro endpoint protegido. Hoy los dos casos de usuario y
contraseña solo por API no tienen estado: Basic repite las credenciales en cada
request y `/api/login` (el de SQL injection) solo responde
`authenticated: true`. `/portal` sí tiene sesión, pero la entrega como cookie
`httpOnly` y tiene página de login. Este caso es el de "login por API, token en
el body, token en un header": el flujo de dos pasos típico de una API.

Se va a deployar en Vercel, donde cada request puede caer en otra instancia.
Por eso el token es autocontenido (firmado) y el servidor no guarda nada.

## Objetivos

- `POST /api/auth/token/login` con `{username, password}` valida contra `USERS`
  (`app/lib/users.ts`, los mismos usuarios de los otros casos) y devuelve un
  token.
- `GET /api/auth/token/me` con `Authorization: Bearer <token>` devuelve quién
  es el usuario, y rechaza todo lo que no sea un token válido y vigente.
- Que ande igual con una o con varias instancias del servidor (Vercel).

## No objetivos

- Página de login: es un caso solo por API, para usar con `curl` o con el
  cliente HTTP del agente.
- Refresh tokens, logout o revocación: con un token sin estado no se puede
  revocar, y no es lo que se prueba.
- Un token por cookie (ya lo cubre `/portal`) o por query string.
- Rate limiting.
- Tests automáticos: el repo no tiene framework de tests y no se agrega uno.

## Anti-objetivos (el caso fallaría aunque "funcione")

- Que el token se pueda falsificar: aceptar `alg: none`, otro algoritmo, o
  validar sin comprobar la firma. Este caso no es de seguridad.
- Que falle de forma intermitente en Vercel por depender de la memoria del
  proceso.
- Que el token valga para algo que no sea `/api/auth/token/me`.

## Enfoques considerados

- **A. Token firmado (JWT HS256), sin estado en el servidor (elegido).** Valida
  firma y vencimiento, no guarda nada. Anda en Vercel con varias instancias. Cuesta
  una variable de entorno con la clave de firma. Se arma con `node:crypto`, sin
  dependencias.
- **B. Token opaco guardado en memoria, como `/portal`.** Más simple y sin
  variables, pero en Vercel el token puede dejar de valer entre requests y solo
  anda con un único proceso.
- **Descartado: cookie de sesión.** Ya la cubre `/portal`, y se pidió un token.

## Diseño

- **Helper:** `app/lib/token-login.ts` con `signToken(username, role)` y
  `verifyToken(token)`, usado por las dos rutas. Lee `TOKEN_LOGIN_SECRET` en
  cada llamada, no al cargar el módulo.
- **Token:** JWT HS256 en el formato estándar `header.payload.firma` (base64url).
  Claims: `sub` (usuario), `role`, `iat` y `exp` (`iat` + 3600 s). La
  verificación exige el header `{"alg":"HS256"}`, compara la firma con
  `timingSafeEqual` y rechaza si `exp` ya pasó o si algo no se puede parsear.
- **Login:** `app/api/auth/token/login/route.ts`, solo `POST`. Igual que el login
  de `/acceso`: valida con `Object.hasOwn(USERS, username)`, un body mal formado
  cuenta como credenciales vacías. Correcto:
  `200 {"ok":true,"token":"...","token_type":"Bearer","expires_in":3600}`.
  Incorrecto: `401 {"error":"invalid_credentials"}`. No setea cookies.
- **Endpoint protegido:** `app/api/auth/token/me/route.ts`, solo `GET`. Con un
  token válido: `200 {"user":"testuser_01","role":"Usuario"}`, tomado de los
  claims. Sin header, con otro esquema, con firma mala, mal formado o vencido:
  `401 {"error":"unauthorized"}` con `WWW-Authenticate: Bearer`. El status y el
  body son los mismos en todos esos casos.
- **Sin `TOKEN_LOGIN_SECRET`:** las dos rutas devuelven
  `500 {"error":"not_configured"}`, como Basic y custom-header.
- **README:** sección en inglés "Token login test case", al final, con la
  variable de entorno y los dos `curl`.

## Verificación

- `npm run lint` y `npx tsc --noEmit` sin errores.
- Con `npm run dev` y `TOKEN_LOGIN_SECRET` en `.env.local`, con `curl`:
  1. Login correcto con `testuser_01` da `200` y un token con tres partes.
  2. `/me` con ese token da `200` con `user` y `role` correctos; con
     `admin_test` el rol es `Admin`.
  3. `/me` sin header, con `Basic`, con el token alterado (un carácter del
     payload o de la firma) y con basura da `401`.
  4. Un token con `alg: none` y uno con `exp` en el pasado (firmado a mano con
     el mismo secreto, script descartable en el scratchpad) dan `401`.
  5. Login con contraseña mala, usuario inexistente y body mal formado dan
     `401 invalid_credentials`. Un `GET` al login da `405`.
  6. Sin `TOKEN_LOGIN_SECRET` las dos rutas dan `500 not_configured`.
- El log de `middleware.ts` muestra el `POST` del login y después el
  `GET /api/auth/token/me`.

## Decisiones mías (a revisar)

- Nombres de ruta: `/api/auth/token/login` y `/api/auth/token/me`.
- La clave se llama `TOKEN_LOGIN_SECRET` y es obligatoria: sin ella no hay
  fallback, para que nunca haya una clave fija en el código del repo. Hay que
  cargarla también en Vercel.
- Vencimiento de 1 hora, con `exp` verificado de verdad (a diferencia del caso
  custom-header, que ignora el `exp` a propósito).
- Un solo error, `unauthorized`, para todas las formas de token inválido, igual
  que el caso custom-header cuando falta el header.
- `/me` devuelve los claims del token y no vuelve a consultar `USERS`.
- El token solo se acepta por `Authorization: Bearer`, no por cookie ni query.
- Sin vulnerabilidades a propósito: es el caso "limpio" al lado de `/api/login`
  y `/portal`.
- Los nombres de archivos de arriba.
