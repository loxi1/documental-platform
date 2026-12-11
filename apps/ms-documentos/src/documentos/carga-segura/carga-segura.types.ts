import type {
  CargaSeguraEstado,
  CargaSeguraResultKind,
} from './carga-segura.constants';

export type CargaSeguraMetadata = Record<string, unknown>;

export interface CargaSeguraCommand {
  workspaceId: number;
  empresaCodigo: string;
  clienteDestinoId: number | null;
  expedienteId: number | null;
  documentoBaseId?: number | null;
  grupoFacturaId?: number | null;
  actorId: number;
  guiaDocumentoId?: number | null;
  recepcionIntencion?: 'RECUPERAR_O_CREAR' | 'OTRA_RECEPCION';
  aperturaClave?: string | null;

  idempotencyKey: string;
  requestId: string | null;
  correlationId: string | null;

  canalIngreso: string;
  tipoDocumental: string;
  tipoRelacion: string | null;
  esPrincipal: boolean;

  nombreArchivo: string;
  contentType: string;
  tamanoBytes: number;
  archivo: Buffer;

  metadata?: CargaSeguraMetadata;
}

export interface CargaSeguraFingerprintPayload {
  workspaceId: number;
  empresaCodigo: string;
  clienteDestinoId: number | null;
  expedienteId: number | null;
  actorId: number;
  canalIngreso: string;
  tipoDocumental: string;
  tipoRelacion: string | null;
  esPrincipal: boolean;
  nombreArchivo: string;
  contentType: string;
  tamanoBytes: number;
  hashSha256: string;
}

export interface CargaSeguraOperationSnapshot {
  id: number;
  estado: CargaSeguraEstado;
  workspaceId: number;
  empresaCodigo: string;
  idempotencyKey: string;
  payloadFingerprint: string;
  hashSha256: string;
  documentoId: number | null;
  archivoId: number | null;
}

interface CargaSeguraBaseResult {
  kind: CargaSeguraResultKind;
  operacionId: number;
}

export interface CargaSeguraCreatedResult extends CargaSeguraBaseResult {
  kind: 'CREATED';
  documentoId: number;
  archivoId: number;
  hashSha256: string;
}

export interface CargaSeguraReplayedResult extends CargaSeguraBaseResult {
  kind: 'REPLAYED';
  documentoId: number;
  archivoId: number;
  hashSha256: string;
}

export interface CargaSeguraDuplicateResult extends CargaSeguraBaseResult {
  kind: 'DUPLICATE';
  documentoId: number;
  archivoId: number;
  hashSha256: string;
}

export interface CargaSeguraIdempotencyConflictResult extends CargaSeguraBaseResult {
  kind: 'IDEMPOTENCY_CONFLICT';
}

export interface CargaSeguraReconciliationRequiredResult extends CargaSeguraBaseResult {
  kind: 'RECONCILIATION_REQUIRED';
  errorCode: string;
}

export interface CargaSeguraNmResult {
  kind: 'NM_ALMACEN'; accion: NmAlmacenAccion; operacionId: number;
  documentoId: number | null; archivoId: number | null; grupoFacturaId: number;
  guiaDocumentoId: number | null; actorOriginalId: number; revision: number;
  estadoTransporte: string; requiereReconciliacion: boolean; nuevoDocumento: boolean;
}

export type CargaSeguraResult =
  | CargaSeguraNmResult
  | CargaSeguraCreatedResult
  | CargaSeguraReplayedResult
  | CargaSeguraDuplicateResult
  | CargaSeguraIdempotencyConflictResult
  | CargaSeguraReconciliationRequiredResult;

export interface ReservarCargaSeguraInput {
  workspaceId: number;
  empresaCodigo: string;
  clienteDestinoId: number | null;
  expedienteId: number | null;
  actorId: number;
  idempotencyKey: string;
  payloadFingerprint: string;
  fingerprintVersion?: string;
  legacyPayloadFingerprint?: string;
  requestId: string | null;
  correlationId: string | null;
  canalIngreso: string;
  nombreArchivo: string;
  contentType: string;
  tamanoBytes: number;
  hashSha256: string;
  metadata?: CargaSeguraMetadata;
}

/** Raw SQL actions; none means permission to issue another PUT by itself. */
export type NmAlmacenAccion = 'RECUPERAR' | 'CANCELADA' | 'CONSULTAR_VINCULAR'
  | 'RECUPERAR_DOCUMENTO' | 'CONCILIAR_SIN_PUT' | 'CONTINUAR_MISMA_OPERACION';
