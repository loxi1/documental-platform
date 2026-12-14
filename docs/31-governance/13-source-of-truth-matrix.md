# Source of Truth Matrix

## Propósito

Definir una fuente oficial por tema para evitar contradicciones.

| Tema | Source of Truth | Owner | Documentos relacionados |
|---|---|---|---|
| Workspace | `11-adr/ADR-001-workspace.md` | Chief Architect | `02-arquitectura/03-workspace.md`, `08-seguridad/01-workspace.md` |
| Documento lógico | `11-adr/ADR-002-documento-logico.md` | Domain Architect | `17-domain/documentos.md`, `motor-documental/documento-logico-vs-archivo-fisico.md` |
| Versionado | `11-adr/ADR-003-versionado.md` | Domain Architect | `motor-documental/flujo-versionado.md`, `17-domain/versionado.md` |
| Factura ancla | `11-adr/ADR-004-factura-periodo.md` | Domain Architect | `17-domain/facturas.md`, `17-domain/revision-contable.md` |
| UI Foundation | `03-producto/02-ui-foundation.md` | Product Architect | `24-product-architecture/`, `25-design-tokens/` |
| Componentes reutilizables | `03-producto/06-componentes-reutilizables.md` | Product Architect | `42-component-catalog/` |
| Motor Documental | `motor-documental/Motor-Documental-Architecture.md` | Domain Architect | `04-backend/02-document-engine.md` |
| API REST | `16-api/README.md` | Domain Architect | `28-api-cookbook/` |
| Data Dictionary | `27-data-dictionary/README.md` | Domain Architect | `06-database/` |
| Infraestructura | `07-infraestructura/01-despliegue.md` | Chief Architect | `29-operations-manual/` |
| Ciclo SOURCE, gates, evidencia y continuidad | [Estándar R1](../23-standards/11-source-development-and-release.md) (Approved; aprobación PO, ratificación MI e integración SOURCE confirmadas) | Product Architect | [Git](../23-standards/07-git.md), [release](07-release-process.md), [operaciones](../29-operations-manual/README.md) |
| Runbooks | `18-runbooks/README.md` | Chief Architect | `29-operations-manual/` |

## Regla

Si un tema no aparece en esta matriz, todavía no tiene Source of Truth oficial.


## Adenda propuesta — 14/12/2026 — OC/OS–Guía N:M post-deploy

La matriz general conserva sus owners y fuentes oficiales. Para **OC/OS–Guía N:M nativo**, el alcance del dominio queda complementado por [documentos](../17-domain/documentos.md) y [versionado](../17-domain/versionado.md); SQL0030–0036 y resolutores SOURCE materializan el contrato técnico. El [RELEASE_MANIFEST](RELEASE_MANIFEST.md) mantiene la única identidad canónica de publicación/despliegue, con evidencia fechada y aceptación separada.

La Factura sigue como autoridad del periodo de la distribución contable; esto no convierte el maestro de recepción sin periodo ni SIN_FACTURA en una dependencia de Factura arbitraria. No se cambia ADR ni autoridad funcional mediante esta nota.
