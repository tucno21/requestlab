# APIs usadas en la RequestLab Test Suite

Documento de referencia con todas las APIs públicas y gratuitas que la **RequestLab Test Suite** utiliza, junto con la razón de su elección, los endpoints empleados y el estado verificado de cada uno. Fecha de verificación: **agosto 2026**.

---

## 1. Panorama general

| API | Base URL | Uso principal | Requiere auth | Estado |
| --- | --- | --- | --- | --- |
| httpbin.org | `https://httpbin.org` | Métodos HTTP, query/path, headers, anything | No | Estable (válida para pruebas) |
| httpbingo.org | `https://httpbingo.org` | Espejo comunitario de httpbin (más estable) | No | ✅ Estable |
| postman-echo.com | `https://postman-echo.com` | Echo de requests, auth, redirects, compression | Parcial | ✅ Estable |
| jsonplaceholder.typicode.com | `https://jsonplaceholder.typicode.com` | CRUD de recursos de ejemplo | No | ✅ Estable |
| dummyjson.com | `https://dummyjson.com` | Products/Users/Recipes/Quotes + auth | Login | ✅ Estable |

> ⚠️ **Nota sobre `reqres.in`:** se evaluó incluirla (clásica para auth y CRUD), pero en **agosto 2026 ya no es gestionable sin clave**: todos sus endpoints devuelven **401 Unauthorized** de forma sistemática y su web exige un *dashboard* con API key. Por eso se **sustituyó** por `dummyjson.com` (login con token) dentro del folder **12 Authentication**. Esto deja la suite totalmente operativa sin credenciales.

---

## 2. Decisiones de diseño de las URLs

- **La mayoría de carpetas usan `httpbin.org`.** Su API es la referencia estándar para pruebas HTTP (echo, métodos, status, redirect, gzip, etc.).
- **Carpeta donde `httpbin` es inestable se usa `httpbingo.org`** (espejo mantenido por la comunidad, mismos endpoints). Esto garantiza que todos los requests respondan 2xx/esperado en ejecución.
- **`postman-echo.com`** se usa donde httpbin no cubre el caso: `basic-auth`, `digest-auth`, `oauth1/oauth2`, cookies echo y redirects.
- **`jsonplaceholder.typicode.com`** se usa para la carpeta **22 CRUD** (Create/Read/Update/Patch/Delete) por ser el estándar didáctico.
- **`dummyjson.com`** se usa para paginación, filtrado, orden, búsqueda y misceláneos; su `POST /auth/login` cubre el caso de token Bearer.

---

## 3. Endpoints verificados (% status real obtenido)

### httpbin.org (`https://httpbin.org`)
Servidor de pruebas. Algunos endpoints devuelven 503 esporádicamente por rate-limit; con reintentos responden 200.

| Endpoint | Path | Esperado | Verificado |
| --- | --- | --- | --- |
| Métodos | `/anything`, `/get`, `/post`, `/put`, `/patch`, `/delete` | 200 | ✅ 200 |
| Headers | `/headers`, `/user-agent` | 200 | ✅ 200 |
| Base64 | `/base64/SGVsbG8gV29ybGQh` | 200 | ✅ 200 |
| Brotli | `/brotli` | 200 | ✅ 200 |
| Query | `/get?$key=$val` | 200 | ✅ 200 |

### Espejo httpbingo.org (`https://httpbingo.org`)
Casi idéntico a httpbin pero **estable** (sin 503 intermitentes). Se recomienda como URL alternativa para cualquier request de la família httpbin.

| Endpoint | Path | Esperado | Verificado |
| --- | --- | --- | --- |
| Métodos | `/post`, `/anything` | 200 | ✅ 200 |
| `Headers` | `/headers` | 200 | ✅ 200 |
| Cookies | `/cookies`, `/cookies/set?x=1` | 200 / 302 | ✅ 200, 302 |
| Redirect | `/redirect/2`, `/relative-redirect/1` | 200* | ✅ 302 (sin seguir) |
| Compression | `/gzip`, `/deflate` | 200 | ✅ 200 |
| Brotli | `/brotli` | — | ❌ **501** (solo en httpbin.org) |
| Status | `/status/{code}` | el code | ✅ 200/400/418/500/503 |
| Streaming | `/stream/3`, `/stream-bytes/16` | 200 | ✅ 200 |
| Binario | `/image/png`, `/image/jpeg`, `/image/svg` | 200 | ✅ 200 |
| Encoding/Unicode | `/encoding/utf8` | 200 | ✅ 200 |
| Tiempo | `/delay/{s}`, `/drip` | 200 | ✅ 200 |
| Range | `/range/16` | 200 | ✅ 200 |
| Negociación | `/json`, `/xml`, `/html`, `/text`, `/robots.txt` | 200 | ✅ 200 |
| Cache/ETag | `/cache`, `/cache/{ttl}`, `/etag/{tag}` | 200 | ✅ 200 |
| Red | `/ip`, `/uuid`, `/base64/{x}`, `/user-agent` | 200 | ✅ 200 |
| Error | `/deny` | 403 | ✅ 403 |

