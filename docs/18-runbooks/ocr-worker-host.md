# OCR Worker en Host

## Decisión oficial

El OCR Worker corre nativamente en Ubuntu con Python venv + systemd.

No se usa Docker para OCR en producción.

## Instalar

```bash
bash deployment/scripts/install-ocr-host.sh
```

## Iniciar

```bash
sudo systemctl start documental-ocr-worker
sudo systemctl status documental-ocr-worker
```

## Logs

```bash
sudo journalctl -u documental-ocr-worker -f
```

## NATS

NATS corre en Docker pero expone localhost:

```text
127.0.0.1:4222
```

El OCR usa:

```text
OCR_NATS_URL=nats://localhost:4222
```

## OCR V2 GAP01/GAP02 — implementación SOURCE pendiente de activación

Contrato técnico: [fuente efectiva OCR V2](../16-api/ocr-effective-source-v2.md). Se conserva el worker host y su conexión Core NATS. No montar NAS ni incorporar SMB/secretos NAS en Python. Los valores por defecto mantienen legacy; esta edición no activa V2 ni autoriza reinicios.

La futura activación coordinada requiere worker dual → backend V2 → worker strict, subjects OCR por entorno concordantes y un único subscriber OCR por subject. Acreditar permisos NATS, INFO.max_payload de ambos clientes y capacidad/permisos de dos spools privados independientes. El backend necesita las utilidades existentes smbclient/mkfifo/cat para el lector NAS acotado; una prueba con streams/FIFO sintéticos no acredita su funcionamiento contra NAS real. No modificar imágenes, servicios ni configuración operativa sólo para ejecutar esa comprobación.

Modo strict devuelve OCR_NEEDS_REAUTHORIZATION para mensajes v1: reautorizar FILE sobre el mismo ID, sin nueva carga/versión; TEMP PROCESSING conserva su contrato y no se repara automáticamente. Un reinicio invalida handles anteriores. Restos de spool backend requieren comprobación de ownership y quiescencia antes de housekeeping; nunca borrar rutas institucionales ni adoptar una sesión antigua. No retirar soporte V2 después de DELETE R2 sin acreditar compatibilidad.

Los logs y errores del worker omiten localizadores, paths, capabilities y valores de validación. El resultado V2 conserva nombre saneado y byteSourceUsed, con paths/key privados NULL. Los derivados OCR del intento se limpian en su directorio privado. No se acredita con esto un límite global de CPU/RAM/temporales del extractor, aceptación física ni habilitación DELETE de OC/OS o recepciones.

### Correcciones focales de transferencia y presupuesto — sin ejecutar

V2 cierra la sesión de bytes después del hash/tamaño del spool worker y **antes** del OCR. TTL fuente120s; presupuesto total transferencia + fallback configurado +30s (330s con fallback180). La configuración backend y worker debe ser concordante; el payload incluye el presupuesto del fallback y se rechaza una configuración insuficiente. Se conserva `accept` como autorización final para persistir resultados, y no se aplica el nuevo timeout a FILE legacy.

El preflight worker bloquea inicio/uso ante `ocr-attempt-*` residuales no registrados como activos en su instancia. No sigue symlinks, no inspecciona directorios ajenos y no adopta/elimina restos. Para housekeeping futuro: comprobar raíz/entorno/UID/modo, propietario e identidad/quiescencia del intento; conservar evidencia y requerir autorización operativa antes de retirar sólo lo acreditado. Si el estado es incierto, detener; no utilizar una limpieza masiva. Ningún reinicio o housekeeping fue ejecutado por estas correcciones SOURCE.

Observación pendiente de adjudicación: Gateway mantiene55s en tmpRequest. Los330s V2 cubren backend/worker, no garantizan espera HTTP TEMP completa. No modificar ese límite ni activar el flujo como compatible end-to-end por esta actuación SOURCE. La frontera está expresamente fuera de las correcciones autorizadas.


## Adenda rectora postdeploy — 24/12/2026 — E38-E

Instalación coordinada DUAL acreditada por retornos E31–E33; unidad activa y subscriber único. V2 OFF. No repetir instalación, reinicio ni housekeeping para cierre documental.
Consultar `docs/31-governance/RELEASE_MANIFEST.md`, adenda postdeploy del 24/12/2026, como fuente única de identidades. Esta actualización no autoriza ejecución ni cambios runtime.
