import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
/** Read-only OCR policy. Never derives custody from a filename or a caller hint. */
export type OcrTarget =
  | { kind: 'FILE'; id: number }
  | { kind: 'TEMP'; id: number; attemptId: string };
export type OcrIdentity = {
  target: OcrTarget;
  documentoId: number | null;
  version: number | null;
  empresa: string;
  clienteId: number;
  workspaceId: number | null;
  expedienteId: number | null;
  sha256: string;
  bytes: number;
  key: string;
  bucket: string | null;
  provider: string;
  filename: string;
  actorId?: number;
  contextProof?: string;
};
export function ocrFailure(code: string): never {
  if (code === 'OCR_AUTH_REQUIRED') throw new UnauthorizedException(code);
  if (
    [
      'OCR_AUTH_DENIED',
      'OCR_CONTEXT_DENIED',
      'OCR_LOCAL_CONTEXT_DENIED',
      'OCR_OP_REFERENCE_FORBIDDEN',
    ].includes(code)
  )
    throw new ForbiddenException(code);
  if (code === 'OCR_SOURCE_NOT_AVAILABLE') throw new NotFoundException(code);
  if (
    [
      'OCR_FORMAT_UNSUPPORTED',
      'OCR_NATS_FRAME_LIMIT',
      'OCR_SOURCE_LIMIT',
    ].includes(code)
  )
    throw new BadRequestException(code);
  if (/IDENTITY|CLAIM|CUSTODY|EXPIRED/.test(code))
    throw new ConflictException(code);
  throw new ServiceUnavailableException(code);
}
export function assertOcrEligible(file: any, document: any = {}): void {
  const m = file?.metadata ?? {};
  if (
    ['OP_INITIAL_FILE', 'OP_INITIAL_FILE_REPLACEMENT'].includes(
      m.integration?.consumer,
    ) ||
    file?.origen_archivo === 'OP_INICIAL' ||
    m.rol === 'ARCHIVO_INICIAL_OP' ||
    ['OP', 'ORDEN_PAGO'].includes(document?.tipo_documental) ||
    ['OP', 'ORDEN_PAGO'].includes(m.tipoPrincipal)
  )
    ocrFailure('OCR_OP_REFERENCE_FORBIDDEN');
  // ocrRequerido=false alone is NOT an exclusion (Factura/RH assistance remains legitimate).
}
export function assertIdentity(value: OcrIdentity): void {
  if (
    !Number.isSafeInteger(value.target.id) ||
    value.target.id <= 0 ||
    !value.empresa ||
    !Number.isSafeInteger(value.clienteId) ||
    value.clienteId <= 0 ||
    !/^[a-f0-9]{64}$/.test(value.sha256) ||
    !Number.isSafeInteger(value.bytes) ||
    value.bytes <= 0 ||
    [
      value.documentoId,
      value.version,
      value.workspaceId,
      value.expedienteId,
    ].some((n) => n !== null && (!Number.isSafeInteger(n) || n <= 0)) ||
    !value.key ||
    !['r2', 'local'].includes(value.provider)
  )
    ocrFailure('OCR_IDENTITY_NOT_ACCREDITED');
}
export function sameIdentity(a: OcrIdentity, b: OcrIdentity): void {
  if (JSON.stringify(a) !== JSON.stringify(b))
    ocrFailure('OCR_SOURCE_IDENTITY_CHANGED');
}
export function effectiveCustody(
  identity: OcrIdentity,
  archives: any[],
): { provider: 'nas' | 'r2' | 'local'; archive?: any } {
  assertIdentity(identity);
  if (archives.length > 1) ocrFailure('OCR_CUSTODY_AMBIGUOUS');
  if (!archives.length)
    return { provider: identity.provider as 'r2' | 'local' };
  const a = archives[0];
  if (
    identity.target.kind !== 'FILE' ||
    !a.confirmado_en ||
    Number(a.archivo_id) !== identity.target.id ||
    Number(a.documento_id) !== identity.documentoId ||
    Number(a.version) !== identity.version ||
    a.empresa_codigo !== identity.empresa ||
    Number(a.cliente_destino_id) !== identity.clienteId ||
    a.sha256 !== identity.sha256 ||
    Number(a.tamano_bytes) !== identity.bytes ||
    (a.expediente_id == null ? null : Number(a.expediente_id)) !==
      identity.expedienteId ||
    a.r2_key !== identity.key ||
    a.r2_bucket !== identity.bucket
  )
    ocrFailure('OCR_CUSTODY_INCOMPATIBLE');
  if (a.nas_estado === 'VERIFICADO') {
    if (
      a.nas_sha256 !== identity.sha256 ||
      Number(a.nas_tamano_bytes) !== identity.bytes ||
      !a.nas_verificado_en
    )
      ocrFailure('OCR_CUSTODY_INCOMPATIBLE');
    return { provider: 'nas', archive: a };
  }
  if (
    !['PRESENTE', 'NO_COMPROBADO'].includes(a.r2_estado) ||
    identity.provider !== 'r2'
  )
    ocrFailure('OCR_CUSTODY_UNAVAILABLE');
  return { provider: 'r2', archive: a };
}
/** Snapshot only the authority used for this read; an unrelated R2 deletion does not change verified NAS authority. */
export function ocrCustodyProof(c: {
  provider: string;
  archive?: any;
}): string {
  const a = c.archive;
  return JSON.stringify([
    c.provider,
    a
      ? [
          a.id ?? null,
          a.reserva_id ?? null,
          a.confirmado_en ?? null,
          a.nm_contrato ?? null,
          a.nm_clase ?? null,
          ...(c.provider === 'nas'
            ? [
                a.nas_destino,
                a.ruta_relativa,
                a.nas_estado,
                a.nas_sha256,
                a.nas_tamano_bytes,
                a.nas_verificado_en,
              ]
            : [a.r2_cuenta, a.r2_bucket, a.r2_key, a.r2_estado]),
        ]
      : null,
  ]);
}
export function safeOcrFilename(name: string): string {
  const basename =
    name
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^\p{L}\p{N} ._()-]/gu, '_') ?? '';
  const extension = /\.(pdf|txt)$/i.exec(basename)?.[0];
  if (!extension || basename === '.' || basename === '..')
    ocrFailure('OCR_FORMAT_UNSUPPORTED');
  const stem = basename
    .slice(0, -extension.length)
    .slice(0, 160 - extension.length);
  if (!stem || /^\.+$/.test(stem)) ocrFailure('OCR_FORMAT_UNSUPPORTED');
  return stem + extension;
}
