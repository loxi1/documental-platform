# Documentos

## Qué representa

Un documento es una evidencia formal de negocio: OC, factura, guía, nota ingreso, pago, detracción, etc.

## Tipos oficiales

- `OC`
- `OS`
- `FACTURA`
- `GUIA_REMISION`
- `NOTA_INGRESO`
- `PAGO_TRANSFERENCIA`
- `PAGO_DETRACCION`
- `RECIBO_HONORARIO`
- `OTRO`

## Relaciones con expediente

Tipos de relación aprobados:

- `principal_oc`
- `principal_os`
- `principal_factura`
- `adjunto_factura`
- `adjunto_guia`
- `adjunto_nota_ingreso`
- `adjunto_transferencia`
- `adjunto_detraccion`
- `adjunto_recibo_honorario`
- `adjunto_otro`

## Documento principal

Solo puede existir un principal activo por expediente:

- OC principal, o
- OS principal, o
- Factura directa principal.

## Documento contable ancla

La factura confirmada es el ancla del período contable, aunque no sea principal.

## Referencias

### Arquitectura

- 02-arquitectura/04-motor-documental.md

### ADR

- ADR-002 Documento Lógico

### Backend

- 04-backend/02-document-engine.md

### API

- 16-api/documentos.md

### Business Flow

- 26-business-flows/02-carga-documento.md

### Data Dictionary

- 27-data-dictionary/01-documentos.documentos.md


## Adenda propuesta — 14/12/2026 — OC/OS–Guía N:M post-deploy

Para documentos nativos el contrato se identifica por `nm_contrato` persistido, no por el nombre original ni por una bandera libre del cliente. OC/OS y recepciones tienen maestro versionado donde corresponde; Guía compartida conserva un único maestro documental y varias distribuciones contables justificadas. La NI se vincula a su Guía mediante relación canónica y no admite versiones. La recepción SIN_FACTURA conserva identidad propia sin inventar una Factura organizadora.

Rutas maestras: `documentos/OC_OS/EMPRESA/...` y `documentos/RECEPCIONES/EMPRESA/...`, sin periodo contable (NULL). Distribución contable: `documentos/AAAA/MM/EMPRESA/...`, periodo derivado de la Factura y justificaciones del grupo; no recalcular el periodo maestro eligiendo una Factura arbitraria. Los literales exactos de nomenclatura y contratos siguen en SQL0030–0036 congelados y resolutores SOURCE; esta adenda no crea patrones nuevos.

Reutilización: carga_operaciones/P3, reclamación, reserva durable, materialización antes del commit final, CAS, relación Guía–NI/consumo y planificación durables, ejecución NAS institucional postcommit. Disponibilidad NAS, finalización de trabajo y autorización DELETE son dimensiones separadas. Permanencia de propiedad física y evidencia aditiva no se omiten para recuperar un conflicto. TEMP/OCR y flujos legacy legítimos se preservan.

Esta precisión limita las generalizaciones legacy anteriores para el contrato nativo aprobado; no modifica reglas históricas de otros orígenes ni autoriza regularización física. Grupos de Factura y recepción, maestro y distribuciones son dimensiones distintas. [Release y evidencia](../31-governance/RELEASE_MANIFEST.md).
