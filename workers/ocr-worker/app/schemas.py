from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Literal, Optional


class OcrSourceProof(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: int = Field(..., gt=0)
    documentoId: Optional[int] = Field(None, gt=0)
    version: Optional[int] = Field(None, gt=0)
    empresa: str = Field(..., min_length=1, max_length=40)
    sha256: str = Field(..., pattern=r"^[a-f0-9]{64}$")
    bytes: int = Field(..., gt=0, le=20 * 1024 * 1024)
    attemptId: Optional[str] = Field(None, min_length=1, max_length=100)


class OcrSourceRef(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["FILE", "TEMP"]
    proof: OcrSourceProof
    issuer: str = Field(..., max_length=220)
    capability: str = Field(..., pattern=r"^[A-Za-z0-9_-]{43}$")


class OcrProcesarArchivoPayload(BaseModel):
    protocolVersion: Literal[1, 2] = 1
    ocrFallbackTimeoutSeconds: int = Field(default=180, ge=1, le=3600)
    sourceRef: Optional[OcrSourceRef] = None
    documentoId: Optional[int] = None
    archivoId: Optional[int] = None
    storageProvider: Literal["local", "r2", "s3"] = "local"
    storageKey: Optional[str] = None
    nombreOriginal: Optional[str] = None
    tipoSolicitud: Literal["clasificar", "extraer", "clasificar_extraer"] = "clasificar_extraer"
    requestId: Optional[str] = None

    clienteAbreviatura: str = Field(..., min_length=1)

    areaOrigen: str | None = None
    tipoEsperado: str | None = None
    expedienteId: int | None = None
    documentoBaseId: int | None = None
    tipoRelacionSugerida: str | None = None
    canalIngreso: str | None = None
    codigoExpediente: str | None = None
    tipoCodigoExpediente: str | None = None

    @model_validator(mode="after")
    def transport_identity(self):
        if self.protocolVersion == 2:
            if self.sourceRef is None or self.storageKey is not None:
                raise ValueError("OCR_V2_REFERENCE_REQUIRED")
            proof = self.sourceRef.proof
            if proof.empresa != self.clienteAbreviatura.strip().upper():
                raise ValueError("OCR_SOURCE_COMPANY_MISMATCH")
            if self.sourceRef.kind == "FILE" and (self.archivoId != proof.id or self.documentoId != proof.documentoId or proof.attemptId is not None):
                raise ValueError("OCR_FILE_ID_REQUIRED")
            if self.sourceRef.kind == "TEMP" and (self.archivoId is not None or self.documentoId is not None
                    or proof.documentoId is not None or proof.version is not None or not proof.attemptId):
                raise ValueError("OCR_TEMP_IDENTITY_INVALID")
        elif self.sourceRef is not None or not self.storageKey:
            raise ValueError("OCR_LEGACY_IDENTITY_REQUIRED")
        return self
