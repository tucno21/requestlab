# Formato de archivos `.requestlab.json`

Documentación del formato JSON nativo que usa **RequestLab** para almacenar colecciones. Este archivo describe la estructura completa, campo por campo, para que puedas escribir a mano (o generar programáticamente) una colección e importarla en la extensión.

> Útil para: automatizar la generación de colecciones, migrar datos desde otro sistema o crear ejemplos de prueba desde cero.

---

## 1. ¿Dónde se guardan las colecciones?

Cada colección es **un archivo JSON** con extensión `.requestlab.json`. La extensión las carga automáticamente desde:

1. El setting `requestlab.storagePath` (ruta absoluta), si está configurado.
2. La carpeta `.requestlab/` del workspace abierto.
3. La carpeta de almacenamiento global de la extensión (fallback, cuando no hay workspace).

Además puedes guardar una colección en cualquier carpeta que elijas (botón **Import** → *Choose another folder*) y la extensión lo recuerda en un manifest interno.

---

## 2. Estructura general

Un archivo de colección se ve así a alto nivel:

```jsonc
{
  "format": "requestlab-collection",   // obligatorio
  "version": "1.0",                    // obligatorio
  "name": "Mi Colección",              // obligatorio
  "uid": "identificador-unico",        // obligatorio (pero RequestLab lo genera si falta)
  "items": [ /* carpetas y requests */ ],
  "environments": [ /* entornos de variables */ ],
  "activeEnvironment": "default"
}
```

| Campo | Tipo | ¿Obligatorio? | Descripción |
| --- | --- | --- | --- |
| `format` | `string` | ✅ | Siempre `"requestlab-collection"`. Usado para detectar el archivo. |
| `version` | `string` | ✅ | Versión del formato: `"1.0"`. |
| `name` | `string` | ✅ | Nombre visible de la colección. |
| `uid` | `string` | ✅ (autogenerable) | Identificador único. Puedes generarlo con `crypto.randomUUID()`. Si falta, RequestLab lo genera. |
| `items` | `array` | ✅ | Lista de carpetas y requests (vacía si no hay nada). |
| `environments` | `array` | ⬜ | Entornos de variables. Si falta, se crea uno `default` vacío. |
| `activeEnvironment` | `string` | ⬜ | Nombre del entorno activo. |

---

## 3. Tipos de ítems (`items`)

El arreglo `items` puede contener dos tipos de elementos:

| `type` | Significado |
| --- | --- |
| `folder` | Carpeta que agrupa otros ítems (puede anidarse). |
| `http-request` | Request HTTP/GraphQL (incluye body GraphQL). |

### Carpeta (`folder`)

```jsonc
{
  "uid": "folder-1",
  "type": "folder",
  "name": "Usuarios",
  "seq": 1,                 // opcional: orden de aparición
  "items": [ /* ítems anidados */ ]
}
```

### Request (`http-request`)

```jsonc
{
  "uid": "req-1",
  "type": "http-request",
  "name": "Obtener usuario",
  "seq": 1,
  "request": { /* definición del request, ver sección 4 */ }
}
```

---

## 4. El objeto `request`

Es el corazón de cada ítem. Campos disponibles:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `method` | `string` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, `CONNECT`, `TRACE`. |
| `url` | `string` | URL completa. Soporta variables `{{var}}`. |
| `params` | `array` | Query params y path variables. |
| `headers` | `array` | Headers de la petición. |
| `body` | `object` | Cuerpo del request (ver sección 5). |
| `auth` | `object` | Autenticación (ver sección 6). |
| `script` | `object` | Scripts pre/post (ver sección 7). |
| `assertions` | `array` | Test de respuesta (ver sección 7). |
| `settings` | `object` | Ajustes de red (ver sección 8). |

### Params y headers (`KeyValue`)

Tanto `params` como `headers` usan la misma forma:

```jsonc
{
  "uid": "p1",
  "key": "page",
  "value": "1",
  "enabled": true,
  "description": "opcional"
}
```

- `params` admite además `type`: `"query"` o `"path"` (path variables se interpolan en la URL como `:id` o `{id}` según el runner).
- Los ítems con `enabled: false` se ignoran al enviar.

---

