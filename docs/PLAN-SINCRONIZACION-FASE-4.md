# Plan: Sincronización de biblioteca personal (Fase 4)

## 1. Objetivo

Permitir que **favoritos, progreso e historial** se compartan de forma opcional entre dispositivos y navegadores, sin perder el comportamiento actual:

- Sin sincronización activada, todo sigue siendo local y privado por navegador.
- Con sincronización activada, el usuario puede vincular otro dispositivo y continuar donde lo dejó.
- La biblioteca sigue funcionando sin conexión y se reconcilia cuando vuelve la red.

## 2. Principios de diseño

- **Opt-in**: nada se sube al backend hasta que el usuario active la sincronización.
- **Local-first**: `localStorage` sigue siendo la fuente inmediata para la UI; la red nunca bloquea la reproducción.
- **Sin cuenta obligatoria en el MVP**: se usa un código de vinculación anónimo.
- **Idempotente y convergente**: repetir una sincronización no duplica datos.
- **Privacidad por defecto**: solo se sincroniza lo necesario, sobre HTTPS y con tokens revocables.
- **Compatibilidad**: no romper la estructura actual `cypher-library-v1`; migrarla mediante una capa de adaptación.

## 3. Alcance

### Incluido en el MVP

- **Favoritos**: añadir y quitar animes.
- **Continuar viendo**: anime, episodio, variante, tiempo actual, duración y fecha de actualización.
- **Historial**: últimos 30 episodios, con limpieza compartida.
- **Vinculación de dispositivos** mediante código.
- **Sincronización manual y automática** con cola offline.

> Nota de compatibilidad: la clave local actual de progreso puede mantenerse, pero la capa de sincronización debe normalizarla a `animeUrl::episodeUrl::variant` para que SUB y DUB no colisionen entre dispositivos. La migración se hace al construir la primera operación de sync.

### Fuera del MVP

- Listas colaborativas o públicas.
- Comentarios, puntuaciones o reseñas.
- Sincronización en tiempo real entre dispositivos.
- Perfiles sociales o seguimiento de otros usuarios.
- Múltiples bibliotecas por cuenta.

## 4. Identidad y vinculación

### Recomendado para el MVP: espacio de sincronización anónimo

1. El usuario pulsa **“Crear código de sincronización”** en Mi biblioteca.
2. El backend crea un `spaceId` y un `pairingCode` de un solo uso.
3. El dispositivo actual recibe un `deviceToken` de larga duración y lo guarda en `localStorage`.
4. En el segundo dispositivo, el usuario introduce el `pairingCode` y recibe su propio `deviceToken`.
5. El código deja de ser válido tras la vinculación o tras un tiempo corto.

El servidor guarda únicamente el **hash** de tokens y códigos, nunca el valor en claro.

### Evolución posterior: cuentas

Si más adelante se añaden cuentas, el `spaceId` puede asociarse a un usuario. La capa de sincronización no debería depender del método de autenticación:

```text
deviceToken / sesión / OAuth  ->  resolveSpace()  ->  sync engine
```

## 5. Modelo de datos backend

### `library_spaces`

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | UUID | Identificador del espacio |
| `created_at` | DATETIME | Creación |
| `last_seen_at` | DATETIME | Última sincronización |
| `revoked_at` | DATETIME NULL | Revocación global |
| `revision` | BIGINT | Cursor global del espacio |

### `library_devices`

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | UUID | Identificador del dispositivo |
| `space_id` | UUID | Espacio al que pertenece |
| `device_id` | TEXT | Identificador estable generado por el cliente |
| `label` | TEXT NULL | Nombre opcional (“Portátil”, “Móvil”) |
| `token_hash` | TEXT | Hash del token de este dispositivo |
| `created_at` | DATETIME | Vinculación |
| `last_seen_at` | DATETIME | Última sincronización |
| `revoked_at` | DATETIME NULL | Revocación individual |

Índice recomendado: `(space_id, device_id)`.

### `library_pairing_codes`

| Campo | Tipo | Descripción |
|---|---|---|
| `code_hash` | TEXT | Hash del código de vinculación |
| `space_id` | UUID | Espacio a vincular |
| `expires_at` | DATETIME | Caducidad |
| `used_at` | DATETIME NULL | Uso único |

Los códigos no usados expiran y se eliminan periódicamente.

### `library_items`

| Campo | Tipo | Descripción |
|---|---|---|
| `space_id` | UUID | Espacio |
| `entity` | TEXT | `favorite`, `progress`, `history` o `meta` |
| `item_key` | TEXT | Clave estable del elemento |
| `payload` | JSON/TEXT | Datos sincronizados |
| `updated_at` | BIGINT | Timestamp del cliente |
| `server_revision` | BIGINT | Cursor de la última modificación |
| `device_id` | TEXT | Dispositivo que originó el cambio |
| `deleted` | BOOLEAN | Tombstone de borrado |

Clave primaria: `(space_id, entity, item_key)`.

Índice recomendado: `(space_id, server_revision)`.

### Almacenamiento

