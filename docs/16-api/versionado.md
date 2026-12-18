# APIs de Versionado

## POST /api/v1/documentos/:documentoId/archivos/:archivoId/agregar-version

Agrega un archivo existente como nueva versión de un documento lógico.

### Request

```json
{
  "tipoVersion": "escaneado",
  "observacion": "Archivo duplicado agregado como versión",
  "marcarComoActual": true
}
```

### Reglas

- Mueve o vincula el archivo al documento lógico destino.
- Actualiza versión.
- Si `marcarComoActual = true`, desmarca versiones anteriores.
- Actualiza OCR como `confirmado_como_version` si aplica.

## GET /api/v1/documentos/:id/archivos

Consulta historial de versiones de un documento lógico.

### Response conceptual

```json
{
  "success": true,
  "data": [
    {
      "id": 3817,
      "documentoId": 3756,
      "tipoVersion": "original",
      "version": 1,
      "esVersionActual": false
    },
    {
      "id": 3820,
      "documentoId": 3756,
      "tipoVersion": "escaneado",
      "version": 3,
      "esVersionActual": true
    }
  ]
}
```


## PERFORMANCE — candidata durable y recuperación — 18/12/2026

Contrato SOURCE del incremento PERFORMANCE; su publicación y despliegue no se presumen por esta documentación. Complementa las operaciones anteriores sin cambiar la autoridad de agregar-version. [Contrato de release](../31-governance/RELEASE_MANIFEST.md#pre_release_contract_r1--performance--18122026).

### POST /api/v1/documentos/:documentoId/archivos/subir-version

Multipart autenticado: carga nueva con file (o archivo según Gateway) y operationId UUID obligatorio, persistido por el cliente antes del primer envío. El backend deriva actor/workspace/empresa/cliente del contexto autorizado, no de autoridad suministrada en el body. Omisión o UUID inválido produce VERSION_OPERATION_ID_REQUIRED. No versionar NI.

La reserva durable se registra en carga_operaciones existente bajo el consumidor VERSION_CANDIDATA, antes del PUT; no requiere migración. Contenido, fingerprint, identidad contextual, CAS y verificación independiente protegen la candidata. La respuesta satisfactoria identifica operationId y archivoId; no confirma una nueva versión por sí misma.

Recuperación: misma ruta multipart con operationId y recuperar=true, sin otro archivo cuando el estado lo permite. No genera otra intención ni adopta objetos por hash. Si devuelve VERSION_OPERATION_REQUIRES_ORIGINAL_CONTENT, seleccionar explícitamente el contenido original y continuar la misma operación; el cliente no rota el UUID. Conflictos de fingerprint/contexto, resultado incompatible o físico incierto son fail-closed: no crear otra identidad ni repetir PUT automáticamente para eludirlos. Recuperar una candidata ya confirmada puede informar candidataConfirmada=true; consultar historial, no reconfirmar.

### GET /api/v1/documentos/:id/archivos?operacionesVersion=true

Consulta opt-in de operaciones del documento para el actor/workspace y empresa/cliente autorizados. Gateway exige documentos.subir además de acceso al documento y propaga el contexto auditado. El payload data contiene operacionesVersion con operationId, nombre, estado, phase y archivoId nullable. No es el listado ordinario de versiones ni una enumeración de otras identidades. La consulta sin parámetro conserva el historial existente.

### Confirmación y fronteras

POST /api/v1/documentos/:documentoId/archivos/:archivoId/agregar-version sigue siendo la confirmación explícita; preserva CAS, versión actual, historial, custodia y obligaciones P3/P4/P5 aplicables. No interpretar éxito de upload/recuperación como confirmación. Ante timeout o resultado incierto, consultar la misma operación/historial antes de otra acción; no confirmar otra vez ciegamente.

El recuperador focal de versiones aceptadas validado en G2 es interno y no incorpora una API pública adicional. No usar estas rutas para levantar HOLD de887 o Case E, adoptar históricos sin identidad prePUT ni activar DELETE. La instrumentación DEV no modifica el contrato público ni autoriza producción. Verificación de salud no sustituye smoke y aceptación PO.