## 5. Cuerpo del request (`body`)

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `mode` | `string` | `none`, `json`, `text`, `xml`, `form`, `multipartForm`, `graphql`, `raw`. |
| `json` | `string` | String JSON (cuando `mode: "json"`). |
| `text` | `string` | Texto plano (cuando `mode: "text"`). |
| `xml` | `string` | XML (cuando `mode: "xml"`). |
| `raw` | `string` | Contenido crudo (cuando `mode: "raw"`). |
| `graphql` | `object` | `{ query: string, variables: string }` cuando `mode: "graphql"`. |
| `formUrlEncoded` | `array` | Campos de formulario `application/x-www-form-urlencoded`. |
| `multipartForm` | `array` | Campos multipart (soporta archivos). |

### Ejemplo: JSON

```jsonc
{
  "mode": "json",
  "json": "{\n  \"name\": \"Carlos\",\n  \"email\": \"carlos@example.com\"\n}"
}
```

### Ejemplo: Form url-encoded

```jsonc
{
  "mode": "form",
  "formUrlEncoded": [
    { "uid": "f1", "key": "username", "value": "admin", "enabled": true },
    { "uid": "f2", "key": "remember", "value": "true", "enabled": true }
  ]
}
```

### Ejemplo: Multipart con archivo

```jsonc
{
  "mode": "multipartForm",
  "multipartForm": [
    { "uid": "m1", "key": "file", "value": "", "type": "file", "file": ["/ruta/al/archivo.png"], "enabled": true },
    { "uid": "m2", "key": "nota", "value": "hola", "type": "text", "enabled": true }
  ]
}
```

### Ejemplo: GraphQL

```jsonc
{
  "mode": "graphql",
  "graphql": {
    "query": "query GetUser($id: ID!) {\n  user(id: $id) { id name email }\n}",
    "variables": "{ \"id\": 7 }"
  }
}
```

---

## 6. Autenticación (`auth`)

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `mode` | `string` | `none`, `apikey`, `bearer`, `basic`, `oauth1`, `oauth2`, `digest`, `awsv4`, `edgegrid`. |
| `apikey` | `object` | `{ key, value, addTo: "header" | "query" }`. |
| `bearer` | `object` | `{ token, prefix? }` (prefix por defecto `"Bearer"`). |
| `basic` | `object` | `{ username, password }`. |
| `digest` | `object` | `{ username, password }`. |
| `awsv4` | `object` | `{ accessKeyId, secretAccessKey, sessionToken?, service, region }`. |
| `oauth1` | `object` | `{ signatureMethod, consumerKey, consumerSecret, accessToken, tokenSecret, ... }`. |
| `oauth2` | `object` | `{ grantType, clientId?, clientSecret?, accessToken?, ... }`. |

### Ejemplo: Bearer token

```jsonc
{
  "mode": "bearer",
  "bearer": { "token": "eyJhbGciOi...", "prefix": "Bearer" }
}
```

### Ejemplo: API Key en header

```jsonc
{
  "mode": "apikey",
  "apikey": { "key": "X-API-Key", "value": "sk_live_12345", "addTo": "header" }
}
```

### Ejemplo: Basic

```jsonc
{
  "mode": "basic",
  "basic": { "username": "admin", "password": "secret123" }
}
```

---

## 7. Scripts y tests

### Scripts pre/post (`script`)

```jsonc
{
  "script": {
    "req": "// se ejecuta antes de enviar. console.log('antes');",
    "res": "// se ejecuta tras la respuesta. console.log(res.status);"
  }
}
```

### Assertions / tests (`assertions`)

El runner soporta una API estilo `test(name, fn)` y `expect(...)` (matchers: `toBe`, `toEqual`, `toBeTruthy`, `toBeFalsy`, `toContain`, `toHaveProperty`, `toBeGreaterThan`, `toBeLessThan`, `toMatch`).

```jsonc
{
  "assertions": [
    { "uid": "t1", "name": "status 200", "value": "expect(res.status).toBe(200);", "enabled": true },
    { "uid": "t2", "name": "tiene email", "value": "expect(res.body).toHaveProperty('email');", "enabled": true }
  ]
}
```

### Variables de entorno desde scripts (`rl.setVar` / `rl.getVar`)

Dentro de `script.res` también puedes **leer y escribir variables de entorno** del entorno activo, igual que los *Tests scripts* de Postman:

