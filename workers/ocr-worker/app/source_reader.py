"""OCR v2: bounded pull over the worker's existing Core NATS connection.

No SDK credentials, SMB, HTTP callback, or shared filesystem. No fallback to v1.
"""
import asyncio
import base64
import hashlib
import json
import os
import re
import shutil
import stat
import tempfile
import time
from contextlib import asynccontextmanager
from pathlib import Path


class SourceReadError(Exception):
    pass


class SourceReader:
    MAX_BYTES = 20 * 1024 * 1024
    MAX_SESSIONS = 4
    CHUNK_BYTES = 32 * 1024
    TTL_SECONDS = 120

    def __init__(self, nc, namespace: str, spool_root: str):
        self.nc = nc  # Deliberately supplied; never creates a connection.
        self.namespace = namespace
        self.root = Path(spool_root)
        self.active = 0
        self._attempts = set()

    def preflight(self):
        try:
            info = self.root.lstat()
            if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
                raise SourceReadError("OCR_SOURCE_SPOOL_NOT_PRIVATE")
            # Names only: never inspect or remove foreign directory contents or adopt an old attempt.
            with os.scandir(self.root) as entries:
                if any(e.name.startswith("ocr-attempt-") and e.name not in self._attempts for e in entries):
                    raise SourceReadError("OCR_WORKER_SPOOL_HOUSEKEEPING_REQUIRED")
        except OSError:
            raise SourceReadError("OCR_SOURCE_SPOOL_NOT_PRIVATE") from None

    def limit(self):
        value = self.nc.max_payload
        if not isinstance(value, int) or value < 2048:
            raise SourceReadError("OCR_NATS_LIMIT_NOT_ACCREDITED")
        return value

    async def request(self, subject, body, timeout=40):
        wire = json.dumps(body, separators=(",", ":")).encode()
        if len(wire) > self.limit():
            raise SourceReadError("OCR_NATS_FRAME_LIMIT")
        msg = await self.nc.request(subject, wire, timeout=timeout)
        # Source protocol uses no headers; unknown headers are rejected, not ignored in accounting.
        if getattr(msg, "headers", None) or len(msg.data) > min(self.limit(), self.CHUNK_BYTES * 4 // 3 + 4096):
            raise SourceReadError("OCR_NATS_FRAME_LIMIT")
        result = json.loads(msg.data)
        if not isinstance(result, dict) or result.get("ok") is not True:
            raise SourceReadError("OCR_SOURCE_REAUTHORIZATION_OR_RETRY_REQUIRED")
        return result

    @asynccontextmanager
    async def read(self, ref):
        if not re.fullmatch(re.escape(self.namespace) + r"\.source\.[a-f0-9]{32}", ref.issuer):
            raise SourceReadError("OCR_SOURCE_ENVIRONMENT_DENIED")
        if self.active >= self.MAX_SESSIONS:
            raise SourceReadError("OCR_SOURCE_BUSY")
        self.limit()
        self.preflight()
        self.active += 1
        directory = None
        handle = None
        deadline = time.monotonic() + self.TTL_SECONDS
        try:
            manifest = await self.request(ref.issuer + ".open", {"capability": ref.capability})
            size, expected = manifest.get("bytes"), manifest.get("sha256")
            name, handle = manifest.get("filename"), manifest.get("handle")
            chunk_size = manifest.get("chunkBytes")
            if (manifest.get("kind") != ref.kind or manifest.get("proof") != ref.proof.model_dump()
                    or size != ref.proof.bytes or expected != ref.proof.sha256
                    or manifest.get("protocolVersion") != 2 or type(size) is not int or not 0 < size <= self.MAX_BYTES
                    or not isinstance(expected, str) or not re.fullmatch(r"[a-f0-9]{64}", expected)
                    or not isinstance(name, str) or name in (".", "..") or len(name) > 160
                    or "/" in name or "\\" in name or not re.search(r"\.(pdf|txt)$", name, re.I)
                    or not isinstance(handle, str) or not re.fullmatch(r"[A-Za-z0-9_-]{32}", handle)
                    or type(chunk_size) is not int or not 0 < chunk_size <= self.CHUNK_BYTES
                    or manifest.get("byteSourceUsed") not in ("nas", "r2", "local")):
                raise SourceReadError("OCR_SOURCE_MANIFEST_INVALID")
            chunk_size = min(chunk_size, ((self.limit() - 1024) // 4) * 3)
            directory = Path(tempfile.mkdtemp(prefix="ocr-attempt-", dir=self.root))
            self._attempts.add(directory.name)
            path = directory / name
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
            digest, offset = hashlib.sha256(), 0
            with os.fdopen(fd, "wb") as stream:
                while offset < size:
                    if time.monotonic() >= deadline:
                        raise SourceReadError("OCR_SOURCE_EXPIRED")
                    block = await self.request(ref.issuer + ".read", {"capability": ref.capability,
                        "handle": handle, "offset": offset, "maxBytes": chunk_size})
                    if block.get("offset") != offset or not isinstance(block.get("data"), str):
                        raise SourceReadError("OCR_SOURCE_OFFSET")
                    if len(block["data"]) > 4 * ((chunk_size + 2) // 3):
                        raise SourceReadError("OCR_SOURCE_INTEGRITY")
                    data = base64.b64decode(block["data"], validate=True)
                    if not data or len(data) > chunk_size or offset + len(data) > size:
                        raise SourceReadError("OCR_SOURCE_INTEGRITY")
                    stream.write(data)
                    digest.update(data)
                    offset += len(data)
                    if block.get("eof") is not (offset == size):
                        raise SourceReadError("OCR_SOURCE_INTEGRITY")
            if offset != size or digest.hexdigest() != expected:
                raise SourceReadError("OCR_SOURCE_INTEGRITY")
            if time.monotonic() >= deadline:
                raise SourceReadError("OCR_SOURCE_EXPIRED")
            # CLOSE proves complete verified consumption, not completion of expensive extraction.
            await self.request(ref.issuer + ".close", {"capability": ref.capability, "handle": handle})
            handle = None
            if time.monotonic() >= deadline:
                raise SourceReadError("OCR_SOURCE_EXPIRED")
            yield path, manifest["byteSourceUsed"]
        except Exception:
            # No JSON/Pydantic/SDK exception containing a locator or capability may escape.
            raise SourceReadError("OCR_SOURCE_READ_FAILED") from None
        finally:
            try:
                if handle is not None:
                    try:
                        await self.request(ref.issuer + ".close", {"capability": ref.capability, "abort": True}, timeout=2)
                    except Exception:
                        pass  # Server TTL/producer finally still own cleanup; no success is claimed.
                if directory is not None:
                    shutil.rmtree(directory)  # Only this attempt's private directory.
            except OSError:
                raise SourceReadError("OCR_SOURCE_CLEANUP_FAILED") from None
            finally:
                if directory is not None:
                    self._attempts.discard(directory.name)
                self.active -= 1