- **MVP self-hosted**: SQLite mediante `better-sqlite3`, detrás de una interfaz de repositorio.
- **Producción con varias instancias**: PostgreSQL.
- Redis no debe usarse como almacenamiento principal; solo para rate limiting o caché.

## 6. API propuesta

Todas las rutas requieren HTTPS y un token de dispositivo:

```http
Authorization: Bearer <deviceToken>
```

> Dependencia recomendada: implementar la sincronización después del **Proxy BFF**. El token de sincronización no debe convivir con una API Key expuesta en el navegador. El BFF ya está implementado con sesión anónima `HttpOnly` y CSRF; la sincronización puede reutilizar esa sesión o emitir tokens de dispositivo propios sin cambiar el modelo de la SPA.

### Crear espacio

```http
POST /api/v1/library/spaces
```

Respuesta:

```json
{
  "success": true,
  "data": {
    "spaceId": "uuid",
    "pairingCode": "ABCD-EFGH-IJKL",
    "deviceToken": "token-largo",
    "expiresAt": "2026-12-04T12:00:00Z"
  }
}
```

### Vincular dispositivo

```http
POST /api/v1/library/spaces/link
Content-Type: application/json

{ "pairingCode": "ABCD-EFGH-IJKL" }
```

### Sincronizar

```http
POST /api/v1/library/sync
Content-Type: application/json

{
  "since": 42,
  "deviceId": "uuid-del-dispositivo",
  "operations": [
    {
      "entity": "progress",
      "key": "animeUrl::episodeUrl::SUB",
      "updatedAt": 1760000000000,
      "deleted": false,
      "data": {
        "animeUrl": "https://...",
        "animeTitle": "Fool Night",
        "episodeUrl": "https://...",
        "episodeNumber": "3",
        "variant": "SUB",
        "currentTime": 512,
        "duration": 1440
      }
    }
  ]
}
```

Respuesta:

```json
{
  "success": true,
  "data": {
    "cursor": 57,
    "changes": [],
    "conflicts": []
  }
}
```

- Un solo `POST /sync` hace push y pull en la misma petición para ahorrar rate limit.
- `since` es el último cursor conocido.
- Los cambios remotos se devuelven con `serverRevision`.
- Los conflictos se resuelven en servidor y/o cliente según la entidad.

### Rotar y revocar

```http
POST   /api/v1/library/spaces/pairing-code
DELETE /api/v1/library/spaces/devices/:deviceId
DELETE /api/v1/library/spaces
```

- `pairing-code` genera un código nuevo e invalida los códigos pendientes anteriores.
- `devices/:deviceId` revoca un dispositivo concreto.
- `DELETE /spaces` revoca el espacio completo y todos sus dispositivos.

## 7. Resolución de conflictos

Regla general: **last-write-wins por elemento** usando `updatedAt`; si empatan, `deviceId` como desempate determinista.

### Favoritos

- Gana la operación con `updatedAt` más reciente.
- Quitar un favorito genera un tombstone para que el borrado se propague.

### Progreso

- La clave incluye anime, episodio y variante.
- Gana el `updatedAt` más reciente.
- Si dos dispositivos actualizan el mismo episodio con menos de 60 segundos de diferencia, se conserva el `currentTime` mayor para no retroceder.
- Al superar el 95 % o terminar, se envía un tombstone de progreso.

### Historial

- Se combina por clave de episodio.
- Se conserva el `playedAt` más reciente.
- Se limita a los 30 más recientes en el cliente.
- “Limpiar historial” se sincroniza con un elemento `meta:historyClearedAt`; los dispositivos descartan las entradas anteriores a esa fecha.

### Tombstones

- Se conservan durante 90 días.
- Un job de limpieza elimina los antiguos.
- Sin tombstones, un dispositivo desconectado podría “resucitar” favoritos borrados.

## 8. Sincronización local-first en la SPA

### Capa de almacenamiento

Refactorizar `public/js/features/library.js` en dos piezas:

- `library-store.js`: lectura/escritura local, migración y utilidades puras.
- `library-sync.js`: cola, adaptador remoto, merge y estado de sincronización.

### Flujo

1. La UI lee siempre primero de `localStorage`.
2. Cada mutación local genera una operación en la cola.
3. La cola se persiste en `localStorage` (`cypher-library-sync-queue-v1`).
4. Se intenta vaciar la cola:
   - al iniciar la app,
   - al recuperar conexión,
   - al volver a la pestaña,
   - cada 30 segundos si hay cambios pendientes,
   - cada 5 minutos si no hay cambios.
5. Después del push se aplican los cambios remotos y se actualiza la UI.
6. Si falla la red, se mantiene el estado local y se reintenta con backoff exponencial.

### Estados de sincronización

- `disabled`: nunca se configuró.
- `idle`: todo sincronizado.
- `syncing`: petición en curso.
- `pending`: hay cambios locales sin subir.
- `offline`: sin conexión.
- `error`: fallo persistente.
- `revoked`: token inválido o espacio revocado.

## 9. Interfaz de usuario

Dentro de **Mi biblioteca**, añadir una sección “Sincronización”:

### Sin configurar

- Explicación breve: “Comparte tu lista y tu progreso entre dispositivos”.
- Botón **Crear código de sincronización**.

