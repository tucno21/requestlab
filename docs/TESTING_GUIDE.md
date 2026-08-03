# Guía de Testeo de la RequestLab Test Suite

Guía práctica para importar, ejecutar, entender los resultados y mantener la **RequestLab Test Suite** (archivo `docs/RequestLab Test Suite.json`, 154 requests en 39 carpetas).

---

## 1. Requisitos previos

- **RequestLab** instalado en VSCode (extensión).
- Conexión a internet (todas las APIs son remotas y públicas).
- Ninguna credencial obligatoria: la suite corre completa sin API keys.
- Opcional: `requestlab.storagePath` configurado para guardar colecciones en un lugar conocido.

---

## 2. Importar la suite

1. Abre el panel de RequestLab en la barra lateral.
2. Clic en **Import**.
3. **Formato:** elige **Postman** (el conversor acepta la estructura nativa `.requestlab.json`; puedes elegir también RequestLab nativo si tu build lo expone).
4. **Archivo:** usa **Browse** y selecciona `docs/RequestLab Test Suite.json`.
5. **Destino:** deja *Default storage location* (o elige una carpeta).
6. Clic en **Import**.

> Alternativa para detección automática: copia el archivo a la carpeta `.requestlab/` del workspace (o a `requestlab.storagePath`). Se cargará sola al abrir.

Después de importar aparecerá la colección **"RequestLab Test Suite"** con sus 39 carpetas.

---

## 3. Estructura de carpetas

| Rango | Contenido |
| --- | --- |
| 01–04 | Métodos HTTP, Query, Path, Headers |
| 05–11 | Cuerpos/body (JSON, XML, text, raw, form, multipart, upload) |
| 12–14 | Auth, Cookies, Redirects |
| 15–21 | Compression, Status, Timeout/Delay, Streaming, Binary, Downloads |
| 22–26 | CRUD, Paginación, Filtrado, Orden, Búsqueda |
| 27–32 | UTF-8, Unicode, Emojis, Especiales, Cache, ETag |
| 33–39 | Negociación, Formatos, Tamaño, Timeline, Errores, Red, Misceláneos |

---

## 4. Cómo ejecutar

- **Una carpeta:** clic en **Run** (▶) de la carpeta para ejecutar todos sus requests en secuencia.
- **Un request:** abre el request y pulsa **Send**.
- **Toda la suite:** ejecuta carpeta por carpeta (no hay botón "Run all" para todas); o usa los requests individualmente.

### Requests que esperan otro status (no 200)

Algunos requests llevan en el **nombre** su resultado esperado:

| Nombre | Status esperado |
| --- | --- |
| `Basic auth incorrecto (espera 401)` | 401 |
| `Digest auth (postman-echo)` sin credenciales / OAuth1 sin firma | 401 |
| `Redirect sin seguir (espera 302)` | 302 |
| `Brotli (httpbingo 501 esperado)` | 501 |
| `Status XXX` | el código indicado (200, 400, 404, 418, 500, 503…) |
| `Delay 3s con timeout 2000ms (falla esperado)` | timeout (error de red) |
| `Recurso inexistente en dummyjson` | 404 |
| `Deny (acceso denegado)` | 403 |

Si un request de "status de error" responde 200, **el request es incorrecto según su diseño** (marca fallo).

---

## 5. Lectura de resultados y assertions

- Los requests con **assertions** muestran `PASS`/`FAIL` en el panel de tests.
- Las assertions típicas:
  - `expect(res.status).toBe(200);` → verifica código.
  - `expect(res.status).toBeGreaterThanOrEqual(200); expect(res.status).toBeLessThan(300);` → verifica 2xx.
  - `expect(res.body).toHaveProperty('length');` → verifica que sea un array.
  - `expect(res.body).toBeTruthy();` → verifica que exista body.

> Los requests **sin** assertions se validan por el status impreso en el nombre. Revisa que coincidan.

---

## 6. Variables de entorno incluidas

La suite incluye un entorno **default** con variables convenientes:

| Variable | Valor | Uso |
| --- | --- | --- |
| `baseUrl` | `https://httpbin.org` | API base para la mayoría |
| `httpbingo` | `https://httpbingo.org` | Espejo estable |
| `echo` | `https://postman-echo.com` | Echo |
| `jsonPlaceholder` | `https://jsonplaceholder.typicode.com` | CRUD |
| `dummyJson` | `https://dummyjson.com` | Products/auth |
| `resourceId` | `42` | Path param ejemplo |
| `statusCode` | `200` | Status dinámico |

Puedes cambiar `resourceId` o `statusCode` para probar otros valores sin editar cada request.

---

## 7. Troubleshooting

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| Varios requests de httpbin devuelven 503 | Rate-limit de httpbin | Espera y reintenta; o cambia esos requests a `httpbingo.org` (los ejemplos están duplicados) |
| `brotli` 200 falla | Endpoint inestable | Usa el request `httpbingo` versión 501 o reintenta |
| OAuth1/OAuth2 auth da 401 | No hay firma/token real | Es el esperado (diseño de demostración) |
| `file: []` en upload no sube nada | Falta ruta local | Poner una ruta real al archivo para probar subida |
| Auth dummyjson no devuelve nada | Token caducado | Re-ejecuta el login; el token va en `accessToken` |
| La colección no aparece | Archivo en ubicación no detectada | Usa Browse para importar o muévete a `.requestlab/` |

**Regla de oro:** toda decisión de diseño (por qué se usa httpbingo, por qué no reqres.in, credenciales de ejemplo) está documentada en `docs/APIS_USED.md`.

---

## 8. Mantenimiento y validación

Antes de publicar o modificar la suite, ejecuta:

1. `node -e "JSON.parse(require('fs').readFileSync('docs/RequestLab Test Suite.json','utf8'))"` → comprueba que el JSON es válido.
2. Verifica cada **URL nueva** con una petición real antes de commitear, y consigna el status en `docs/APIS_USED.md`.
3. La estructura del archivo debe respetar `format: "requestlab-collection"`, `version: "1.0"`, `items[]`, uid únicas (ver `docs/collection-json-format.md`).
4. Regenera los contadores de `docs/COVERAGE.md`. Y actualiza esta guía si añades carpetas o cambias convenciones.