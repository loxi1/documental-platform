# Versionado

## Qué representa

Capacidad de conservar múltiples archivos para un mismo documento lógico.

## Reglas

- No sobrescribir archivo físico.
- Mantener historial.
- Solo una versión actual.
- Permitir agregar versión por duplicado.

## Casos

- Guía cargada en Compras y luego escaneada en Almacén.
- Factura reemplazada por versión legible.
- Pago subido nuevamente con mejor calidad.

## Acciones

- Ver actual.
- Ver historial.
- Agregar versión.
- Marcar versión actual.


## Adenda propuesta — 14/12/2026 — OC/OS–Guía N:M post-deploy

En el contrato nativo N:M se conserva una versión actual por documento maestro. La Guía compartida entre Facturas/periodos no crea versiones por asociación: el contador usa archivos del maestro; las distribuciones se planifican sobre sus vínculos efectivos. OC/OS y Guía mantienen sus controles de candidata única, CAS y promoción. **La NI no admite versiones**; la acción genérica de agregar versión de las reglas previas no le aplica. No se elige una Factura para resolver el maestro ni se omite confirmación antes de responder éxito.

Detalles y observaciones de latencia aceptadas: [manifiesto](../31-governance/RELEASE_MANIFEST.md). Esta adenda no declara resueltosO01/O02 ni introduce ejecución asíncrona nueva.