export interface NmAlmacenReserva {
  principalId: number; grupoFacturaId: number | null; guiaDocumentoId: number | null;
  tipoDocumental: 'GUIA_REMISION' | 'NOTA_INGRESO';
  hash: string; bytes: number; mime: string; bucket: string; filename: string;
  fingerprint: string; fingerprintVersion: string; idempotencyKey: string;
  requestId: string; accion: 'RECUPERAR_O_CREAR' | 'OTRA_RECEPCION';
  aperturaClave: string | null;
}
export interface CargaSeguraOperacionRow {
  nmContextoAlmacen?: Record<string, unknown> | null;
  nmRevisionRecuperacion?: number | string;

  id: number;
  workspaceId: number;
  empresaCodigo: string;
  clienteDestinoId: number | null;
  expedienteId: number | null;
  actorId: number;
  idempotencyKey: string;
  payloadFingerprint: string;
  fingerprintVersion: string;
  requestId: string | null;
  correlationId: string | null;
  canalIngreso: string;
  estado: CargaSeguraEstado;
  requiereReconciliacion: boolean;
  nombreArchivo: string;
  contentType: string;
  tamanoBytes: number;
  hashSha256: string;
  storageProvider: string | null;
  storageBucket: string | null;
  storageKey: string | null;
  documentoId: number | null;
  archivoId: number | null;
  errorCodigo: string | null;
  errorDetalle: string | null;
  metadata: CargaSeguraMetadata;
  iniciadaEn: Date;
  almacenadaEn: Date | null;
  completadaEn: Date | null;
  fallidaEn: Date | null;
  expiraEn: Date;
  actualizadoEn: Date;
}

export type ReservaCargaSeguraResult =
  | {
      kind: 'RESERVED';
      operacion: CargaSeguraOperacionRow;
    }
  | {
      kind: 'REPLAYED';
      operacion: CargaSeguraOperacionRow;
    }
  | {
      kind: 'IDEMPOTENCY_CONFLICT';
      operacion: CargaSeguraOperacionRow;
    }
  | {
      kind: 'DUPLICATE';
      operacion: CargaSeguraOperacionRow;
    };

export interface CargaSeguraStorageObject {
  provider: 'r2';
  bucket: string;
  key: string;
}

export interface CargaSeguraStoragePutInput extends CargaSeguraStorageObject {
  body: Buffer;
  contentType: string;
  hashSha256: string;
  operationIdentity?: string;
}

export interface CargaSeguraStorageDeleteInput extends CargaSeguraStorageObject {}

export type CargaSeguraStoragePutResult =
  | (CargaSeguraStorageObject & {
      kind: 'CREATED';
      preexisting: false;
    })
  | (CargaSeguraStorageObject & {
      kind: 'PREEXISTING';
      preexisting: true;
    });

export interface CargaSeguraStorageKeyInput {
  operacionId: number;
  empresaCodigo: string;
  nombreArchivo: string;
  fecha?: Date;
}

export interface CargaSeguraCompensationInput {
  operacion: CargaSeguraOperacionRow;
  storageObject: CargaSeguraStorageObject;
  objetoCreadoPorOperacion: boolean;
  objetoPreexistente: boolean;
  esReplay: boolean;
  errorCodigo: string;
  errorDetalle: string;
}

export type CargaSeguraCompensationResult =
  | {
      kind: 'COMPENSATED';
      operacionId: number;
    }
  | {
      kind: 'RECONCILIATION_REQUIRED';
      operacionId: number;
      reason: string;
    };

export interface CargaSeguraPersistenciaInput {
  operacion: CargaSeguraOperacionRow;
  command: CargaSeguraCommand;
  /** Server-owned persisted identity, separate from the authenticated effective command. */
  identidadOriginal?: CargaSeguraOperacionRow;
  fecha?: Date;
}

export interface CargaSeguraPersistenciaResult {
  operacionId: number;
  documentoId: number;
  archivoId: number;
  expedienteId: number | null;
  outboxEventKey: string;
}

export interface CargaSeguraStorageStatResult {
  provider: string;
  bucket: string;
  key: string;
  exists: boolean;
  tamanoBytes: number | null;
  hashSha256: string | null;
}

export interface CargaSeguraStorageCopyInput {
  provider: string;
  bucket: string;
  sourceKey: string;
  destinationKey: string;
  operationIdentity: string;
  hashSha256: string;
  tamanoBytes: number;
  contentType: string;
}

export interface CargaSeguraStorageCopyResult {
  provider: string;
  bucket: string;
  sourceKey: string;
  destinationKey: string;
}