### postman-echo.com (`https://postman-echo.com`)
| Endpoint | Path | Esperado | Verificado |
| --- | --- | --- | --- |
| Echo completo | `/anything` | 200 | ✅ 200 |
| Echo métodos | `/get`, `/post`, `/put`, `/patch`, `/delete` | 200 | ✅ 200 |
| Headers | `/headers` | 200 | ✅ 200 |
| Cookies | `/cookies` | 200 | ✅ 200 |
| Response headers | `/response-headers` | 200 | ✅ 200 |
| Delay | `/delay/{sec}` | 200 | ✅ 200 |
| Gzip | `/gzip` | 200 | ✅ 200 |
| Basic auth | `/basic-auth` | 200 (con user `postman`/pass `password`) | ✅ 200; sin credenciales → 401 |
| Digest auth | `/digest-auth` | 200 (user `postman`/pass `password`) | ✅ 200 tras digest; 401 sin |
| OAuth1 | `/oauth1` | 401 sin firma | ✅ 401 |
| OAuth2 token | `/oauth2/token` | — | 200/401 según grant |
| Redirect | `/redirect-to?url=...` | 302 | ✅ 302 |
| Description | `/` | — | ✅ 200 |

### jsonplaceholder.typicode.com (`https://jsonplaceholder.typicode.com`)
| Recurso | Path | Esperado | Verificado |
| --- | --- | --- | --- |
| Posts | `/posts`, `/posts/{id}` | 200 | ✅ 200 |
| Comentarios | `/posts/1/comments` | 200 | ✅ 200 |
| Users | `/users`, `/users/1` | 200 | ✅ 200 |
| Todos | `/todos`, `/todos?completed=` | 200 | ✅ 200 |
| Álbanos / Fotos | `/albums`, `/photos` | 200 | ✅ 200 |
| Crear post | `POST /posts` | 201 | ✅ 201 |
| Actualizar | `PUT/PATCH /posts/1` | 200 | ✅ 200 |
| Borrar | `DELETE /posts/1` | 200 | ✅ 200 |

### dummyjson.com (`https://dummyjson.com`)
| Endpoint | Path | Esperado | Verificado |
| --- | --- | --- | --- |
| Products | `/products`, `/products/1` | 200 | ✅ 200 |
| Búsqueda | `/products/search?q=phone` | 200 | ✅ 200 |
| Categorías | `/products/categories`, `/products/category/smartphones` | 200 | ✅ 200 |
| Paginación | `/products?limit=2&skip=2` | 200 | ✅ 200 |
| Orden | `/products?sortBy=price&order=desc` | 200 | ✅ 200 |
| Users | `/users', `/users/1/carts` | 200 | ✅ 200 |
| Todos | `/todos`, `/todos/random` | 200 | ✅ 200 |
| Carts | `/carts/1` | 200 | ✅ 200 |
| Recetas | `/recipes/1`, `/recipes/search?q=pasta` | 200 | ✅ 200 |
| Quotes | `/quotes`, `/quotes/1`, `/quotes/random` | 200 | ✅ 200 |
| Comments | `/comments/1`, `/comments/post/1` | 200 | ✅ 200 |
| Login | `POST /auth/login` | 200 | ✅ 200 (token en `accessToken`) |
| Me | `GET /auth/me` (Bearer) | 200 | ✅ 200 |
| Register | `POST /auth/register` | 201 | ⚠️ 401 (requiere plan/key) |
| Users con auth | `GET /auth/users` | 200 | ⚠️ 401 (requiere bearer) |
| Add cart | `POST /carts/add` | 201 | ✅ 201 |
| HTTP echo | `/http/200` | 200 | ✅ 200 |

> ⚠️ **Dependencia de token en `dummyjson`:** la suite usa **login** (`POST /auth/login`) y **GET /auth/me** para cubrir Bearer auth. Register y `/auth/users` quedaron documentados como *requieren token* y no se usan como requests autónomos para no introducir flaky.

---

## 4. Credenciales de ejemplo usadas en `dummyjson` y `postman-echo`

La suite incluye credenciales **documentadas por las propias APIs** (permitidas para pruebas):

- **postman-echo basic/digest:** `postman` / `password`.
- **dummyjson login:** `emilys` / `emilyspass` (usuario de ejemplo oficial).

Ninguna es secreta; ambas son las de ejemplo oficiales de cada servicio.

---

## 5. Reglas para futuras modificaciones de la suite

1. **Verifica siempre** cada endpoint nuevo (ejecuta un `GET`/`POST` real antes de añadirlo) y consigna aquí el *status* obtenido.
2. **No uses** servicios que se hayan vuelto de pago o que devuelvan 401/403 sistemático (caso `reqres.in`).
3. **Prefiere `httpbingo.org`** como espejo estable cuando `httpbin.org` resulte inestable en tu red.
4. Actualiza esta tabla en cuanto cambies cualquier endpoint de la suite.