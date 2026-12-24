import asyncio
import json
from rich.console import Console
from nats.aio.client import Client as NATS
from pydantic import ValidationError

from app.config import settings
from app.schemas import OcrProcesarArchivoPayload
from app.processor import process_file
from app.source_reader import SourceReader

console = Console()


async def main():
    nc = NATS()

    await nc.connect(servers=[settings.nats_url])

    console.log(f"[cyan]{settings.app_name} conectado a NATS[/cyan]")
    console.log(f"[yellow]Escuchando subject: {settings.ocr_request_subject}[/yellow]")

    reader = None
    if settings.ocr_source_mode in ("dual", "strict"):
        if not settings.ocr_source_spool_root:
            raise RuntimeError("OCR_SOURCE_SPOOL_CONFIG_REQUIRED")
        reader = SourceReader(nc, settings.ocr_request_subject, settings.ocr_source_spool_root)
        reader.preflight()

    async def handler(msg):
        try:
            raw = json.loads(msg.data.decode())

            if isinstance(raw, dict) and "data" in raw:
                raw = raw["data"]

            payload = OcrProcesarArchivoPayload(**raw)
            if settings.ocr_source_mode == "strict" and payload.protocolVersion != 2:
                result = {"ok": False, "error": "OCR_NEEDS_REAUTHORIZATION"}
            elif payload.protocolVersion == 2 and reader is None:
                result = {"ok": False, "error": "OCR_V2_NOT_ENABLED"}
            else:
                console.log(json.dumps({"archivoId": payload.archivoId, "protocolVersion": payload.protocolVersion,
                    "subject": msg.subject}), markup=False)
                result = await process_file(payload, reader)

            if payload.protocolVersion == 2 and len(json.dumps(result).encode()) > nc.max_payload:
                result = {"ok": False, "error": "OCR_RESULT_FRAME_LIMIT"}

            if result.get("ok"):
                await nc.publish(
                    settings.ocr_classified_subject,
                    json.dumps(result).encode(),
                )

            if msg.reply:
                await nc.publish(msg.reply, json.dumps(result).encode())

        except ValidationError as e:
            error = {
                "ok": False,
                "error": "Payload inválido",
                "details": "OCR_PAYLOAD_INVALID",
            }

            if msg.reply:
                await nc.publish(msg.reply, json.dumps(error).encode())

        except Exception as e:
            error = {
                "ok": False,
                "error": "OCR_PROCESSING_FAILED",
            }

            if msg.reply:
                await nc.publish(msg.reply, json.dumps(error).encode())

    await nc.subscribe(settings.ocr_request_subject, cb=handler)

    while True:
        await asyncio.sleep(1)


if __name__ == "__main__":
    asyncio.run(main())
