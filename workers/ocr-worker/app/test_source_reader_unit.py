"""Offline source protocol tests. No NATS server, institutional storage, or real OCR."""
import base64
import hashlib
import json
import os
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch
from pydantic import ValidationError
from app.source_reader import SourceReader, SourceReadError
from app.schemas import OcrProcesarArchivoPayload, OcrSourceRef

NAMESPACE = "test.ocr"
ISSUER = NAMESPACE + ".source." + "a" * 32
CONTENT = b"%PDF-synthetic-fixture\n" * 300
PROOF = dict(id=10001, documentoId=None, version=1, empresa="TEST", sha256=hashlib.sha256(CONTENT).hexdigest(), bytes=len(CONTENT), attemptId=None)
REF = OcrSourceRef(kind="FILE", issuer=ISSUER, capability="a" * 43, proof=PROOF)


class FakeConnection:
    max_payload = 4096

    def __init__(self):
        self.calls = []
        self.mutation = None
        self.provider = "nas"

    async def request(self, subject, wire, timeout):
        assert len(wire) <= self.max_payload
        body = json.loads(wire)
        self.calls.append((subject, body))
        if subject.endswith(".open"):
            result = dict(ok=True, protocolVersion=2, kind="FILE", proof=PROOF, handle="h" * 32, bytes=len(CONTENT),
                sha256=hashlib.sha256(CONTENT).hexdigest(), filename="original invoice.pdf",
                chunkBytes=1024, byteSourceUsed=self.provider)
        elif subject.endswith(".read"):
            offset = body["offset"]
            data = CONTENT[offset:offset + body["maxBytes"]]
            result = dict(ok=True, offset=offset, data=base64.b64encode(data).decode(), eof=offset + len(data) == len(CONTENT))
        else:
            result = dict(ok=True)
        if self.mutation:
            result = self.mutation(subject, result)
        data = json.dumps(result).encode()
        assert len(data) <= self.max_payload
        return types.SimpleNamespace(data=data, headers=None)


class SourceTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        os.chmod(self.root, 0o700)
        self.nc = FakeConnection()
        self.reader = SourceReader(self.nc, NAMESPACE, str(self.root))

    async def asyncTearDown(self):
        self.tmp.cleanup()

    async def test_t02_t03_t11_exact_bytes_before_extraction_private_spool_and_same_connection(self):
        for provider in ("nas", "r2", "local"):
            self.nc.provider = provider
            async with self.reader.read(REF) as (path, actual):
                self.assertEqual(path.read_bytes(), CONTENT)
                self.assertEqual(path.name, "original invoice.pdf")
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)
                self.assertEqual(path.parent.stat().st_mode & 0o777, 0o700)
                self.assertEqual(actual, provider)
                self.assertTrue(any(s.endswith(".close") for s, b in self.nc.calls[-1:]))
            self.assertFalse(path.exists())
            self.assertTrue(self.nc.calls[-1][0].endswith(".close"))
        self.assertIs(self.reader.nc, self.nc)
        self.assertEqual(list(self.root.iterdir()), [])

    async def test_t07_corrupt_hash_truncated_excess_or_wrong_offset_never_reaches_extraction(self):
        for mode in ("hash", "truncated", "excess", "offset", "base64", "eof"):
            def mutation(subject, result):
                if mode == "hash" and subject.endswith(".open"):
                    result["sha256"] = "b" * 64
                elif subject.endswith(".read"):
                    if mode == "truncated": result["data"] = ""
                    if mode == "excess": result["data"] = base64.b64encode(b"x" * 1025).decode()
                    if mode == "offset": result["offset"] += 1
                    if mode == "base64": result["data"] = "!!"
                    if mode == "eof": result["eof"] = not result["eof"]
                return result
            self.nc.mutation = mutation
            with self.assertRaises(SourceReadError):
                async with self.reader.read(REF):
                    self.fail("Unverified bytes reached extraction")
            self.assertEqual(list(self.root.iterdir()), [])
            self.assertEqual(self.reader.active, 0)

    async def test_t08_unavailable_source_has_no_r2_fallback(self):
        self.nc.mutation = lambda s, r: dict(ok=False, code="private-storage-error")
        with self.assertRaisesRegex(SourceReadError, "^OCR_SOURCE_READ_FAILED$"):
            async with self.reader.read(REF):
                self.fail("Unavailable source reached extraction")
        self.assertEqual(sum(s.endswith(".open") for s, b in self.nc.calls), 1)

    async def test_t10_wrong_namespace_never_requests_bytes(self):
        ref = REF.model_copy(update={"issuer": "prod.ocr.source." + "a" * 32})
        with self.assertRaises(SourceReadError):
            async with self.reader.read(ref): pass
        self.assertEqual(self.nc.calls, [])

    async def test_t10_wrong_handle_size_path_provider_and_unsupported_format(self):
        for key, value in (("handle", "bad"), ("bytes", self.reader.MAX_BYTES + 1),
                ("filename", "../other.pdf"), ("filename", "image.png"), ("byteSourceUsed", "s3")):
            self.nc.mutation = lambda s, r: {**r, key: value} if s.endswith(".open") else r
            with self.assertRaises(SourceReadError):
                async with self.reader.read(REF): self.fail("Bad manifest reached OCR")
            self.assertEqual(list(self.root.iterdir()), [])

    async def test_t10_revocation_at_close_withholds_success_and_cleans_spool(self):
        self.nc.mutation = lambda s, r: dict(ok=False) if s.endswith(".close") else r
        with self.assertRaises(SourceReadError):
            async with self.reader.read(REF) as (path, _):
                self.assertEqual(path.read_bytes(), CONTENT)
        self.assertEqual(list(self.root.iterdir()), [])

    async def test_t11_unknown_payload_limit_and_max_sessions_fail_closed(self):
        self.nc.max_payload = None
        with self.assertRaises(SourceReadError):
            async with self.reader.read(REF): pass
        self.nc.max_payload = 4096
        self.reader.active = 4
        with self.assertRaises(SourceReadError):
            async with self.reader.read(REF): pass
        self.assertEqual(self.nc.calls, [])

    async def test_t11_expired_read_and_extraction_failure_cleanup(self):
        with patch("app.source_reader.time.monotonic", side_effect=[0, 121]):
            with self.assertRaises(SourceReadError):
                async with self.reader.read(REF): self.fail("Expired stream reached OCR")
        self.assertEqual(list(self.root.iterdir()), [])
        with self.assertRaises(SourceReadError):
            async with self.reader.read(REF): raise ValueError("private-capability-material")
        self.assertEqual(list(self.root.iterdir()), [])

    async def test_t13_no_symlink_spool_root_and_no_foreign_cleanup(self):
        foreign = self.root / "foreign"
        foreign.write_bytes(b"preserve")
        async with self.reader.read(REF): pass
        self.assertEqual(foreign.read_bytes(), b"preserve")
        link = self.root / "link"
        link.symlink_to(self.root, target_is_directory=True)
        self.reader.root = link
        with self.assertRaises(SourceReadError):
            async with self.reader.read(REF): pass
        self.assertEqual(foreign.read_bytes(), b"preserve")

    async def test_t14_v2_requires_reader_and_sanitizes_result_paths(self):
        from app.processor import process_file
        payload = OcrProcesarArchivoPayload(protocolVersion=2, sourceRef=REF, archivoId=10001, clienteAbreviatura="TEST")
        with patch("app.processor.resolve_file_path", side_effect=AssertionError("No V1 fallback")):
            self.assertFalse((await process_file(payload))["ok"])
            with patch("app.processor.process_resolved", return_value={"ok": True, "archivo": {}}):
                result = await process_file(payload, self.reader)
        self.assertEqual(result["byteSourceUsed"], "nas")
        self.assertIsNone(result["archivo"]["resolvedPath"])
        self.assertIsNone(result["archivo"]["storageKey"])
        self.assertNotIn(REF.capability, json.dumps(result))


    async def test_t13_scanned_derivatives_are_attempt_private_and_legacy_cache_is_unchanged(self):
        from app.extractors.ocr_fallback import build_ocr_output_path, private_ocr_output, run_ocrmypdf
        original = self.root / "original.pdf"
        original.write_bytes(CONTENT)
        legacy = self.root / "legacy-cache"
        attempt = self.root / "attempt"
        attempt.mkdir(mode=0o700)
        with patch("app.extractors.ocr_fallback.OCR_FALLBACK_OUTPUT_DIR", legacy):
            legacy_path = build_ocr_output_path(original)
            with private_ocr_output(attempt):
                private_path = build_ocr_output_path(original)
                self.assertEqual(private_path.parent, attempt)
                with patch("app.extractors.ocr_fallback.is_ocrmypdf_available", return_value=True), patch("app.extractors.ocr_fallback.subprocess.run") as run:
                    run_ocrmypdf(original, private_path)
                    self.assertEqual(run.call_args.kwargs["umask"], 0o077)
                    self.assertEqual(run.call_args.kwargs["env"]["TMPDIR"], str(attempt))
            self.assertEqual(build_ocr_output_path(original), legacy_path)


    async def test_rev03_verified_transfer_closes_before_extraction_outlives_transfer_ttl(self):
        clock = [0.0]
        with patch("app.source_reader.time.monotonic", side_effect=lambda: clock[0]):
            async with self.reader.read(REF) as (path, _):
                self.assertEqual(path.read_bytes(), CONTENT)
                self.assertTrue(self.nc.calls[-1][0].endswith(".close"))
                calls = len(self.nc.calls)
                clock[0] = 180.0  # Extraction may run after the byte capability expired.
                self.assertTrue(path.exists())
            self.assertEqual(len(self.nc.calls), calls)
        self.assertFalse(path.exists())

    async def test_rev03_bad_hash_never_closes_successfully_or_enters_extraction(self):
        self.nc.mutation = lambda s, r: {**r, "sha256": "b" * 64} if s.endswith(".open") else r
        with self.assertRaises(SourceReadError):
            async with self.reader.read(REF): self.fail("Unverified source reached extraction")
        self.assertFalse(any(s.endswith(".close") and not b.get("abort") for s, b in self.nc.calls))

    async def test_rev03_backend_budget_smaller_than_effective_fallback_is_rejected_before_read(self):
        from app.processor import process_file
        payload = OcrProcesarArchivoPayload(protocolVersion=2, sourceRef=REF, archivoId=10001, clienteAbreviatura="TEST")
        with patch.dict(os.environ, {"OCR_FALLBACK_TIMEOUT_SECONDS": "240"}):
            result = await process_file(payload, self.reader)
        self.assertEqual(result["error"], "OCR_V2_TIMEOUT_CONFIG_MISMATCH")
        self.assertEqual(self.nc.calls, [])

    async def test_rev05_recognized_old_attempt_blocks_preflight_and_use_without_adoption_or_cleanup(self):
        residue = self.root / "ocr-attempt-old"
        residue.mkdir(mode=0o700)
        original = residue / "preserve"
        original.write_bytes(b"old-instance")
        with self.assertRaisesRegex(SourceReadError, "HOUSEKEEPING_REQUIRED"):
            self.reader.preflight()
        with self.assertRaisesRegex(SourceReadError, "HOUSEKEEPING_REQUIRED"):
            async with self.reader.read(REF): self.fail("Stale root was admitted")
        self.assertEqual(original.read_bytes(), b"old-instance")
        self.assertEqual(self.nc.calls, [])

    async def test_rev05_foreign_directory_is_not_inspected_and_attempts_clean_only_their_own_spool(self):
        foreign = self.root / "foreign"
        foreign.mkdir(mode=0o700)
        preserved = foreign / "preserve"
        preserved.write_bytes(b"foreign-data")
        os.chmod(foreign, 0o000)
        try:
            self.reader.preflight()
            async with self.reader.read(REF) as (first, _):
                async with self.reader.read(REF) as (second, _):
                    self.assertNotEqual(first.parent, second.parent)
                self.assertTrue(first.exists())
                self.assertFalse(second.exists())
            self.assertFalse(first.exists())
        finally:
            os.chmod(foreign, 0o700)
        self.assertEqual(preserved.read_bytes(), b"foreign-data")

    async def test_rev05_recognized_symlink_is_not_followed_or_deleted(self):
        foreign = self.root / "foreign"
        foreign.mkdir(mode=0o700)
        residue = self.root / "ocr-attempt-link"
        residue.symlink_to(foreign, target_is_directory=True)
        with self.assertRaisesRegex(SourceReadError, "HOUSEKEEPING_REQUIRED"):
            self.reader.preflight()
        self.assertTrue(residue.is_symlink())
        self.assertTrue(foreign.is_dir())


class SchemaTests(unittest.TestCase):
    def test_t01_t14_file_temp_and_legacy_are_explicit(self):
        for kind, ids in (("FILE", {"archivoId": 10001}), ("TEMP", {"archivoId": None, "documentoId": None})):
            proof = REF.proof.model_copy(update={"version": None, "attemptId": "synthetic"}) if kind == "TEMP" else REF.proof
            ref = REF.model_copy(update={"kind": kind, "proof": proof})
            parsed = OcrProcesarArchivoPayload(protocolVersion=2, sourceRef=ref, clienteAbreviatura="TEST", **ids)
            self.assertIsNone(parsed.storageKey)
        self.assertEqual(OcrProcesarArchivoPayload(storageKey="fixture.pdf", clienteAbreviatura="TEST").protocolVersion, 1)
        with self.assertRaises(ValidationError):
            OcrProcesarArchivoPayload(protocolVersion=2, sourceRef=REF, storageKey="private/path", archivoId=1, clienteAbreviatura="TEST")
        with self.assertRaises(ValidationError):
            OcrProcesarArchivoPayload(sourceRef=REF, storageKey="fixture.pdf", clienteAbreviatura="TEST")


if __name__ == "__main__":
    unittest.main()