### Configurada

- Estado actual y última sincronización.
- Botón **Sincronizar ahora**.
- Botón **Vincular otro dispositivo**.
- Campo para introducir el código de vinculación.
- Botón **Desvincular este dispositivo**.
- Acción para **rotar el código** con confirmación.

### Reglas de UX

- El código se muestra una sola vez; se puede copiar.
- No bloquear la reproducción ni la navegación si la sincronización falla.
- Mostrar toasts discretos y un indicador visual de estado.
- Usar `aria-live` para anunciar cambios de estado.
- No mostrar URLs internas ni tokens en la interfaz.

## 10. Seguridad y privacidad

- Tokens de 256 bits y comparación en tiempo constante.
- Guardar solo hashes de tokens y códigos de vinculación.
- HTTPS obligatorio.
- Límite de tamaño por petición (por ejemplo, 256 KB).
- Rate limit específico por espacio, dispositivo e IP.
- Expiración de códigos de vinculación no usados.
- Revocación inmediata.
- Sin PII: la biblioteca contiene URLs, títulos y tiempos de reproducción.
- Job de retención para tombstones y espacios inactivos.

### Cifrado de extremo a extremo (opcional)

Se puede añadir una capa de cifrado AES-GCM derivando la clave del código de sincronización con PBKDF2 o Argon2:

- El servidor almacena blobs opacos.
- El cliente descifra y hace el merge.
- Ventaja: el backend no puede leer la biblioteca.
- Coste: el servidor no puede resolver conflictos; el cliente debe descargar los cambios necesarios y fusionarlos.

Recomendación: dejarlo como endurecimiento posterior al MVP, no como bloqueo inicial.

## 11. Subfases de implementación

| Subfase | Entregable | Dependencias |
|---|---|---|
| **S1** | Contrato de operaciones, esquema SQLite y funciones puras de merge con tests | Ninguna |
| **S2** | Endpoints de espacios y `/sync`, autenticación por token, rate limit y tests de API | S1, BFF/auth |
| **S3** | Adaptador local-first, cola offline y migración desde `cypher-library-v1` | S2 |
| **S4** | Panel de sincronización, vinculación, estados y toasts accesibles | S3 |
| **S5** | Pruebas E2E de dos dispositivos, revocación, limpieza y carga | S4 |
| **S6** | Cuentas opcionales o cifrado E2E, según decisión de producto | S5 |

## 12. Pruebas

### Unitarias

- Merge de favoritos: alta, baja y tombstone.
- Merge de progreso: mismo episodio, distinta variante, conflicto por tiempo.
- Merge de historial: duplicados, orden y límite de 30.
- Limpieza de historial con `historyClearedAt`.
- Migración de datos locales existentes.

### API

- Crear espacio, vincular, sincronizar y revocar.
- Token inválido o revocado devuelve `401`.
- Payload demasiado grande devuelve `413`.
- Rate limit devuelve `429`.
- Dos dispositivos convergen tras varias sincronizaciones.

### E2E

- Contexto de navegador A crea el código.
- Contexto B vincula el dispositivo.
- A guarda un favorito y B lo ve tras sincronizar.
- B guarda progreso y A lo ve.
- A limpia el historial y B lo refleja.
- B trabaja offline, vuelve la red y la cola se vacía.
- Revocar el espacio detiene la sincronización.

## 13. Criterios de aceptación

- Sin sincronización, el comportamiento actual no cambia y no se envía nada al backend.
- Activar la sincronización no bloquea la UI ni requiere recargar.
- Dos dispositivos vinculados convergen en favoritos, progreso e historial.
- Los borrados se propagan correctamente.
- La cola offline no pierde cambios al cerrar la pestaña.
- El historial no supera 30 entradas ni se duplica.
- Revocar un token detiene la sincronización en los demás dispositivos.
- Las pruebas unitarias, de API y E2E pasan en CI.
- La documentación de privacidad explica qué se sincroniza y cómo desactivarlo.

## 14. Decisiones abiertas

1. **Identidad**: código anónimo en el MVP y cuentas después, o cuentas desde el inicio.
2. **Cifrado**: servidor legible para simplificar conflictos, o cifrado E2E desde el principio.
3. **Base de datos**: SQLite para self-hosted o PostgreSQL desde el inicio.
4. **Frecuencia**: sincronización por lotes cada 30–60 segundos o eventos casi en tiempo real.
5. **Retención**: 90 días de tombstones y limpieza de espacios inactivos.
6. **Alcance**: sincronizar todo junto o permitir activar solo favoritos, solo progreso, etc.
7. **Historial**: si debe ser privado por dispositivo o compartido por defecto al vincular.

## 15. Riesgos

- **Conflictos silenciosos** si no se prueban bien las reglas de merge.
- **Crecimiento de la cola** si el usuario pasa mucho tiempo offline.
- **Abuso del endpoint** si no se limita por espacio e IP.
- **Pérdida de acceso** si el usuario borra el token y no tiene el código.
- **Complejidad operativa** al introducir base de datos y migraciones.
- **Expectativa de tiempo real**: el MVP será por lotes, no instantáneo.
