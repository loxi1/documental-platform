# Continuidad integrada R6 — favicon

Mandato: `BBTI_MSE34_NM_FINAL_FUNCTIONAL_CONTINUATION_R1`. G4 continúa pendiente. La instrucción posterior del PO prioriza favicon y custodia; MSE3.4/PO asumen validaciones funcionales y operaciones Git.

SOURCE: `/home/loxi1/projects/apps/documental-platform`, rama `fix/nm-integrated-corrective-r1`, HEAD `9870287edb244fc30e699c0cbb70c84a43c2495b`.

## Corrección y evidencia

El directorio efectivo es `apps/web-admin/src/app`. Su `favicon.ico` predeterminado generaba automáticamente metadata de icono; actualizar únicamente `public/favicon.ico` no sustituía ese archivo de App Router. El recurso anterior tenía SHA256 `2b8ad2d33455a8f736fc3a8ebf8f0bdea8848ad4c0db48a2833bd0f9cd775932`. La causa fue corroborada por MSE3.4/PO. Al continuar, la sustitución mínima ya estaba presente en el working tree: no se sobrescribió nuevamente.

`src/app/favicon.ico` y `public/favicon.ico` coinciden ahora exactamente: SHA256 `8f747692e4c46623a1794a8e57e14e3c7f00a21f9adbb507a459ee6ce68bcad7`, 14135 bytes. Los cuatro assets públicos institucionales se preservan, sin nuevo logo ni restauración automática. El commit gráfico `54de1dcd8e9b7b94b62e7439ae817aef2f7d158b` es antecesor de HEAD; no se observan cambios Git nuevos en esos assets públicos.

Verificación HTTP local: `/login` responde 200 y anuncia `/favicon.ico?favicon.418v9wahqlich.ico`. GET de esa URL exacta responde 200, `image/x-icon`, 14135 bytes y el SHA256 institucional anterior. El parámetro generado y `sizes=256x256` permanecen en el HTML observado; no se interpretan como prueba de bytes antiguos. `/icon.svg` responde 200 con SHA256 `72c4faee959a8e5d86f82f763ac4fe12edb63f9192bf00f23fae1649b1ae001b`.

No se reiniciaron servicios ni se borró `.next`. No hace falta modificar layout ni Helmet. La aceptación visual de la pestaña queda a cargo del PO. Build nuevo no ejecutado: sólo sustitución de asset y documentación, priorizando la instrucción PO; build de release posterior corresponde a MSE3.4/PO.

## Continuidad funcional y operativa

- 828: recuperación, postcheck y aceptación PO CLOSED_PASS. 835: TECHNICAL_PASS; aceptación funcional explícita pendiente. Secuencia real 835→828 preservada. No repetir recuperación ni modificar reservas187/194.
- Preparación pendiente de aceptación: versión ordinaria nueva de Factura; rechazo de Guía sin serie/número/emisión/RUC; modal NI con contexto de Guía persistido. MSE3.4/PO autorizan y ejecutan las operaciones correspondientes. No crear testigos por esta actuación.
- Mantener DELETE documental DEV false/false; CSV independiente. Sin migraciones ni producción.
- Preservar observaciones828: 45.904s desde marca transaccional hasta HTTP; 38.011s desde intención P5; CLAIM NAS 8ms después de HTTP y primera verificación 1.242s después del CLAIM. No son mediciones de inicio de request o COMMIT. Causa interna anterior a HTTP no acreditada; sin optimización ni ASYNC_QUEUE.
- Respuesta HTTP conserva storage_key técnico anterior; DB y custodia física tienen la ruta semántica correcta. Observación pendiente, sin corrección adicional autorizada aquí.

La custodia previa permanece en el expediente `mse34/nm-integrated-corrective-implementation-r1-20261214T153053Z`, incluyendo continuation-r5 y recovery828. No reemplazar recibos históricos. Manuales R3: no modificados por esta corrección de asset; cualquier cierre editorial posterior debe conservar este alcance y no declarar aceptación G4 completa.

Inventario: doce archivos del incremento N:M previo, más el favicon App Router y esta nota. RELEASE_MANIFEST pertenece ya a los doce anteriores. No commit, push, cambio de índice ni acceso a stashes.

## Adenda posterior — cierre documental integrado

PO respondió «PASS» durante la actuación BBTI_MSE34_INTEGRATED_DOCUMENTARY_CLOSURE_R1 a la consulta conjunta por aceptación835 (V2/V1/visor/descarga), favicon visual y nueva FacturaV2 preventiva. Se supera el pendiente PO de835/favicon anterior. El nuevo caso preventivo no aporta identificadores ni postcheck técnico: se preserva ese límite. El texto anterior conserva su valor histórico. Estado integrado y custodia en LEGADO_INTEGRAL_CONTINUIDAD_MSE34_BBTI_2026-12-15_R1.md; no se ejecutaron nuevas operaciones ni se declara G4 cerrado.
