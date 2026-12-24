/** Real private FIFO/streams, synthetic child writer. No SMB connection or institutional storage. */
let mockContent = Buffer.from('%PDF-synthetic');
let mockFailure = false;
const mockSmb = jest.fn();
jest.mock('node:child_process', () => {
  const actual = jest.requireActual('node:child_process');
  return {
    ...actual,
    spawn: (command: string, args: string[], options: any) => {
      if (command !== 'smbclient') return actual.spawn(command, args, options);
      mockSmb(command, args);
      if (mockFailure)
        return actual.spawn(
          process.execPath,
          ['-e', 'process.exit(1)'],
          options,
        );
      const fifo = args.at(-1)!.split(' ').at(-1)!;
      return actual.spawn(
        process.execPath,
        [
          '-e',
          'require("node:fs").writeFileSync(process.argv[1],Buffer.from(process.argv[2],"base64"))',
          fifo,
          mockContent.toString('base64'),
        ],
        options,
      );
    },
  };
});
import { createHash } from 'node:crypto';
import { ArchivadoSmbAdapter } from './archivado-smb.adapter';
describe('Institutional SMB bounded OCR reader (T07/T08/T11/T12)', () => {
  const adapter = new ArchivadoSmbAdapter({
    host: '192.168.0.198',
    share: 'GESTION-DOCUMENTARIA',
    raiz: '_DEV_DOCUMENTAL_PLATFORM',
    usuario: 'documental_platform_dev',
    authFile: '/synthetic/private/auth',
    destino: 'SYNOLOGY_DEV',
  });
  let row: any;
  beforeEach(() => {
    mockFailure = false;
    mockContent = Buffer.from('%PDF-synthetic');
    mockSmb.mockClear();
    row = {
      nas_destino: 'SYNOLOGY_DEV',
      ruta_relativa: 'documentos/2026/04/TEST/FACTURA_1.pdf',
      empresa_codigo: 'TEST',
      sha256: createHash('sha256').update(mockContent).digest('hex'),
      tamano_bytes: mockContent.length,
    };
  });
  async function read() {
    const chunks: Buffer[] = [];
    for await (const b of adapter.leerContenido(row, Number(row.tamano_bytes)))
      chunks.push(Buffer.from(b));
    return Buffer.concat(chunks);
  }
  it('streams over a private FIFO with exact bytes/hash and no SMB disk spool', async () => {
    expect(await read()).toEqual(mockContent);
    const args = mockSmb.mock.calls[0][1];
    expect(args.at(-1)).toMatch(
      /get _DEV_DOCUMENTAL_PLATFORM\/documentos\/2026\/04\/TEST\/FACTURA_1.pdf \/.*\/source.pipe$/,
    );
  });
  it.each(['corrupt', 'truncated', 'excess'])(
    'rejects %s bytes',
    async (kind) => {
      mockContent =
        kind === 'corrupt'
          ? Buffer.alloc(mockContent.length)
          : kind === 'truncated'
            ? Buffer.from('x')
            : Buffer.concat([mockContent, Buffer.from('excess')]);
      await expect(read()).rejects.toThrow('ARCHIVADO_NAS_INTEGRIDAD');
    },
  );
  it('fails closed on an inaccessible NAS without leaving a reader process blocked', async () => {
    mockFailure = true;
    await expect(read()).rejects.toThrow('ARCHIVADO_SMB_IO_FAILED');
  });
  it('T09 preserves the existing non-OCR content reader', async () => {
    const chunks: Buffer[] = [];
    for await (const chunk of adapter.leerContenido(row))
      chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks)).toEqual(mockContent);
  });
  it('rejects incompatible persisted paths before spawning SMB', async () => {
    row.ruta_relativa = '../other.pdf';
    await expect(read()).rejects.toThrow('ARCHIVADO_SMB_RUTA_INVALIDA');
    expect(mockSmb).not.toHaveBeenCalled();
  });
});