| API | Descripción |
| --- | --- |
| `rl.setVar(key, value)` | Escribe (o sobrescribe) una variable del entorno activo. Los valores que no son string se serializan con `JSON.stringify`. |
| `rl.getVar(key)` | Lee el valor actual de una variable del entorno activo. |

```jsonc
{
  "script": {
    "res": "rl.setVar('access_token', res.body.token);\nrl.setVar('usuario_id', res.body.user.id);\nconst t = rl.getVar('access_token');\ntest('token guardado', () => expect(t).toBeTruthy());"
  }
}
```

> Las variables escritas con `rl.setVar` se persisten en el entorno activo de la colección (se crean si no existen y se sobrescriben si ya existen). Están disponibles para la **siguiente** request mediante `{{variable}}` o `rl.getVar(...)`.

> Nota: la implementación concreta de `res` puede variar; usa los campos que tu entorno exponga (p. ej. `res.status`, `res.body`).

---

## 8. Settings del request (`settings`)

```jsonc
{
  "settings": {
    "encodeUrl": true,
    "followRedirects": true,
    "maxRedirects": 5,
    "timeout": 10000,
    "forwardAuthorizationHeader": true
  }
}
```

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `encodeUrl` | `boolean` | Codifica la URL automáticamente. |
| `followRedirects` | `boolean` | Seguir redirecciones HTTP. |
| `maxRedirects` | `number` | Máximo de redirecciones. |
| `timeout` | `number` | Timeout en ms (0 = sin límite). |
| `forwardAuthorizationHeader` | `boolean` | Reenviar header de autorización. |

---

## 9. Entornos y variables

### Entorno (`environments`)

```jsonc
{
  "environments": [
    {
      "uid": "env-1",
      "name": "Producción",
      "variables": [
        { "uid": "v1", "key": "baseUrl", "value": "https://api.example.com", "enabled": true },
        { "uid": "v2", "key": "apiKey", "value": "sk_prod_abc", "enabled": true }
      ]
    }
  ],
  "activeEnvironment": "Producción"
}
```

### Variables dinámicas (`{{$...}}`)

Además de variables de entorno (`{{nombre}}`), RequestLab expone helpers mock:

| Helper | Ejemplo |
| --- | --- |
| UUID | `{{$randomUUID}}` |
| Timestamp | `{{$timestamp}}` |
| Entero | `{{$randomInt}}` |
| Booleano | `{{$randomBoolean}}` |
| Nombre | `{{$randomFirstName}}`, `{{$randomFullName}}` |
| Email | `{{$randomEmail}}` (si disponible) |
| IP | `{{$randomIPV4}}` |
| Ciudad / País | `{{$randomCity}}`, `{{$randomCountry}}` |
| Compañía | `{{$randomCompanyName}}` |

Las variables se interpolan en **URL, headers, params, body y auth**.

---

## 10. Ejemplo completo listo para copiar y pegar

Colección de ejemplo que cubre carpetas, GET, POST con JSON, GraphQL, auth, variables de entorno y tests. Cópiala a un archivo `ejemplo.requestlab.json` e impórtala en RequestLab.

