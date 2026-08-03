# Cobertura de la RequestLab Test Suite

Este documento describe qué se cubre en la **RequestLab Test Suite** (154 requests organizados en 39 carpetas), qué funcionalidades del **cliente HTTP** se validan y qué áreas quedan como **cobertura parcial o pendiente** para una siguiente iteración.

---

## 1. Resumen global

| Métrica | Valor |
| --- | --- |
| Requests totales | **154** |
| Carpetas | **39** (01 a 39) |
| Métodos HTTP cubiertos | GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, TRACE |
| APIs usadas | httpbin.org, httpbingo.org, postman-echo.com, jsonplaceholder, dummyjson |
| Modos de body cubiertos | none, json, text, xml, raw, form, multipartForm |
| Modos de auth cubiertos | none, basic, bearer, apikey, digest, oauth1, oauth2 |
| Requests con assertions | ~90 (status + estructura del body) |

---

## 2. Cobertura por carpeta

| # | Carpeta | Requests | Qué cubre |
| --- | --- | --- | --- |
| 01 | HTTP Methods | 8 | Los 8 métodos HTTP con status 200 |
| 02 | Query Parameters | 4 | Query básicos, múltiples valores, deshabilitados, caracteres especiales |
| 03 | Path Parameters | 4 | Variables `{id}`, `:id`, múltiples, desde entorno |
| 04 | Headers | 4 | Headers custom, echo, User-Agent, deshabilitados |
| 05 | Body JSON | 5 | JSON plano, anidado, con arrays, variables dinámicas, malformado |
| 06 | Body XML | 2 | XML simple y con atributos |
| 07 | Body Text | 2 | Texto plano y multilínea |
| 08 | Raw Body | 2 | Cuerpo crudo JSON y texto libre |
| 09 | Form Urlencoded | 2 | Form urlencoded, campo deshabilitado |
| 10 | Multipart Form Data | 2 | Multipart solo texto y texto+archivo |
| 11 | File Upload | 2 | Carga de archivo (multipart + bytes) |
| 12 | Authentication | 8 | Basic (ok/fail), Bearer, API Key (header/query), Digest, OAuth1, OAuth2 |
| 13 | Cookies | 4 | Leer cookies, setear una y varias |
| 14 | Redirects | 5 | Seguir 2 saltos, relativo, absoluto, no seguir (302), redirect-to |
| 15 | Compression | 5 | gzip, deflate, brotli (200 y 501), gzip echo |
| 16 | Status Codes | 11 | 200, 201, 204, 301, 400, 401, 403, 404, 418, 500, 503 |
| 17 | Timeout | 3 | Timeout exitoso y timeout que fuerza fallo |
| 18 | Delay | 4 | Delays 1/2/4s y drip (streaming por tiempo) |
| 19 | Streaming | 4 | Stream JSON, stream-bytes, bytes aleatorios |
| 20 | Binary Responses | 4 | PNG, JPEG, SVG, WEBP |
| 21 | Downloads | 3 | Guardar PNG, JSON, HTML |
| 22 | CRUD | 6 | Create 201, Read, list, Update, Patch, Delete |
| 23 | Pagination | 4 | limit, limit+skip, users, `_limit` |
| 24 | Filtering | 3 | Por userId, categoría, `completed` |
| 25 | Sorting | 3 | Por precio asc/desc, por nombre |
| 26 | Search | 3 | Búsqueda por `q` en products y recipes |
| 27 | UTF-8 | 2 | Encoding utf8 y POST con acentos |
| 28 | Unicode | 3 | Unicode en query, header y texto |
| 29 | Emojis | 2 | Emoji en query y en JSON body |
| 30 | Special Characters | 3 | Caracteres especiales en query, espacios, escapes JSON |
| 31 | Cache | 3 | Cache sin ttl, ttl 1s, con variable |
| 32 | ETag | 2 | ETag directo y con `If-None-Match` |
| 33 | Content Negotiation | 5 | Accept JSON/XML/HTML/text y por defecto |
| 34 | Response Formats | 5 | JSON, XML, HTML, robots.txt, texto |
| 35 | Response Size | 3 | Range 8, range con header Range, bytes 256 |
| 36 | Timeline Tests | 3 | Delays y stream para medir tiempos |
| 37 | Error Responses | 5 | 404, 500, recurso inexistente, 400, deny (403) |
| 38 | Network Tests | 5 | IP, User-Agent, UUID, headers vistos, base64 |
| 39 | Miscellaneous | 6 | Anything echo, status por variable, random data |

