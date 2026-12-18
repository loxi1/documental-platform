import { ArchivadoDocumentalService } from './archivado-documental.service';
jest.mock('@documental/database',()=>({sql:{}}));
import { ArchivadoPostcommit } from './archivado-postcommit';
describe('Archivado: frontera commit y aislamiento',()=>{
  it('procesa solo despues del commit y deduplica identidades',async()=>{
    const s=new ArchivadoPostcommit(),events:any[]=[];
    s.conectar(async (ids)=>{events.push(ids)});
    const result=await s.ejecutar(async()=>{s.registrar(10,110);s.registrar(10,110);s.registrar(20,120);expect(events).toEqual([]);return 'committed'});
    expect(result).toBe('committed');expect(events).toEqual([[10,20]]);
  });
  it('rollback nunca llama al motor',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();s.conectar(run);
    await expect(s.ejecutar(async()=>{s.registrar(1,101);throw new Error('rollback')})).rejects.toThrow('rollback');
    expect(run).not.toHaveBeenCalled();
  });
  it('fallo NAS no revierte el resultado documental',async()=>{
    const s=new ArchivadoPostcommit();s.conectar(async()=>{throw new Error('offline')});
    expect(await s.ejecutar(async()=>{s.registrar(1,101);return 7})).toBe(7);
  });
  it('operaciones simultaneas no adoptan reservas de otra confirmacion',async()=>{
    const s=new ArchivadoPostcommit(),calls:number[][]=[];s.conectar(async (ids)=>{calls.push(ids)});
    await Promise.all([s.ejecutar(async()=>{s.registrar(1,101);await Promise.resolve()}),s.ejecutar(async()=>{s.registrar(2,102)})]);
    expect(calls).toHaveLength(2);expect(calls).toEqual(expect.arrayContaining([[1],[2]]));
  });
  it('anidamiento espera al commit exterior',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();s.conectar(run);
    await s.ejecutar(async()=>{await s.ejecutar(async()=>{s.registrar(3,103)});expect(run).not.toHaveBeenCalled()});
    expect(run).toHaveBeenCalledWith([3],[103]);
  });
  it('transfiere el actor efectivo sin sustituirlo por el autor original y sólo después del commit',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();s.conectar(run);
    await s.ejecutar(async()=>{s.registrar(3,103,{actorId:8,workspaceId:18});expect(run).not.toHaveBeenCalled();});
    expect(run).toHaveBeenCalledWith([3],[103],[{documentoId:3,archivoId:103,actorId:8,workspaceId:18}]);
  });
  it('un COMMIT incierto no dispara el motor ni adopta intents en la siguiente operación',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();s.conectar(run);
    await expect(s.ejecutar(async()=>{s.registrar(3,103,{actorId:8,workspaceId:18});throw new Error('COMMIT_RESPONSE_LOST');})).rejects.toThrow('COMMIT_RESPONSE_LOST');
    expect(run).not.toHaveBeenCalled();await s.ejecutar(async()=>{s.registrar(4,104,{actorId:9,workspaceId:19});});
    expect(run).toHaveBeenCalledTimes(1);expect(run).toHaveBeenCalledWith([4],[104],[{documentoId:4,archivoId:104,actorId:9,workspaceId:19}]);
  });

  it('responde tras el commit sin esperar SMB ni distribuciones del grupo',async()=>{
    const s=new ArchivadoPostcommit();let finish!:()=>void;let completed=false;
    const physical=new Promise<void>(resolve=>{finish=resolve});
    s.conectar(async()=>{await physical;completed=true});
    expect(await s.ejecutar(async()=>{s.registrar(833,782,{actorId:5,workspaceId:10});return 'CONFIRMADO'})).toBe('CONFIRMADO');
    expect(completed).toBe(false);finish();await physical;await Promise.resolve();expect(completed).toBe(true);
  });
  it('rechazo físico tardío queda contenido y no afecta otra confirmación',async()=>{
    const s=new ArchivadoPostcommit();let reject!:(e:Error)=>void;
    const physical=new Promise<void>((_,r)=>{reject=r});s.conectar(()=>physical);
    expect(await s.ejecutar(async()=>{s.registrar(1,101);return 1})).toBe(1);
    reject(new Error('NAS_OFFLINE'));await Promise.resolve();await Promise.resolve();
    s.conectar(async()=>{});expect(await s.ejecutar(async()=>{s.registrar(2,102);return 2})).toBe(2);
  });

  it('libera la sesión física de materialización antes de invocar el ejecutor NAS',async()=>{
    const events:string[]=[],post=new ArchivadoPostcommit();let finish!:()=>void;
    const physical=new Promise<void>(resolve=>{finish=resolve});
    post.conectar(async()=>{events.push('nas');await physical});
    const material={conSesion:async(w:()=>Promise<unknown>)=>{try{return await w()}finally{events.push('release')}}};
    const bridge=new ArchivadoDocumentalService({get:()=> 'true'} as any,post,material as any);
    expect(await bridge.conConfirmacion(async()=>{post.registrar(828,780,{actorId:2,workspaceId:9});events.push('commit');return 1})).toBe(1);
    expect(events).toEqual(['commit','release','nas']);finish();await physical;
  });

});