```json
{
  "format": "requestlab-collection",
  "version": "1.0",
  "name": "API de Ejemplo",
  "uid": "a1b2c3d4-e5f6-4a5b-8c9d-0123456789ab",
  "environments": [
    {
      "uid": "env-dev",
      "name": "Desarrollo",
      "variables": [
        { "uid": "var-baseurl", "key": "baseUrl", "value": "https://jsonplaceholder.typicode.com", "enabled": true },
        { "uid": "var-apikey", "key": "apiKey", "value": "dev-key-123", "enabled": true }
      ]
    },
    {
      "uid": "env-prod",
      "name": "Producción",
      "variables": [
        { "uid": "var-prod-baseurl", "key": "baseUrl", "value": "https://api.example.com", "enabled": true },
        { "uid": "var-prod-apikey", "key": "apiKey", "value": "prod-key-999", "enabled": true }
      ]
    }
  ],
  "activeEnvironment": "Desarrollo",
  "items": [
    {
      "uid": "folder-users",
      "type": "folder",
      "name": "Usuarios",
      "seq": 1,
      "items": [
        {
          "uid": "req-list-users",
          "type": "http-request",
          "name": "Listar usuarios",
          "seq": 1,
          "request": {
            "method": "GET",
            "url": "{{baseUrl}}/users",
            "params": [
              { "uid": "param-page", "key": "page", "value": "1", "enabled": true },
              { "uid": "param-limit", "key": "limit", "value": "10", "enabled": true }
            ],
            "headers": [
              { "uid": "hdr-json", "key": "Accept", "value": "application/json", "enabled": true }
            ],
            "body": { "mode": "none" },
            "assertions": [
              { "uid": "test-status", "name": "Respuesta 200", "value": "expect(res.status).toBe(200);", "enabled": true },
              { "uid": "test-array", "name": "Devuelve un array", "value": "expect(res.body).toHaveProperty('length');", "enabled": true }
            ]
          }
        },
        {
          "uid": "req-get-user",
          "type": "http-request",
          "name": "Obtener usuario por id",
          "seq": 2,
          "request": {
            "method": "GET",
            "url": "{{baseUrl}}/users/1",
            "params": [],
            "headers": [],
            "body": { "mode": "none" },
            "auth": {
              "mode": "apikey",
              "apikey": { "key": "X-API-Key", "value": "{{apiKey}}", "addTo": "header" }
            }
          }
        },
        {
          "uid": "req-create-user",
          "type": "http-request",
          "name": "Crear usuario",
          "seq": 3,
          "request": {
            "method": "POST",
            "url": "{{baseUrl}}/users",
            "params": [],
            "headers": [
              { "uid": "hdr-ct", "key": "Content-Type", "value": "application/json", "enabled": true }
            ],
            "body": {
              "mode": "json",
              "json": "{\n  \"name\": \"{{$randomFullName}}\",\n  \"username\": \"usuario_{{ $randomInt }}\",\n  \"email\": \"usuario@example.com\"\n}"
            }
          }
        }
      ]
    },
    {
      "uid": "folder-todos",
      "type": "folder",
      "name": "Todos",
      "seq": 2,
      "items": [
        {
          "uid": "req-todos",
          "type": "http-request",
          "name": "Listar todos",
          "seq": 1,
          "request": {
            "method": "GET",
            "url": "{{baseUrl}}/todos",
            "params": [],
            "headers": [],
            "body": { "mode": "none" }
          }
        }
      ]
    },
    {
      "uid": "req-graphql",
      "type": "http-request",
      "name": "Consulta GraphQL",
      "seq": 3,
      "request": {
        "method": "POST",
        "url": "https://countries.trevorblades.com/",
        "params": [],
        "headers": [
          { "uid": "hdr-gq", "key": "Content-Type", "value": "application/json", "enabled": true }
        ],
        "body": {
          "mode": "graphql",
          "graphql": {
            "query": "query {\n  country(code: \"CO\") {\n    name\n    capital\n    currency\n  }\n}",
            "variables": "{}"
          }
        }
      }
    }
  ]
}
```

### Pasos para importar el ejemplo

1. Guarda el JSON anterior como `ejemplo.requestlab.json` en cualquier carpeta.
2. En RequestLab (barra lateral) haz clic en **Import**.
3. Selecciona formato **Postman** (el conversor de Postman acepta la estructura nativa, aunque también puedes elegir el que corresponda).
4. Elige el archivo con **Browse**.
5. Selecciona dónde guardarlo (o deja el *Default storage location*).
6. Pulsa **Import** → la colección "API de Ejemplo" aparecerá en la barra lateral.

> **Recomendación:** para que la extensión la detecte automáticamente al inicio, guárdala dentro de la carpeta `.requestlab/` del workspace (o en la ruta de `requestlab.storagePath`).

---

## 11. Reglas de normalización (campos que se completan solos)

Al cargar/importar, RequestLab normaliza el documento:

- Si falta `format` o `version`, se ignorará el archivo (no es una colección RequestLab).
- Si falta `uid` en la colección, ítems, headers, params o variables, se generan automáticamente (no es necesario que los generes tú, pero es buena práctica incluir `uid` estables si quieres conservar referencias).
- Si falta `environments`, se crea un entorno `default` vacío.
- Si falta `request.body`, se asume `{ "mode": "none" }`.
- Si faltan `request.headers` o `request.params`, se asume `[]`.

Esto significa que puedes escribir archivos **mínimos** y aun así funcionarán, pero un JSON completo como el de la sección 10 es la mejor práctica.