**Total: 154 requests.**

---

## 3. Funcionalidades del cliente validadas con la suite

| Funcionalidad | Dónde se prueba |
| --- | --- |
| Generación de request (8 métodos) | 01 HTTP Methods |
| Interpolación de variables `{{var}}` | 03, 05, 17, 23, 25, 31, 36 |
| Helpers mock `{{$randomUUID}}`, `{{$timestamp}}`, `{{$randomInt}}` | 04, 05 |
| Params deshabilitados (`enabled:false`) | 02, 04, 09 |
| Headers custom + User-Agent | 04, 38 |
| Body JSON (incl. malformado) | 05 |
| Body XML / Text / Raw | 06, 07, 08 |
| Form urlencoded | 09 |
| Multipart con texto y archivo | 10, 11 |
| Auth Basic (éxito/fallo) | 12 |
| Auth Bearer / API Key (header y query) | 12 |
| Auth Digest / OAuth1 / OAuth2 | 12 |
| Gestión de cookies (leer/setear) | 13 |
| Seguir/no seguir redirects (`followRedirects`) | 14 |
| Timeout (`settings.timeout`) | 17 |
| Respuestas binarias y descarga de archivos | 20, 21 |
| Tests de respuesta (`assertions`) | casi todos los folders |
| Status codes y errores | 16, 37 |
| Codificación UTF-8 / Unicode / Emojis | 27, 28, 29 |

---

## 4. Cobertura parcial o pendiente (futuras iteraciones)

Estos puntos quedaron **documentados o esbozados** pero no como requests autónomos, para no introducir *flakiness* en la suite:

| Área | Estado | Nota |
| --- | --- | --- |
| Auth AWS Signature v4 | Pendiente | Requiere credenciales AWS reales; se puede esbozar con `awsv4` pero fallará 401 sin firma válida. |
| Auth EdgeGrid (Akamai) | Pendiente | Ídem; requiere credenciales reales. |
| GraphQL requests | Pendiente | El schema soporta `graphql-request`; añadir en una iteración (ej. countries API). |
| WebSocket / gRPC | Pendiente | Tipos de ítem existentes pero sin endpoints públicos de prueba. |
| OAuth2 flujo completo (redirect) | Parcial | Se prueba con `client_credentials` echo; el grant `authorization_code` necesita un IdP de prueba. |
| Subida de archivo real | Parcial | `file: []` (sin ruta) para no romper; documentar cómo apuntar a un archivo local. |
| Registro en dummyjson | Sustituido | `POST /auth/register` devuelve 401 sin plan; se usa login en su lugar. |
| Unicidad en respuestas | OK | Helpers `$random*` garantizan payloads distintos en cada ejecución. |

---

## 5. Cómo medir la cobertura de ejecución

Para saber qué requests de la suite pasaron:

1. Importa `docs/RequestLab Test Suite.json` en RequestLab.
2. Ejecuta carpeta a carpeta (botón **Run** del folder o requests individuales).
3. Revisa los resultados en el panel de tests (assertions verdes/rojas).
4. Los requests con assertions devuelven `PASS`/`FAIL`; los que no tienen assertions validan simplemente el status esperado en el nombre.

> **Criterio de éxito:** los requests con assertion pasan (status 2xx/esperado y estructura del body); los que llevan "espera 401/4xx/501/302" en el nombre deben dar exactamente ese status para ser correctos.