describe('Archivado: intenciones postcommit focales',()=>{
  const focal={
    actorId:5,workspaceId:10,
    modalidadDespacho:'ARCHIVO_EXACTO' as const,
    distribucionIds:['00000000-0000-4000-8000-000000000001']
  };

  it('conserva identidad y modalidad focal, deduplicando la misma intencion',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    s.conectar(run);
    await s.ejecutar(async()=>{
      s.registrar(9000,9001,focal);
      s.registrar(9000,9001,focal);
      expect(run).not.toHaveBeenCalled();
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith([9000],[9001],[
      {documentoId:9000,archivoId:9001,...focal}
    ]);
  });

  it.each([true,false])('rechaza mezcla entre archivos antes del commit: %s',async exactaPrimero=>{
    const s=new ArchivadoPostcommit(),run=jest.fn(),commit=jest.fn();
    const ordinaria={actorId:5,workspaceId:10};
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,exactaPrimero?focal:ordinaria);
      s.registrar(9000,9002,exactaPrimero?ordinaria:focal);
      commit();
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    expect(commit).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it.each([true,false])('rechaza mezcla focal y ordinaria sin actor: %s',async exactaPrimero=>{
    const s=new ArchivadoPostcommit(),run=jest.fn(),commit=jest.fn();
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,exactaPrimero?focal:undefined);
      s.registrar(9000,9002,exactaPrimero?undefined:focal);
      commit();
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    expect(commit).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it.each([true,false])('rechaza modalidades incompatibles del mismo archivo: %s',async exactaPrimero=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    const ordinaria={actorId:5,workspaceId:10};
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,exactaPrimero?focal:ordinaria);
      s.registrar(9000,9001,exactaPrimero?ordinaria:focal);
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    expect(run).not.toHaveBeenCalled();
  });

  it('rechaza sustitucion del actor efectivo focal',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,focal);
      s.registrar(9000,9001,{...focal,actorId:6});
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    expect(run).not.toHaveBeenCalled();
  });

  it('rechaza intencion focal sin workspace acreditable',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,{...focal,workspaceId:undefined});
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_FOCAL_INVALIDO');
    expect(run).not.toHaveBeenCalled();
  });

  it('rechaza sobrescritura de una intencion focal sin actor',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,focal);
      s.registrar(9000,9001);
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('Archivado: transporte de distribuciones durables',()=>{
  const p5a='00000000-0000-4000-8000-000000000001';
  const p5b='00000000-0000-4000-8000-000000000002';
  const focal={
    actorId:5,workspaceId:10,
    modalidadDespacho:'ARCHIVO_EXACTO' as const,
    distribucionIds:['00000000-0000-4000-8000-000000000001']
  };

  it('conserva y deduplica las obligaciones persistidas de una misma identidad',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    s.conectar(run);
    await s.ejecutar(async()=>{
      s.registrar(9000,9001,{...focal,distribucionIds:[p5a,p5a]});
      s.registrar(9000,9001,{...focal,distribucionIds:[p5a,p5b]});
      expect(run).not.toHaveBeenCalled();
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith([9000],[9001],[
      {documentoId:9000,archivoId:9001,...focal,distribucionIds:[p5a,p5b]}
    ]);
  });

  it.each([undefined,[]])('rechaza primera intencion sin obligaciones: %j',async ids=>{
    const s=new ArchivadoPostcommit(),run=jest.fn(),commit=jest.fn();
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,{...focal,distribucionIds:ids});
      commit();
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_OBLIGACIONES_REQUERIDAS');
    expect(commit).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('conserva obligaciones ante reinscripcion sin nuevos identificadores',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    s.conectar(run);
    await s.ejecutar(async()=>{
      s.registrar(9000,9001,{...focal,distribucionIds:[p5a,p5b]});
      s.registrar(9000,9001,{...focal,distribucionIds:undefined});
      s.registrar(9000,9001,{...focal,distribucionIds:[]});
      expect(run).not.toHaveBeenCalled();
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith([9000],[9001],[
      {documentoId:9000,archivoId:9001,...focal,distribucionIds:[p5a,p5b]}
    ]);
  });

  it('rechaza identificadores de distribucion invalidos',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    s.conectar(run);
    await expect(s.ejecutar(async()=>{
      s.registrar(9000,9001,{...focal,distribucionIds:['invalid']});
    })).rejects.toThrow('ARCHIVADO_POSTCOMMIT_DISTRIBUCION_INVALIDA');
    expect(run).not.toHaveBeenCalled();
  });

  it('no comparte el arreglo mutable de obligaciones con el consumidor',async()=>{
    const s=new ArchivadoPostcommit(),run=jest.fn();
    const ids=[p5a];
    s.conectar(run);
    await s.ejecutar(async()=>{
      s.registrar(9000,9001,{...focal,distribucionIds:ids});
      ids.push(p5b);
    });
    expect(run).toHaveBeenCalledWith([9000],[9001],[
      {documentoId:9000,archivoId:9001,...focal,distribucionIds:[p5a]}
    ]);
  });
});
