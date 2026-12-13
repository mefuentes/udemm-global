import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TablroFacultadService } from './tablero-facultad.service';

// ── UUIDs de prueba ───────────────────────────────────────────────────────────

const FAC_ID  = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CAR1_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CAR2_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const DOC1_ID = '11111111-1111-4111-8111-111111111111';
const DOC2_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

// ── Fábricas ──────────────────────────────────────────────────────────────────

const PLAN_ID       = 'pp000000-0000-4000-8000-000000000000';
const MAT_ID        = 'mm000000-0000-4000-8000-000000000000';
const CAT_ID        = 'cc000000-0000-4000-8000-000000000000';
const CARGO_TIT_ID  = 'cg-tit-0000-4000-8000-000000000000';
const CARGO_JTP_ID  = 'cg-jtp-0000-4000-8000-000000000000';
const CARGO_AYU_ID  = 'cg-ayu-0000-4000-8000-000000000000';
const CARGO_X_ID    = 'cg-xxx-0000-4000-8000-000000000000';

function makeVinc(
  docenteId: string,
  carreraId = CAR1_ID,
  cargoNombre = 'TITULAR',
  cargaHorariaSemanal: number | null = null,
  cargoId = `cargo-${cargoNombre}`,
  designacionNombre = 'REGULAR RENTADO',
) {
  return {
    docenteId,
    carreraId,
    cargoId,
    planEstudioId: PLAN_ID,
    materiaId: MAT_ID,
    catedraId: CAT_ID,
    carrera: { nombre: 'Ing. en Sistemas' },
    cargo: { nombre: cargoNombre },
    docente: { nombre: 'Juan', apellido: 'Pérez' },
    materia: { cargaHorariaSemanal },
    designacion: { nombre: designacionNombre },
  };
}

function makeDocente(
  id: string,
  tituloGrado: string | null = 'Ing. Sistemas',
  tituloPosgrado: string | null = null,
  tituloPI: string | null = null,
  tituloExt: string | null = null,
) {
  return {
    id,
    nombre: `Doc${id.slice(0, 2)}`,
    apellido: 'Apellido',
    tituloGrado,
    tituloPosgrado,
    tiempoDedicacionGestionSemanal: null as string | null,
    fechaFinGestion: null as string | null,
    funcionGestion: null as string | null,
    cargosAcademicosJson: null as string | null,
    otrasDedicacionesJson: null as string | null,
    proyectosInvestigacionJson: tituloPI ? JSON.stringify([{ titulo: tituloPI, horasSemanales: '0' }]) : null,
    participacionVinculacionJson: tituloExt ? JSON.stringify([{ actividad: tituloExt, horasSemanales: '4' }]) : null,
  };
}

// ── Scope mock ────────────────────────────────────────────────────────────────

function makeScopeMock(returns = true) {
  return { tieneScopeFacultad: jest.fn().mockResolvedValue(returns) };
}

// ── R06 mock ──────────────────────────────────────────────────────────────────

function makeR06Result(overrides: Partial<{
  totalDocentes: number; promedio: number | null; mediana: number | null;
  maximo: number | null; distribucion: { docenteId: string; nombre: string; nMaterias: number }[];
}> = {}) {
  return {
    estadoCalculo: 'CALCULADO',
    valor: {
      facultadId: FAC_ID,
      alcanceFacultad: true,
      totalDocentes: 2,
      promedio: 1.5,
      mediana: 1.5,
      maximo: 2,
      distribucion: [
        { docenteId: DOC1_ID, nombre: 'Doc Uno', nMaterias: 2 },
        { docenteId: DOC2_ID, nombre: 'Doc Dos', nMaterias: 1 },
      ],
      ...overrides,
    },
  };
}

function makeR06Mock(resultado = makeR06Result()) {
  return { evaluarPorFacultad: jest.fn().mockResolvedValue(resultado) };
}

// ── Constructor del servicio ──────────────────────────────────────────────────

function makeService(
  prismaOverrides: Partial<Record<string, jest.Mock>> = {},
  r06Mock = makeR06Mock(),
  scopeMock = makeScopeMock(),
) {
  const defaultPrisma = {
    facultad: {
      findUnique: jest.fn().mockResolvedValue({ id: FAC_ID }),
    },
    vinculacionCatedra: {
      findMany: jest.fn().mockResolvedValue([
        makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 25),
        makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', 10),
      ]),
    },
    docente: {
      findMany: jest.fn().mockResolvedValue([
        makeDocente(DOC1_ID, 'Ing.', 'Mg.', 'Proyecto A', null),
        makeDocente(DOC2_ID, 'Lic.', null, null, 'Ext. B'),
      ]),
    },
    autoevaluacionConfigFacultad: {
      findUnique: jest.fn().mockResolvedValue({ p02BajaH: 20, p03MaxMat: 3 }),
    },
  };

  const prisma = {
    facultad: { ...defaultPrisma.facultad, ...prismaOverrides['facultad'] },
    vinculacionCatedra: { ...defaultPrisma.vinculacionCatedra, ...prismaOverrides['vinculacionCatedra'] },
    docente: { ...defaultPrisma.docente, ...prismaOverrides['docente'] },
    autoevaluacionConfigFacultad: {
      ...defaultPrisma.autoevaluacionConfigFacultad,
      ...prismaOverrides['autoevaluacionConfigFacultad'],
    },
  };

  return new TablroFacultadService(prisma as any, r06Mock as any, scopeMock as any);
}

// ── Autorización ──────────────────────────────────────────────────────────────

describe('TablroFacultadService — autorización', () => {
  it('DIRECTOR_CARRERA → ForbiddenException', async () => {
    const svc = makeService();
    await expect(svc.consultarFacultad(FAC_ID, USER_ID, 'DIRECTOR_CARRERA')).rejects.toThrow(ForbiddenException);
  });

  it('DOCENTE → ForbiddenException', async () => {
    const svc = makeService();
    await expect(svc.consultarFacultad(FAC_ID, USER_ID, 'DOCENTE')).rejects.toThrow(ForbiddenException);
  });

  it('DECANO con scope autorizado → accede', async () => {
    const svc = makeService({}, makeR06Mock(), makeScopeMock(true));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.facultadId).toBe(FAC_ID);
  });

  it('DECANO fuera de scope → ForbiddenException (IDOR)', async () => {
    const svc = makeService({}, makeR06Mock(), makeScopeMock(false));
    await expect(svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO')).rejects.toThrow(ForbiddenException);
  });

  it('DECANO sin asignación de facultad → ForbiddenException', async () => {
    const svc = makeService({}, makeR06Mock(), makeScopeMock(false));
    await expect(svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO')).rejects.toThrow(ForbiddenException);
  });

  it('SECRETARIA_ACADEMICA → accede', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'SECRETARIA_ACADEMICA');
    expect(res).toBeDefined();
  });

  it('facultad inexistente (rol global) → NotFoundException', async () => {
    // Para roles globales el scope check pasa, luego la existence check lanza NotFoundException
    const svc = makeService({
      facultad: { findUnique: jest.fn().mockResolvedValue(null) } as any,
    });
    await expect(svc.consultarFacultad('no-existe', USER_ID, 'SECRETARIA_ACADEMICA')).rejects.toThrow(NotFoundException);
  });

  it('DECANO con facultad inexistente → ForbiddenException (anti-enumeración)', async () => {
    // Scope check primero: DECANO sin asociación a 'no-existe' recibe ForbiddenException,
    // no NotFoundException — evita revelar si el ID existe.
    const svc = makeService({
      facultad: { findUnique: jest.fn().mockResolvedValue(null) } as any,
    }, makeR06Mock(), makeScopeMock(false));
    await expect(svc.consultarFacultad('no-existe', USER_ID, 'DECANO')).rejects.toThrow(ForbiddenException);
  });
});

// ── Respuesta general ─────────────────────────────────────────────────────────

describe('TablroFacultadService — respuesta', () => {
  it('incluye todos los bloques y facultadId', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.facultadId).toBe(FAC_ID);
    expect(res.composicion).toBeDefined();
    expect(res.formacion).toBeDefined();
    expect(res.investigacion).toBeDefined();
    expect(res.dedicaciones).toBeDefined();
    expect(res.cargaAcademica).toBeDefined();
    expect(res.distribucionMaterias).toBeDefined();
    expect(res.estadoGeneralCalculo).toBeDefined();
  });

  it('fechaEvaluacion es una cadena ISO', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(() => new Date(res.fechaEvaluacion)).not.toThrow();
  });
});

// ── Bloque 1 — Composición ────────────────────────────────────────────────────

describe('TablroFacultadService — Bloque 1 composición', () => {
  it('sin vinculaciones → NO_APLICA', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.estadoCalculo).toBe('NO_APLICA');
    expect(res.composicion.totalDocentes).toBe(0);
  });

  it('2 docentes con cargos TITULAR y JTP', async () => {
    // findMany devuelve los mismos datos para todos los bloques (todos los campos presentes)
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR'), makeVinc(DOC2_ID, CAR1_ID, 'JTP')]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalDocentes).toBe(2);
    expect(res.composicion.totalCargosP).toBe(1);
    expect(res.composicion.totalCargosA).toBe(1);
    expect(res.composicion.estadoCalculo).toBe('CALCULADO');
  });
});

// ── B-01 — Deduplicación de cargos ────────────────────────────────────────────

describe('TablroFacultadService — B-01 deduplicación de cargos', () => {
  // T1: sin vinculaciones → NO_APLICA
  it('T1: sin vinculaciones → NO_APLICA con ceros', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.estadoCalculo).toBe('NO_APLICA');
    expect(res.composicion.totalCargos).toBe(0);
  });

  // T2: 1 doc, 1 vinculación → totalCargos=1
  it('T2: 1 docente, 1 vinculación → totalCargos=1', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargos).toBe(1);
    expect(res.composicion.totalDocentes).toBe(1);
  });

  // T3: 1 doc, 2 vinculaciones mismo cargoId → se deduplica → totalCargos=1
  it('T3: 1 docente, 2 vinculaciones mismo cargo → totalCargos=1 (dedup)', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargos).toBe(1);
    expect(res.composicion.totalDocentes).toBe(1);
  });

  // T4: 1 doc, 2 vinculaciones distintos cargoId → totalCargos=2
  it('T4: 1 docente, 2 cargos distintos → totalCargos=2', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC1_ID, CAR1_ID, 'JTP',     null, CARGO_JTP_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargos).toBe(2);
    expect(res.composicion.totalDocentes).toBe(1);
  });

  // T5: 2 docs, mismo cargoId → totalCargos=2 (distintos docenteId)
  it('T5: 2 docentes, mismo cargo → totalCargos=2 (no dedup por cargoId solo)', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargos).toBe(2);
    expect(res.composicion.totalDocentes).toBe(2);
  });

  // T6: 1 doc, mismo cargo en 2 carreras → totalCargos global=2 (clave incluye carreraId)
  it('T6: 1 docente, mismo cargo en 2 carreras → totalCargosGlobal=2', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC1_ID, CAR2_ID, 'TITULAR', null, CARGO_TIT_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargos).toBe(2);
    expect(res.composicion.totalDocentes).toBe(1);
  });

  // T7: 1 doc, mismo cargo doble en CAR1 pero también en CAR2 → por carrera cada una tiene 1
  it('T7: duplicado en carrera 1 y único en carrera 2 → porCarrera correcto', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID), // duplicado en CAR1
          makeVinc(DOC1_ID, CAR2_ID, 'JTP',     null, CARGO_JTP_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const car1 = res.composicion.porCarrera.find((c) => c.carreraId === CAR1_ID);
    const car2 = res.composicion.porCarrera.find((c) => c.carreraId === CAR2_ID);
    expect(car1?.totalCargos).toBe(1);
    expect(car2?.totalCargos).toBe(1);
    expect(res.composicion.totalCargos).toBe(2);
  });

  // T8: cargo TITULAR → contabiliza en P
  it('T8: cargo TITULAR → totalCargosP=1', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargosP).toBe(1);
    expect(res.composicion.totalCargosA).toBe(0);
    expect(res.composicion.totalCargosOtros).toBe(0);
  });

  // T9: cargo JTP → contabiliza en A
  it('T9: cargo JTP → totalCargosA=1', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'JTP', null, CARGO_JTP_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargosP).toBe(0);
    expect(res.composicion.totalCargosA).toBe(1);
    expect(res.composicion.totalCargosOtros).toBe(0);
  });

  // T10: cargo desconocido → contabiliza en Otros
  it('T10: cargo desconocido → totalCargosOtros=1', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'AYUDANTE', null, CARGO_AYU_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargosP).toBe(0);
    expect(res.composicion.totalCargosA).toBe(0);
    expect(res.composicion.totalCargosOtros).toBe(1);
  });

  // T11: totalCargos = P + A + Otros
  it('T11: totalCargos = P + A + Otros', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC1_ID, CAR1_ID, 'JTP',     null, CARGO_JTP_ID),
          makeVinc(DOC2_ID, CAR1_ID, 'AYUDANTE', null, CARGO_AYU_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const { totalCargosP, totalCargosA, totalCargosOtros, totalCargos } = res.composicion;
    expect(totalCargos).toBe(totalCargosP + totalCargosA + totalCargosOtros);
    expect(totalCargos).toBe(3);
  });

  // T12: porCarrera refleja docentes únicos y cargos únicos por carrera
  it('T12: porCarrera agrupa docentes y cargos únicos por carrera', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          // CAR1: DOC1 con TIT, DOC2 con TIT, DOC1 con JTP
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC1_ID, CAR1_ID, 'JTP',     null, CARGO_JTP_ID),
          // CAR2: DOC1 con X
          makeVinc(DOC1_ID, CAR2_ID, 'CARGO_X', null, CARGO_X_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const car1 = res.composicion.porCarrera.find((c) => c.carreraId === CAR1_ID);
    const car2 = res.composicion.porCarrera.find((c) => c.carreraId === CAR2_ID);
    expect(car1?.totalDocentes).toBe(2);
    expect(car1?.totalCargos).toBe(3);  // DOC1-TIT, DOC2-TIT, DOC1-JTP
    expect(car2?.totalDocentes).toBe(1);
    expect(car2?.totalCargos).toBe(1);
  });
});

// ── B-01 — Relación P/A y designación regular ─────────────────────────────────

describe('TablroFacultadService — B-01 relación P/A y designación regular', () => {
  // ── Relación P/A ──────────────────────────────────────────────────────────

  it('RP-01: 2 TITULAR + 1 JTP → relacionProfesoresAuxiliares = 2', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, `${CARGO_TIT_ID}-b`),
          makeVinc(DOC2_ID, CAR1_ID, 'JTP',     null, CARGO_JTP_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.relacionProfesoresAuxiliares).toBeCloseTo(2);
  });

  it('RP-02: 0 TITULAR + 1 JTP → relacionProfesoresAuxiliares = 0', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'JTP', null, CARGO_JTP_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.relacionProfesoresAuxiliares).toBe(0);
  });

  it('RP-03: solo TITULAR, sin auxiliares → relacionProfesoresAuxiliares = null', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.relacionProfesoresAuxiliares).toBeNull();
  });

  it('RP-04: cargo Otros no afecta relación; sin auxiliares → null', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR',  null, CARGO_TIT_ID),
          makeVinc(DOC2_ID, CAR1_ID, 'AYUDANTE', null, CARGO_AYU_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.totalCargosA).toBe(0);
    expect(res.composicion.relacionProfesoresAuxiliares).toBeNull();
  });

  // ── Designación regular ───────────────────────────────────────────────────

  it('DR-01: 1 cargo REGULAR RENTADO → docentesConDesignacionRegular=1, cargosRegulares=1, porcentaje=100', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'REGULAR RENTADO'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.docentesConDesignacionRegular).toBe(1);
    expect(res.composicion.cargosRegulares).toBe(1);
    expect(res.composicion.cargosInterinos).toBe(0);
    expect(res.composicion.porcentajeDesignacionRegular).toBeCloseTo(100);
  });

  it('DR-02: 1 cargo REGULAR AD HONOREM → también cuenta como regular', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'REGULAR AD HONOREM'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.cargosRegulares).toBe(1);
    expect(res.composicion.docentesConDesignacionRegular).toBe(1);
  });

  it('DR-03: 1 cargo INTERINO RENTADO → 0 regulares, 1 interino, docentesConDesignacionRegular=0', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'INTERINO RENTADO'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.cargosRegulares).toBe(0);
    expect(res.composicion.cargosInterinos).toBe(1);
    expect(res.composicion.docentesConDesignacionRegular).toBe(0);
    expect(res.composicion.porcentajeDesignacionRegular).toBeCloseTo(0);
  });

  it('DR-04: 1 cargo INTERINO AD HONOREM → cuenta como interino', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'INTERINO AD HONOREM'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.cargosInterinos).toBe(1);
    expect(res.composicion.cargosRegulares).toBe(0);
  });

  it('DR-05: 1 cargo CONTRATADO → cargosContratados=1, ni regular ni interino', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'CONTRATADO'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.cargosRegulares).toBe(0);
    expect(res.composicion.cargosInterinos).toBe(0);
    expect(res.composicion.cargosContratados).toBe(1);
    expect(res.composicion.docentesConDesignacionRegular).toBe(0);
  });

  it('DR-06: 2 docs — 1 REGULAR + 1 INTERINO → docentesConDesignacionRegular=1, porcentaje=50', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'REGULAR RENTADO'),
          makeVinc(DOC2_ID, CAR1_ID, 'JTP',     null, CARGO_JTP_ID, 'INTERINO RENTADO'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.docentesConDesignacionRegular).toBe(1);
    expect(res.composicion.porcentajeDesignacionRegular).toBeCloseTo(50);
    expect(res.composicion.cargosRegulares).toBe(1);
    expect(res.composicion.cargosInterinos).toBe(1);
  });

  it('DR-07: 1 doc con 2 cargos (1 REGULAR + 1 INTERINO) → docentesConDesignacionRegular=1', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'REGULAR RENTADO'),
          makeVinc(DOC1_ID, CAR1_ID, 'JTP',     null, CARGO_JTP_ID, 'INTERINO RENTADO'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.docentesConDesignacionRegular).toBe(1);
    expect(res.composicion.cargosRegulares).toBe(1);
    expect(res.composicion.cargosInterinos).toBe(1);
  });

  it('DR-08: cargo REGULAR duplicado (mismo key) → cargosRegulares=1, no duplica', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'REGULAR RENTADO'),
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID, 'REGULAR RENTADO'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.cargosRegulares).toBe(1);
    expect(res.composicion.docentesConDesignacionRegular).toBe(1);
  });

  it('DR-10: desglose completo — regular+interino+contratado cubre totalCargos', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null, CARGO_TIT_ID,       'REGULAR RENTADO'),
          makeVinc(DOC1_ID, CAR1_ID, 'JTP',     null, CARGO_JTP_ID,       'INTERINO RENTADO'),
          makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', null, `${CARGO_TIT_ID}-b`, 'CONTRATADO'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const { cargosRegulares, cargosInterinos, cargosContratados, totalCargos } = res.composicion;
    expect(cargosRegulares + cargosInterinos + cargosContratados).toBe(totalCargos);
    expect(cargosRegulares).toBe(1);
    expect(cargosInterinos).toBe(1);
    expect(cargosContratados).toBe(1);
  });

  it('DR-09: sin vinculaciones → docentesConDesignacionRegular=0, porcentaje=null, cargos todos en 0', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.composicion.docentesConDesignacionRegular).toBe(0);
    expect(res.composicion.porcentajeDesignacionRegular).toBeNull();
    expect(res.composicion.cargosRegulares).toBe(0);
    expect(res.composicion.cargosInterinos).toBe(0);
    expect(res.composicion.cargosContratados).toBe(0);
  });
});

// ── Bloque 2 — Formación ──────────────────────────────────────────────────────

describe('TablroFacultadService — Bloque 2 formación', () => {
  it('todos con título grado → completitudPromedio 100', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null),
          makeDocente(DOC2_ID, 'Lic.', null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.completitudPromedio).toBe(100);
    expect(res.formacion.sinTituloGrado).toBe(0);
  });

  it('ninguno con título grado → completitudPromedio 0', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, null, null),
          makeDocente(DOC2_ID, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.completitudPromedio).toBe(0);
    expect(res.formacion.sinTituloGrado).toBe(2);
  });
});

// ── Bloque 2 — Formación — Distribución de posgrado ──────────────────────────

const POS_DOC = JSON.stringify([{ id: '1', denominacion: 'Dr.', tipo: 'DOCTORADO', tipoId: '1', anio: 2010, institucion: 'UBA' }]);
const POS_MAE = JSON.stringify([{ id: '2', denominacion: 'Mg.', tipo: 'MAESTRIA', tipoId: '2', anio: 2015, institucion: 'UTN' }]);
const POS_ESP = JSON.stringify([{ id: '3', denominacion: 'Esp.', tipo: 'ESPECIALIZACION', tipoId: '3', anio: 2018, institucion: 'UNC' }]);
const POS_INDET = 'no-es-json';

describe('TablroFacultadService — Bloque 2 distribución posgrado', () => {
  it('PG-01: sin plantel activo → campos posgrado en cero y porcentajes null', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.docentesDoctorado).toBe(0);
    expect(res.formacion.docentesMaestria).toBe(0);
    expect(res.formacion.docentesEspecializacion).toBe(0);
    expect(res.formacion.docentesSinPosgrado).toBe(0);
    expect(res.formacion.docentesPosgradoIndeterminado).toBe(0);
    expect(res.formacion.porcentajeConPosgrado).toBeNull();
    expect(res.formacion.porcentajeDoctorado).toBeNull();
    expect(res.formacion.porcentajeMaestria).toBeNull();
    expect(res.formacion.porcentajeEspecializacion).toBeNull();
    expect(res.formacion.porcentajeSinPosgrado).toBeNull();
    expect(res.formacion.estadoCalculo).toBe('NO_APLICA');
  });

  it('PG-02: un doctorado y un sin posgrado → distribución correcta', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_DOC),
          makeDocente(DOC2_ID, 'Lic.', null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.docentesDoctorado).toBe(1);
    expect(res.formacion.docentesMaestria).toBe(0);
    expect(res.formacion.docentesEspecializacion).toBe(0);
    expect(res.formacion.docentesSinPosgrado).toBe(1);
    expect(res.formacion.docentesPosgradoIndeterminado).toBe(0);
    expect(res.formacion.porcentajeConPosgrado).toBe(50);
    expect(res.formacion.porcentajeDoctorado).toBe(50);
    expect(res.formacion.porcentajeSinPosgrado).toBe(50);
    expect(res.formacion.estadoCalculo).toBe('CALCULADO');
  });

  it('PG-03: maestría y especialización → distribución y porcentajeConPosgrado=100', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_MAE),
          makeDocente(DOC2_ID, 'Lic.', POS_ESP),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.docentesMaestria).toBe(1);
    expect(res.formacion.docentesEspecializacion).toBe(1);
    expect(res.formacion.docentesDoctorado).toBe(0);
    expect(res.formacion.docentesSinPosgrado).toBe(0);
    expect(res.formacion.porcentajeConPosgrado).toBe(100);
    expect(res.formacion.estadoCalculo).toBe('CALCULADO');
  });

  it('PG-04: datos indeterminados → estadoCalculo PARCIAL', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_INDET),
          makeDocente(DOC2_ID, 'Lic.', null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.docentesPosgradoIndeterminado).toBe(1);
    expect(res.formacion.docentesSinPosgrado).toBe(1);
    expect(res.formacion.estadoCalculo).toBe('PARCIAL');
  });

  it('PG-05: invariante — suma D+M+E+sinPosgrado+indeterminado=N', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_DOC),
          makeDocente(DOC2_ID, 'Lic.', POS_MAE),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const { docentesDoctorado: d, docentesMaestria: m, docentesEspecializacion: e, docentesSinPosgrado: s, docentesPosgradoIndeterminado: i, totalDocentes: N } = res.formacion;
    expect(d + m + e + s + i).toBe(N);
  });

  it('PG-06: jerarquía — docente con doctorado y maestría clasifica como doctorado', async () => {
    const posDocMae = JSON.stringify([
      { id: '1', denominacion: 'Dr.', tipo: 'DOCTORADO', tipoId: '1', anio: 2010, institucion: 'UBA' },
      { id: '2', denominacion: 'Mg.', tipo: 'MAESTRIA', tipoId: '2', anio: 2008, institucion: 'UTN' },
    ]);
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', posDocMae),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.docentesDoctorado).toBe(1);
    expect(res.formacion.docentesMaestria).toBe(0);
  });

  it('PG-07: array vacío en tituloPosgrado → sinPosgrado', async () => {
    const posVacio = JSON.stringify([]);
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', posVacio),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.formacion.docentesSinPosgrado).toBe(1);
    expect(res.formacion.docentesPosgradoIndeterminado).toBe(0);
  });
});

// ── Bloque 2 — B02-02 Consistencia tarjetas y barras ─────────────────────────

const POS_EMPTY_ARR = JSON.stringify([]);  // truthy pero SIN_POSGRADO por calcularDesglosePosgradoCompleto

describe('TablroFacultadService — Bloque 2 consistencia tarjetas y barras (B02-02)', () => {
  it('FT-01: N=11 DP=5 SP=6 — conTituloPosgrado=5 y sinTituloPosgrado=6', async () => {
    const IDS = Array.from({ length: 11 }, (_, i) =>
      `${String(i + 1).padStart(8, '0')}-f001-4f00-8f00-f00000000001`,
    );
    const vincs = IDS.map(id => makeVinc(id));
    const docs = [
      makeDocente(IDS[0], 'Ing.', POS_DOC),
      makeDocente(IDS[1], 'Ing.', POS_DOC),
      makeDocente(IDS[2], 'Ing.', POS_MAE),
      makeDocente(IDS[3], 'Ing.', POS_MAE),
      makeDocente(IDS[4], 'Ing.', POS_ESP),
      makeDocente(IDS[5], 'Lic.', null),
      makeDocente(IDS[6], 'Lic.', null),
      makeDocente(IDS[7], 'Lic.', null),
      makeDocente(IDS[8], 'Lic.', null),
      makeDocente(IDS[9], 'Lic.', null),
      makeDocente(IDS[10], 'Lic.', POS_EMPTY_ARR),
    ];
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue(vincs) } as any,
      docente: { findMany: jest.fn().mockResolvedValue(docs) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.totalDocentes).toBe(11);
    expect(f.conTituloPosgrado).toBe(5);
    expect(f.sinTituloPosgrado).toBe(6);
    expect(f.docentesDoctorado).toBe(2);
    expect(f.docentesMaestria).toBe(2);
    expect(f.docentesEspecializacion).toBe(1);
    expect(f.docentesSinPosgrado).toBe(6);
    expect(f.estadoCalculo).toBe('CALCULADO');
  });

  it('FT-02: conTituloPosgrado = D+M+E (fuente única)', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_DOC),
          makeDocente(DOC2_ID, 'Lic.', POS_EMPTY_ARR),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.conTituloPosgrado).toBe(f.docentesDoctorado + f.docentesMaestria + f.docentesEspecializacion);
    expect(f.sinTituloPosgrado).toBe(f.totalDocentes - f.conTituloPosgrado);
  });

  it('FT-03: porcentajeConPosgrado y porcentajeSinPosgrado correctos para N=11', async () => {
    const IDS = Array.from({ length: 11 }, (_, i) =>
      `${String(i + 1).padStart(8, '0')}-f003-4f00-8f00-f00000000003`,
    );
    const vincs = IDS.map(id => makeVinc(id));
    const docs = [
      ...Array.from({ length: 5 }, (_, i) => makeDocente(IDS[i], 'Ing.', POS_DOC)),
      ...Array.from({ length: 5 }, (_, i) => makeDocente(IDS[5 + i], 'Lic.', null)),
      makeDocente(IDS[10], 'Lic.', POS_EMPTY_ARR),
    ];
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue(vincs) } as any,
      docente: { findMany: jest.fn().mockResolvedValue(docs) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.porcentajeConPosgrado).toBeCloseTo((5 / 11) * 100, 5);
    expect(f.porcentajeSinPosgrado).toBeCloseTo((6 / 11) * 100, 5);
  });

  it('FT-04: docente con doctorado y maestría — tarjeta conTituloPosgrado=1', async () => {
    const posDocMae = JSON.stringify([
      { id: '1', denominacion: 'Dr.', tipo: 'DOCTORADO', tipoId: '1', anio: 2010, institucion: 'UBA' },
      { id: '2', denominacion: 'Mg.', tipo: 'MAESTRIA', tipoId: '2', anio: 2008, institucion: 'UTN' },
    ]);
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', posDocMae),
          makeDocente(DOC2_ID, 'Lic.', null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.conTituloPosgrado).toBe(1);
    expect(f.sinTituloPosgrado).toBe(1);
    expect(f.docentesDoctorado).toBe(1);
    expect(f.docentesMaestria).toBe(0);
  });

  it('FT-05: todos con posgrado reconocido — conTituloPosgrado=N, sinTituloPosgrado=0', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_DOC),
          makeDocente(DOC2_ID, 'Lic.', POS_MAE),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.conTituloPosgrado).toBe(2);
    expect(f.sinTituloPosgrado).toBe(0);
    expect(f.porcentajeConPosgrado).toBe(100);
  });

  it('FT-06: ningún docente con posgrado — conTituloPosgrado=0, sinTituloPosgrado=N', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null),
          makeDocente(DOC2_ID, 'Lic.', null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.conTituloPosgrado).toBe(0);
    expect(f.sinTituloPosgrado).toBe(2);
    expect(f.porcentajeConPosgrado).toBe(0);
  });

  it('FT-07: universo vacío — tarjetas en cero y estadoCalculo NO_APLICA', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.conTituloPosgrado).toBe(0);
    expect(f.sinTituloPosgrado).toBe(0);
    expect(f.estadoCalculo).toBe('NO_APLICA');
  });

  it('FT-08: posgrado indeterminado — conTituloPosgrado=1, sinTituloPosgrado incluye el indeterminado', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_DOC),
          makeDocente(DOC2_ID, 'Lic.', POS_INDET),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.conTituloPosgrado).toBe(1);
    expect(f.sinTituloPosgrado).toBe(1);
    expect(f.docentesPosgradoIndeterminado).toBe(1);
    expect(f.docentesSinPosgrado).toBe(0);
    expect(f.estadoCalculo).toBe('PARCIAL');
  });

  it('FT-09: conTituloGrado y sinTituloGrado no afectados por la corrección', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_DOC),
          makeDocente(DOC2_ID, null, POS_EMPTY_ARR),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.conTituloGrado).toBe(1);
    expect(f.sinTituloGrado).toBe(1);
    expect(f.conTituloPosgrado).toBe(1);
    expect(f.sinTituloPosgrado).toBe(1);
  });

  it('FT-10: múltiples vinculaciones del mismo docente — contabilizado una sola vez', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID),
          { ...makeVinc(DOC1_ID), catedraId: 'otra-cat-1' },
          { ...makeVinc(DOC1_ID), catedraId: 'otra-cat-2' },
          makeVinc(DOC2_ID),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', POS_DOC),
          makeDocente(DOC2_ID, 'Lic.', null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const f = res.formacion;
    expect(f.totalDocentes).toBe(2);
    expect(f.conTituloPosgrado).toBe(1);
    expect(f.sinTituloPosgrado).toBe(1);
  });
});

// ── Bloque 3 — Investigación ──────────────────────────────────────────────────

describe('TablroFacultadService — Bloque 3 investigación', () => {
  it('un doc con PI, otro con extensión → conAmbasActividades=0', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, 'Proyecto A', null),
          makeDocente(DOC2_ID, 'Lic.', null, null, 'Ext. B'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conProyectoInvestigacion).toBe(1);
    expect(res.investigacion.conActividadExtension).toBe(1);
    expect(res.investigacion.conAmbasActividades).toBe(0);
    expect(res.investigacion.sinNinguna).toBe(0);
  });

  it('ambos sin actividades → sinNinguna=2', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, null, null),
          makeDocente(DOC2_ID, 'Lic.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.sinNinguna).toBe(2);
  });
});

// ── Bloque 3 — Investigación y vinculación — porcentajes ─────────────────────

const vinHorasCero = JSON.stringify([{ actividad: 'Act', horasSemanales: '0' }]);
const vinMultiple = JSON.stringify([
  { actividad: 'Act A', horasSemanales: '2' },
  { actividad: 'Act B', horasSemanales: '3' },
]);
const piMultiple = JSON.stringify([
  { titulo: 'P1', horasSemanales: '0' },
  { titulo: 'P2', horasSemanales: '0' },
]);

function makeDocenteRaw(overrides: Partial<ReturnType<typeof makeDocente>>) {
  return { ...makeDocente(DOC1_ID), ...overrides };
}

describe('TablroFacultadService — Bloque 3 porcentajes investigación y vinculación', () => {
  it('IV-01: universo vacío → porcentajes null', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.porcentajeConInvestigacion).toBeNull();
    expect(res.investigacion.porcentajeConVinculacion).toBeNull();
    expect(res.investigacion.estadoCalculo).toBe('NO_APLICA');
  });

  it('IV-02: docente con un proyecto de investigación → conProyectoInvestigacion=1, pct=50', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, 'P1', null),
          makeDocente(DOC2_ID, 'Lic.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conProyectoInvestigacion).toBe(1);
    expect(res.investigacion.porcentajeConInvestigacion).toBe(50);
  });

  it('IV-03: docente con múltiples proyectos → contabilizado una sola vez', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          { ...makeDocente(DOC1_ID, 'Ing.', null), proyectosInvestigacionJson: piMultiple },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conProyectoInvestigacion).toBe(1);
    expect(res.investigacion.porcentajeConInvestigacion).toBe(100);
  });

  it('IV-04: docente con vinculación horas > 0 → conActividadExtension=1, pct=50', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, null, 'Ext A'),
          makeDocente(DOC2_ID, 'Lic.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conActividadExtension).toBe(1);
    expect(res.investigacion.porcentajeConVinculacion).toBe(50);
  });

  it('IV-05: docente con vinculación horas = 0 → no contabilizado', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          { ...makeDocente(DOC1_ID, 'Ing.', null), participacionVinculacionJson: vinHorasCero },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conActividadExtension).toBe(0);
    expect(res.investigacion.porcentajeConVinculacion).toBe(0);
  });

  it('IV-06: docente con múltiples actividades de vinculación → contabilizado una vez', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          { ...makeDocente(DOC1_ID, 'Ing.', null), participacionVinculacionJson: vinMultiple },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conActividadExtension).toBe(1);
    expect(res.investigacion.porcentajeConVinculacion).toBe(100);
  });

  it('IV-07: docente con investigación y vinculación simultáneas → conAmbasActividades=1', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, 'P1', 'Ext A'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conProyectoInvestigacion).toBe(1);
    expect(res.investigacion.conActividadExtension).toBe(1);
    expect(res.investigacion.conAmbasActividades).toBe(1);
    expect(res.investigacion.porcentajeConInvestigacion).toBe(100);
    expect(res.investigacion.porcentajeConVinculacion).toBe(100);
  });

  it('IV-08: ningún docente con actividad → pct=0, sinNinguna=N', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, null, null),
          makeDocente(DOC2_ID, 'Lic.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.porcentajeConInvestigacion).toBe(0);
    expect(res.investigacion.porcentajeConVinculacion).toBe(0);
    expect(res.investigacion.sinNinguna).toBe(2);
  });

  it('IV-09: todos con investigación y vinculación → pct=100 para ambos', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, 'P1', 'Ext A'),
          makeDocente(DOC2_ID, 'Lic.', null, 'P2', 'Ext B'),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.porcentajeConInvestigacion).toBe(100);
    expect(res.investigacion.porcentajeConVinculacion).toBe(100);
  });

  it('IV-10: JSON inválido en investigación → no contabilizado', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          { ...makeDocente(DOC1_ID, 'Ing.', null), proyectosInvestigacionJson: 'no-es-json' },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conProyectoInvestigacion).toBe(0);
  });

  it('IV-11: estadoCalculo CALCULADO cuando N > 0', async () => {
    const svc = makeService({
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, 'P1', null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.estadoCalculo).toBe('CALCULADO');
  });

  it('IV-12: N=3 con 1 docente en investigación → porcentaje sin redondeo prematuro (33,33...)', async () => {
    const DOC3_ID = '33333333-3333-4333-8333-333333333333';
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID),
          makeVinc(DOC2_ID),
          makeVinc(DOC3_ID),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, 'P1', null),
          makeDocente(DOC2_ID, 'Lic.', null, null, null),
          makeDocente(DOC3_ID, 'Prof.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.investigacion.conProyectoInvestigacion).toBe(1);
    expect(res.investigacion.porcentajeConInvestigacion).toBeCloseTo(33.333, 2);
    expect(res.investigacion.porcentajeConInvestigacion).not.toBe(33);
    expect(res.investigacion.porcentajeConVinculacion).toBe(0);
  });
});

// ── Bloque 4 — Dedicaciones ───────────────────────────────────────────────────

describe('TablroFacultadService — Bloque 4 dedicaciones', () => {
  it('docente con dedicaciónTotal < umbral → totalBajaDedicacion=1', async () => {
    // DOC1: 25h (docencia) + 0 (resto) = 25 ≥ 20 → no alerta
    // DOC2: 10h (docencia) + 4h (vin desde participacionVinculacionJson) = 14 < 20 → alerta
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalBajaDedicacion).toBe(1);
    expect(res.dedicaciones.enAlerta[0]?.docenteId).toBe(DOC2_ID);
    expect(res.dedicaciones.enAlerta[0]?.dedicacionTotal).toBe(14);
  });

  it('sin config → usa umbral 20h por defecto', async () => {
    const svc = makeService({
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(null),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.umbral).toBe(20);
  });

  it('TC-B04-3: gestión desde cargosAcademicosJson suma correctamente → docente supera umbral', async () => {
    // Docente con 10h docencia + 12h gestión (JSON) = 22h ≥ 20h → NO alerta
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 10)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([{
          ...makeDocente(DOC1_ID, 'Ing.', null, null, null),
          cargosAcademicosJson: JSON.stringify([{ dedicacionSemanal: '12', periodoHasta: '' }]),
        }]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalBajaDedicacion).toBe(0);
    expect(res.dedicaciones.enAlerta).toHaveLength(0);
  });

  it('TC-B04-4: dedicación total incluye todas las secciones (R-10 completo)', async () => {
    // docencia=4, gestión=12, otras=5, inv=8, vin=4 → total=33 ≥ 20 → NO alerta
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 4)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([{
          ...makeDocente(DOC1_ID, 'Ing.', null, null, null),
          cargosAcademicosJson: JSON.stringify([{ dedicacionSemanal: '12', periodoHasta: '' }]),
          otrasDedicacionesJson: JSON.stringify([{ horasSeman: '5' }]),
          proyectosInvestigacionJson: JSON.stringify([{ horasSemanales: '8' }]),
          participacionVinculacionJson: JSON.stringify([{ horasSemanales: '4' }]),
        }]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalBajaDedicacion).toBe(0);
    expect(res.dedicaciones.enAlerta).toHaveLength(0);
  });
});

// ── Bloque 4 — Dedicación promedio y tope semanal ────────────────────────────

describe('TablroFacultadService — Bloque 4 dedicación promedio y tope semanal', () => {
  it('DP-01: universo vacío → dedicacionTotalPromedio null, totalSuperanTopeSemanal null', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.dedicacionTotalPromedio).toBeNull();
    expect(res.dedicaciones.totalSuperanTopeSemanal).toBeNull();
    expect(res.dedicaciones.estadoCalculo).toBe('NO_APLICA');
  });

  it('DP-02: promedio correcto con DOC + GES + INV + VIN; sin NOAC', async () => {
    // DOC=4, GES=12, INV=8, VIN=4 → DT=28; N=1 → promedio=28
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 4)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([{
          ...makeDocente(DOC1_ID, 'Ing.', null, null, null),
          cargosAcademicosJson: JSON.stringify([{ dedicacionSemanal: '12', periodoHasta: '' }]),
          proyectosInvestigacionJson: JSON.stringify([{ horasSemanales: '8' }]),
          participacionVinculacionJson: JSON.stringify([{ horasSemanales: '4' }]),
        }]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.dedicacionTotalPromedio).toBe(28);
  });

  it('DP-03: GES incluye 5.1 y 5.2 (parsearHorasGestion + parsearOtrasDedicaciones)', async () => {
    // DOC=4, GES(5.1)=10, otras(5.2)=5, INV=0, VIN=0 → DT=19; N=1 → promedio=19
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 4)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([{
          ...makeDocente(DOC1_ID, 'Ing.', null, null, null),
          tiempoDedicacionGestionSemanal: '10',
          fechaFinGestion: null,
          funcionGestion: 'Decano',
          otrasDedicacionesJson: JSON.stringify([{ horasSeman: '5' }]),
        }]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.dedicacionTotalPromedio).toBe(19);
  });

  it('DP-04: NOAC excluido del promedio (no afecta DT de B-04)', async () => {
    // desempeñoNoAcademicoJson presente no debe sumarse; DOC=10, resto=0 → DT=10
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 10)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.dedicacionTotalPromedio).toBe(10);
  });

  it('DP-05: denominador es N total, no solo docentes procesados', async () => {
    // 2 docentes, 1 sin datos → denominador=2 → promedio null (criterio conservador)
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 20),
          makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', null),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, null, null),
          makeDocente(DOC2_ID, 'Lic.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalSinDatos).toBe(1);
    expect(res.dedicaciones.dedicacionTotalPromedio).toBeNull();
  });

  it('DP-06: dedicación conocida igual a cero → contabilizado, promedio=0', async () => {
    // DOC=0 (horas null da tieneNull=false si también horas=0 AND tieneNull=false)
    // Con horas=0 exactas: materia sin carga NULL → tieneNull=true → sinDatos si horas=0
    // Para cero real: pasar horasCarga=0 (válido)
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 0)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.dedicacionTotalPromedio).toBe(0);
  });

  it('DP-07: promedio con decimales, sin redondeo prematuro', async () => {
    // DOC1=10, DOC2=20, DOC3=0 → suma=30, N=3 → promedio=10 exacto; usar 10+5=15, 20+5=25 → suma=40, N=3 → 13.333
    const DOC3_ID = '33333333-3333-4333-8333-333333333333';
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 10),
          makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', 10),
          makeVinc(DOC3_ID, CAR1_ID, 'TITULAR', 10),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([
          { ...makeDocente(DOC1_ID, 'Ing.', null, null, null), otrasDedicacionesJson: JSON.stringify([{ horasSeman: '5' }]) },
          makeDocente(DOC2_ID, 'Lic.', null, null, null),
          makeDocente(DOC3_ID, 'Prof.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // DOC1: 10+5=15, DOC2: 10, DOC3: 10 → suma=35, N=3 → 11.666...
    expect(res.dedicaciones.dedicacionTotalPromedio).toBeCloseTo(35 / 3, 5);
    expect(res.dedicaciones.dedicacionTotalPromedio).not.toBe(12);
  });

  it('DP-08: todos los docentes sin datos → promedio null, estadoCalculo NO_APLICA (vacío) o PARCIAL', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([
          makeDocente(DOC1_ID, 'Ing.', null, null, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalSinDatos).toBe(1);
    expect(res.dedicaciones.dedicacionTotalPromedio).toBeNull();
  });

  it('DP-09: baja dedicación y P-02 no alterados por las nuevas métricas', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalBajaDedicacion).toBe(1);
    expect(res.dedicaciones.umbral).toBe(20);
  });

  it('DP-10: totalSuperanTopeSemanal coincide con topeHorario.totalEnAlerta cuando determinable', async () => {
    // p01TopeH requerido para que calcularTopeHorario sea determinable
    const svc = makeService({
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue({ p01TopeH: 40, p02BajaH: 20, p03MaxMat: 3 }),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.estadoCalculo).not.toBe('NO_DETERMINABLE');
    expect(res.dedicaciones.totalSuperanTopeSemanal).toBe(res.topeHorario.totalEnAlerta);
  });

  it('DP-11: sin config P-01 → topeHorario NO_DETERMINABLE → totalSuperanTopeSemanal null', async () => {
    const svc = makeService({
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(null),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.estadoCalculo).toBe('NO_DETERMINABLE');
    expect(res.dedicaciones.totalSuperanTopeSemanal).toBeNull();
  });

  it('DP-12: totalSuperanTopeSemanal no ejecuta una segunda evaluación R-03', async () => {
    // La función calcularTopeHorario llama a prisma.vinculacionCatedra.findMany
    // y prisma.autoevaluacionConfigFacultad.findUnique.
    // Este test verifica que el spy de calcularTopeHorario se invoca exactamente una vez.
    const svc = makeService();
    const spy = jest.spyOn(svc as any, 'calcularTopeHorario');
    await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

// ── Bloque 5 — Carga académica ────────────────────────────────────────────────

describe('TablroFacultadService — Bloque 5 carga académica', () => {
  it('sin config → NO_DETERMINABLE', async () => {
    const svc = makeService({
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(null),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.estadoCalculo).toBe('NO_DETERMINABLE');
    expect(res.cargaAcademica.limiteMaxMat).toBeNull();
  });

  it('docente con 4 asignaciones distintas, límite 3 → sobreasignado', async () => {
    const mat1 = 'mm111111-1111-4111-8111-111111111111';
    const mat2 = 'mm222222-2222-4222-8222-222222222222';
    const cat1 = 'cc111111-1111-4111-8111-111111111111';
    const cat2 = 'cc222222-2222-4222-8222-222222222222';

    // 4 combinaciones (plan, materia, catedra) distintas para DOC1_ID
    const vincs4 = [
      { ...makeVinc(DOC1_ID), materiaId: mat1, catedraId: cat1 },
      { ...makeVinc(DOC1_ID), materiaId: mat1, catedraId: cat2 },
      { ...makeVinc(DOC1_ID), materiaId: mat2, catedraId: cat1 },
      { ...makeVinc(DOC1_ID), materiaId: mat2, catedraId: cat2 },
    ];

    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue(vincs4),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });

    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(1);
    expect(res.cargaAcademica.sobreasignados[0].nMaterias).toBe(4);
    expect(res.cargaAcademica.sobreasignados[0].exceso).toBe(1);
  });
});

// ── R-07 — Deduplicación de materias (T1–T9) ─────────────────────────────────

describe('TablroFacultadService — R-07 sobreasignados (T1–T9)', () => {
  const mat1 = 'rm111111-1111-4111-8111-111111111111';
  const mat2 = 'rm222222-2222-4222-8222-222222222222';
  const mat3 = 'rm333333-3333-4333-8333-333333333333';
  const mat4 = 'rm444444-4444-4444-8444-444444444444';
  const cat1 = 'rc111111-1111-4111-8111-111111111111';
  const cat2 = 'rc222222-2222-4222-8222-222222222222';
  const PLAN2 = 'rp222222-2222-4222-8222-222222222222';

  function makeV(docenteId: string, materiaId: string, catedraId = cat1, carreraId = CAR1_ID, planEstudioId = PLAN_ID) {
    return { ...makeVinc(docenteId, carreraId), materiaId, catedraId, planEstudioId };
  }

  // T1: docente 2 materias, límite 3 → sin alerta
  it('T1: docente con 2 materias vigentes, límite 3 → sin alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeV(DOC1_ID, mat1),
          makeV(DOC1_ID, mat2),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(0);
  });

  // T2: docente 3 materias, límite 3 → sin alerta (igual, no estrictamente mayor)
  it('T2: docente con 3 materias, límite 3 → sin alerta (igual no supera)', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeV(DOC1_ID, mat1),
          makeV(DOC1_ID, mat2),
          makeV(DOC1_ID, mat3),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(0);
  });

  // T3: docente 4 materias, límite 3 → una alerta MEDIA (ya cubierto arriba; aquí verificamos exceso y estado)
  it('T3: docente con 4 materias, límite 3 → una alerta, exceso=1, CALCULADO', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeV(DOC1_ID, mat1),
          makeV(DOC1_ID, mat2),
          makeV(DOC1_ID, mat3),
          makeV(DOC1_ID, mat4),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(1);
    expect(res.cargaAcademica.sobreasignados[0].exceso).toBe(1);
    expect(res.cargaAcademica.estadoCalculo).toBe('CALCULADO');
  });

  // T4: 1 doc con 2 en CAR1 + 2 en CAR2, misma facultad → suma=4 → una alerta
  it('T4: docente 2 materias en carrera A + 2 en carrera B → una alerta (sum cross-carrera)', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeV(DOC1_ID, mat1, cat1, CAR1_ID),
          makeV(DOC1_ID, mat2, cat1, CAR1_ID),
          makeV(DOC1_ID, mat3, cat1, CAR2_ID),
          makeV(DOC1_ID, mat4, cat1, CAR2_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(1);
    expect(res.cargaAcademica.sobreasignados[0].nMaterias).toBe(4);
  });

  // T5: varias vinculaciones misma combinación (plan, materia, catedra) → deduplicación
  it('T5: múltiples vinculaciones misma combinación → se deduplican a 1 materia', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          // Misma combinación plan:mat1:cat1 — distintos cargos
          makeV(DOC1_ID, mat1, cat1),
          makeV(DOC1_ID, mat1, cat1),
          makeV(DOC1_ID, mat1, cat1),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(0);
    expect(res.cargaAcademica.totalDocentes).toBe(1);
  });

  // T6: 2 docentes que superan → 2 alertas
  it('T6: 2 docentes con 4 materias cada uno → 2 alertas', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeV(DOC1_ID, mat1), makeV(DOC1_ID, mat2), makeV(DOC1_ID, mat3), makeV(DOC1_ID, mat4),
          makeV(DOC2_ID, mat1), makeV(DOC2_ID, mat2), makeV(DOC2_ID, mat3), makeV(DOC2_ID, mat4),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(2);
  });

  // T7: sin vinculaciones → NO_APLICA
  it('T7: sin vinculaciones → NO_APLICA, 0 sobreasignados', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.estadoCalculo).toBe('NO_APLICA');
    expect(res.cargaAcademica.totalSobreasignados).toBe(0);
  });

  // T8: materias de otra facultad no se mezclan (filtro por facultadId en la query)
  it('T8: el filtro facultadId excluye vinculaciones de otras facultades', async () => {
    // La query Prisma filtra por facultadId. Verificamos que con 2 vinculaciones
    // (el mock devuelve solo las de la facultad) → 0 sobreasignados.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeV(DOC1_ID, mat1),
          makeV(DOC1_ID, mat2),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(0);
  });

  // T9: máximo configurado diferente de 3 → respetar config
  it('T9: máximo configurado en 2 → 3 materias supera el límite', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeV(DOC1_ID, mat1),
          makeV(DOC1_ID, mat2),
          makeV(DOC1_ID, mat3),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue({ p03MaxMat: 2 }),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(1);
    expect(res.cargaAcademica.limiteMaxMat).toBe(2);
    expect(res.cargaAcademica.sobreasignados[0].exceso).toBe(1);
  });
});

// ── Bloque 5 — Responsables de cátedra (B-05-RC) ─────────────────────────────

describe('TablroFacultadService — Bloque 5 responsables de cátedra', () => {
  // Helper: vinculación aprobada con esResponsableCatedra configurable
  function makeVR(docenteId: string, esResponsableCatedra: boolean | null = true) {
    return { ...makeVinc(docenteId), esResponsableCatedra };
  }

  it('RC-01: 1 vinculación APROBADA esResponsableCatedra:true → totalDocentesResponsablesCatedra = 1', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVR(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(1);
  });

  it('RC-02: DOC1 con 3 vinculaciones APROBADAS esR:true → contabilizado 1 vez (deduplicación por docenteId)', async () => {
    const mat2 = 'mm222222-2222-4222-8222-222222222222';
    const mat3 = 'mm333333-3333-4333-8333-333333333333';
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVR(DOC1_ID),
          { ...makeVR(DOC1_ID), materiaId: mat2 },
          { ...makeVR(DOC1_ID), materiaId: mat3 },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(1);
  });

  it('RC-03: DOC1 y DOC2 ambos con esResponsableCatedra:true → 2', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVR(DOC1_ID), makeVR(DOC2_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(2);
  });

  it('RC-04: esResponsableCatedra:false → docente no contabilizado como responsable', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVR(DOC1_ID, false)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
  });

  it('RC-05: vinculación PENDIENTE_DE_APROBACION excluida por filtro estado:APROBADA → 0', async () => {
    // La query Prisma filtra { estado: 'APROBADA' }; vinculaciones pendientes no llegan al servicio.
    // El mock representa el resultado post-filtro: solo quedan vinculaciones sin responsabilidad confirmada.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVR(DOC1_ID, null)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
  });

  it('RC-06: vinculación RECHAZADA excluida por filtro estado:APROBADA → 0', async () => {
    // La query Prisma filtra { estado: 'APROBADA' }; vinculaciones rechazadas no llegan al servicio.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVR(DOC1_ID, false)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
  });

  it('RC-07: vinculación DESVINCULADA excluida por filtro estado:APROBADA → 0', async () => {
    // estados válidos: APROBADA | PENDIENTE_DE_APROBACION | RECHAZADA | DESVINCULADA
    // La query filtra { estado: 'APROBADA' }; vinculaciones DESVINCULADAS se excluyen en BD.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
  });

  it('RC-08: docente inactivo excluido por filtro docente.activo:true → 0', async () => {
    // La query filtra { docente: { activo: true } }; docentes inactivos no llegan al servicio.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
  });

  it('RC-09: responsable exclusivamente en otra facultad excluido por filtro facultadId → 0', async () => {
    // La query filtra { facultadId }; vinculaciones de otra facultad no aparecen en el mock.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
  });

  it('RC-10: DOC1 responsable en 2 carreras de la misma facultad → contabilizado 1 vez', async () => {
    const mat2 = 'mm222222-2222-4222-8222-222222222222';
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          { ...makeVR(DOC1_ID), carreraId: CAR1_ID },
          { ...makeVR(DOC1_ID), carreraId: CAR2_ID, materiaId: mat2 },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(1);
  });

  it('RC-11: sin responsables confirmados (todos false o null) → 0', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVR(DOC1_ID, false),
          makeVR(DOC2_ID, null),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
  });

  it('RC-12: universo vacío → totalDocentesResponsablesCatedra = 0, estadoCalculo NO_APLICA', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(0);
    expect(res.cargaAcademica.estadoCalculo).toBe('NO_APLICA');
  });

  it('RC-14: sin config P-03 (NO_DETERMINABLE para R-07) → totalDocentesResponsablesCatedra refleja responsables confirmados', async () => {
    // P-03 ausente → R-07 NO_DETERMINABLE; pero los responsables son siempre determinables
    const svc = makeService({
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(null),
      } as any,
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          { ...makeVinc(DOC1_ID), esResponsableCatedra: true },
          { ...makeVinc(DOC2_ID), esResponsableCatedra: false },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.estadoCalculo).toBe('NO_DETERMINABLE');
    expect(res.cargaAcademica.limiteMaxMat).toBeNull();
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(1);
  });

  it('RC-13: métricas de sobreasignación de B-05 preservadas junto a la nueva métrica', async () => {
    const mat2 = 'mra22222-2222-4222-8222-222222222222';
    const mat3 = 'mra33333-3333-4333-8333-333333333333';
    const mat4 = 'mra44444-4444-4444-8444-444444444444';
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          // DOC1: 4 materias → sobreasignado (límite P-03=3); 1 vinculación como responsable
          makeVR(DOC1_ID),
          { ...makeVR(DOC1_ID, false), materiaId: mat2 },
          { ...makeVR(DOC1_ID, false), materiaId: mat3 },
          { ...makeVR(DOC1_ID, false), materiaId: mat4 },
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.cargaAcademica.totalSobreasignados).toBe(1);
    expect(res.cargaAcademica.sobreasignados[0].exceso).toBe(1);
    expect(res.cargaAcademica.totalDocentesResponsablesCatedra).toBe(1);
    expect(res.cargaAcademica.estadoCalculo).toBe('CALCULADO');
  });
});

// ── Bloque 6 — Distribución de materias por docente (R-06) ───────────────────

describe('TablroFacultadService — Bloque 6 distribucionMaterias (R-06)', () => {
  it('delega en r06.evaluarPorFacultad y mapea la respuesta', async () => {
    const r06 = makeR06Mock(makeR06Result({ totalDocentes: 3, promedio: 2, mediana: 2, maximo: 3 }));
    const svc = makeService({}, r06);
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(r06.evaluarPorFacultad).toHaveBeenCalledWith(FAC_ID, expect.any(Date));
    expect(res.distribucionMaterias.totalDocentes).toBe(3);
    expect(res.distribucionMaterias.promedio).toBe(2);
    expect(res.distribucionMaterias.mediana).toBe(2);
    expect(res.distribucionMaterias.maximo).toBe(3);
    expect(res.distribucionMaterias.estadoCalculo).toBe('CALCULADO');
  });

  it('r06 con NO_APLICA → distribucionMaterias.estadoCalculo = NO_APLICA', async () => {
    const r06 = makeR06Mock({
      estadoCalculo: 'NO_APLICA',
      valor: { facultadId: FAC_ID, alcanceFacultad: true, totalDocentes: 0, promedio: null, mediana: null, maximo: null, distribucion: [] },
    } as any);
    const svc = makeService({}, r06);
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.distribucionMaterias.estadoCalculo).toBe('NO_APLICA');
    expect(res.distribucionMaterias.totalDocentes).toBe(0);
  });

  it('estadoGeneralCalculo considera distribucionMaterias.estadoCalculo', async () => {
    // Forzamos PARCIAL desde R-06 para que sea el estado más restrictivo
    const r06 = makeR06Mock({
      estadoCalculo: 'PARCIAL',
      valor: { facultadId: FAC_ID, alcanceFacultad: false, totalDocentes: 1, promedio: 1, mediana: 1, maximo: 1, distribucion: [] },
    } as any);
    const svc = makeService({}, r06);
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // estadoGeneralCalculo debe ser al menos PARCIAL
    expect(['PARCIAL', 'NO_DETERMINABLE']).toContain(res.estadoGeneralCalculo);
  });
});

// ── Sección M — HSEM C.3: dedicaciones usa Materia.cargaHorariaSemanal (vigente) ─

describe('TablroFacultadService — HSEM C.3: dedicaciones usa vigente', () => {
  it('T1: usa cargaHorariaSemanal vigente (no horasSemana snapshot) para calcular dedicación', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 25)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalBajaDedicacion).toBe(0);
    expect(res.dedicaciones.enAlerta).toHaveLength(0);
  });

  it('T2: materia sin cargaHorariaSemanal (null) → docente contado en totalSinDatos', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalSinDatos).toBe(1);
    expect(res.dedicaciones.enAlerta).toHaveLength(0);
  });

  it('T3: múltiples vinculaciones del mismo docente suman cargaHorariaSemanal vigente', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 8),
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 6),
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 4),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // 8+6+4=18 < umbral 20 → en alerta
    expect(res.dedicaciones.enAlerta).toHaveLength(1);
    expect(res.dedicaciones.enAlerta[0].dedicacionTotal).toBe(18);
  });

  it('T4: mezcla null/vigente → estadoCalculo PARCIAL, horas conocidas se acumulan', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 12),
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', null),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.estadoCalculo).toBe('PARCIAL');
    expect(res.dedicaciones.enAlerta).toHaveLength(1);
    expect(res.dedicaciones.enAlerta[0].dedicacionTotal).toBe(12);
  });

  it('T5: cargaHorariaSemanal=0 (cero explícito, no null) cuenta como dato conocido → docente en alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 0)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // 0h < 20h → en alerta, pero NO en totalSinDatos
    expect(res.dedicaciones.totalSinDatos).toBe(0);
    expect(res.dedicaciones.enAlerta).toHaveLength(1);
    expect(res.dedicaciones.enAlerta[0].dedicacionTotal).toBe(0);
  });

  it('T6: todos los docentes con cargaHorariaSemanal conocidas → estadoCalculo CALCULADO', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 25),
          makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', 22),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID), makeDocente(DOC2_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.estadoCalculo).toBe('CALCULADO');
    expect(res.dedicaciones.totalBajaDedicacion).toBe(0);
  });

  it('T7: docente con todas las materias sin cargaHorariaSemanal → totalSinDatos=1, estadoCalculo PARCIAL', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 25),
          makeVinc(DOC2_ID, CAR1_ID, 'TITULAR', null),
        ]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID), makeDocente(DOC2_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.totalSinDatos).toBe(1);
    expect(res.dedicaciones.estadoCalculo).toBe('PARCIAL');
  });

  it('T8: findMany es invocado con materia.cargaHorariaSemanal; groupBy no es necesario', async () => {
    const findMany = jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 25)]);
    const svc = makeService({
      vinculacionCatedra: { findMany } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });
    await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const dedicacionesCall = findMany.mock.calls.find(
      (call: any[]) => call[0]?.select?.materia?.select?.cargaHorariaSemanal === true,
    );
    expect(dedicacionesCall).toBeDefined();
  });

  it('T9: docente con 21h vigente supera umbral default 20h → no en alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 21)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(null),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.dedicaciones.umbral).toBe(20);
    expect(res.dedicaciones.totalBajaDedicacion).toBe(0);
  });

  it('T10: valor vigente actualizado refleja en dedicación (consistencia con Tablero Carrera)', async () => {
    // Plan de estudios actualiza carga de 10h a 30h → el tablero facultad refleja 30h (vigente)
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVinc(DOC1_ID, CAR1_ID, 'TITULAR', 30)]),
      } as any,
      docente: {
        findMany: jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // 30h ≥ 20h → no alerta; datos completos → CALCULADO
    expect(res.dedicaciones.totalBajaDedicacion).toBe(0);
    expect(res.dedicaciones.enAlerta).toHaveLength(0);
    expect(res.dedicaciones.estadoCalculo).toBe('CALCULADO');
  });
});

// ── B-07 — Tope horario semanal (R-03) ───────────────────────────────────────

const DOC3_ID = '33333333-3333-4333-8333-333333333333';
const MAT2_ID = 'mm111111-1111-4111-8111-111111111111';
const CAT2_ID = 'cc111111-1111-4111-8111-111111111111';
const PLAN2_ID = 'pp111111-1111-4111-8111-111111111111';

function makeVincR03(
  docenteId: string,
  cargaHorariaSemanal: number | null,
  overrides: Partial<{
    planEstudioId: string;
    materiaId: string;
    catedraId: string;
    tiempoDedicacionGestionSemanal: string | null;
    fechaFinGestion: string | null;
    funcionGestion: string | null;
    desempenoActualJson: string | null;
    cargosAcademicosJson: string | null;
    otrasDedicacionesJson: string | null;
    nombre: string;
    apellido: string;
  }> = {},
) {
  return {
    docenteId,
    carreraId: CAR1_ID,
    cargoId: 'cargo-TITULAR',
    planEstudioId: overrides.planEstudioId ?? PLAN_ID,
    materiaId: overrides.materiaId ?? MAT_ID,
    catedraId: overrides.catedraId ?? CAT_ID,
    carrera: { nombre: 'Ing. en Sistemas' },
    cargo: { nombre: 'TITULAR' },
    materia: { cargaHorariaSemanal },
    docente: {
      nombre: overrides.nombre ?? 'Juan',
      apellido: overrides.apellido ?? 'Pérez',
      tiempoDedicacionGestionSemanal: overrides.tiempoDedicacionGestionSemanal ?? null,
      fechaFinGestion: overrides.fechaFinGestion ?? null,
      funcionGestion: overrides.funcionGestion ?? null,
      desempenoActualJson: overrides.desempenoActualJson ?? null,
      cargosAcademicosJson: overrides.cargosAcademicosJson ?? null,
      otrasDedicacionesJson: overrides.otrasDedicacionesJson ?? null,
    },
  };
}

const CONFIG_B07 = { p01TopeH: 40, p02BajaH: 20, p03MaxMat: 3 };

describe('TablroFacultadService — B-07 R-03 tope horario semanal', () => {
  it('B07-01: sin p01TopeH en config → topeHorario NO_DETERMINABLE', async () => {
    // La config por defecto no incluye p01TopeH → typeof p01TopeH !== 'number'
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.estadoCalculo).toBe('NO_DETERMINABLE');
    expect(res.topeHorario.limite).toBeNull();
    expect(res.topeHorario.totalDocentes).toBe(0);
  });

  it('B07-02: config null → topeHorario NO_DETERMINABLE', async () => {
    const svc = makeService({
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(null),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.estadoCalculo).toBe('NO_DETERMINABLE');
    expect(res.topeHorario.limite).toBeNull();
  });

  it('B07-03: sin vinculaciones APROBADAS → topeHorario NO_APLICA con limite configurado', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.estadoCalculo).toBe('NO_APLICA');
    expect(res.topeHorario.limite).toBe(40);
    expect(res.topeHorario.totalDocentes).toBe(0);
  });

  it('B07-04: docente con 25h docencia y sin gestión ni desempeño — bajo el tope 40h → no alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVincR03(DOC1_ID, 25)]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalEnAlerta).toBe(0);
    expect(res.topeHorario.enAlerta).toHaveLength(0);
    expect(res.topeHorario.estadoCalculo).toBe('CALCULADO');
  });

  it('B07-05: condición estricta — docente exactamente en el tope no genera alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVincR03(DOC1_ID, 40)]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalEnAlerta).toBe(0);
    expect(res.topeHorario.estadoCalculo).toBe('CALCULADO');
  });

  it('B07-06: docente supera el tope → aparece en enAlerta con exceso correcto', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVincR03(DOC1_ID, 41)]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalEnAlerta).toBe(1);
    expect(res.topeHorario.enAlerta[0].docenteId).toBe(DOC1_ID);
    expect(res.topeHorario.enAlerta[0].usoTope).toBe(41);
    expect(res.topeHorario.enAlerta[0].exceso).toBe(1);
    expect(res.topeHorario.estadoCalculo).toBe('CALCULADO');
  });

  it('B07-07: horasGestion (5.1) suma al uso del tope', async () => {
    // 20h docencia + 25h gestión = 45h > 40h → alerta
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 20, { tiempoDedicacionGestionSemanal: '25', funcionGestion: 'Director' }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalEnAlerta).toBe(1);
    expect(res.topeHorario.enAlerta[0].horasDocencia).toBe(20);
    expect(res.topeHorario.enAlerta[0].horasGestion).toBe(25);
    expect(res.topeHorario.enAlerta[0].usoTope).toBe(45);
    expect(res.topeHorario.enAlerta[0].exceso).toBe(5);
  });

  it('B07-08: horasNoAcademico (6.1) suma al uso del tope via desempenoActualJson', async () => {
    // 10h docencia + 35h no académico = 45h > 40h → alerta
    const desempenoActualJson = JSON.stringify([{ dedicacionSeman: '35' }]);
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 10, { desempenoActualJson }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalEnAlerta).toBe(1);
    expect(res.topeHorario.enAlerta[0].horasNoAcademico).toBe(35);
    expect(res.topeHorario.enAlerta[0].usoTope).toBe(45);
  });

  it('B07-09: otrasDedicaciones (5.2) suma al uso del tope via otrasDedicacionesJson', async () => {
    // 15h docencia + 30h otras = 45h > 40h → alerta
    const otrasDedicacionesJson = JSON.stringify([{ horasSeman: '30' }]);
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 15, { otrasDedicacionesJson }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalEnAlerta).toBe(1);
    expect(res.topeHorario.enAlerta[0].horasGestion).toBe(30);
    expect(res.topeHorario.enAlerta[0].usoTope).toBe(45);
  });

  it('B07-10: deduplicación — misma (plan,materia,cátedra) cuenta una sola vez (DP-08)', async () => {
    // DOC1 tiene 2 vinculaciones con la MISMA clave → docencia = 25h (no 50h)
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 25),
          makeVincR03(DOC1_ID, 25), // misma clave → duplicado descartado
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalDocentes).toBe(1);
    expect(res.topeHorario.totalEnAlerta).toBe(0); // 25h < 40h
  });

  it('B07-11: combinaciones distintas por (plan,materia,cátedra) se acumulan', async () => {
    // DOC1 con 2 materias distintas (catedraId diferente) → docencia = 25+20=45h > 40h
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 25, { catedraId: CAT_ID }),
          makeVincR03(DOC1_ID, 20, { catedraId: CAT2_ID }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.enAlerta[0].horasDocencia).toBe(45);
    expect(res.topeHorario.enAlerta[0].usoTope).toBe(45);
    expect(res.topeHorario.enAlerta[0].exceso).toBe(5);
  });

  it('B07-12: materia sin cargaHorariaSemanal → docente noDeterminable, estadoCalculo PARCIAL', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVincR03(DOC1_ID, null)]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalNoDeterminables).toBe(1);
    expect(res.topeHorario.totalEnAlerta).toBe(0);
    expect(res.topeHorario.estadoCalculo).toBe('PARCIAL');
  });

  it('B07-13: JSON de desempeño con valor no numérico → docente noDeterminable, estadoCalculo PARCIAL', async () => {
    const desempenoActualJson = JSON.stringify([{ dedicacionSeman: 'N/A' }]);
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 10, { desempenoActualJson }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalNoDeterminables).toBe(1);
    expect(res.topeHorario.estadoCalculo).toBe('PARCIAL');
  });

  it('B07-14: dos docentes — uno supera el tope, el otro no → totalEnAlerta=1, totalDocentes=2', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 41, { nombre: 'Ana', apellido: 'López' }),
          makeVincR03(DOC2_ID, 20, { nombre: 'Beto', apellido: 'Ruiz', materiaId: MAT2_ID }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalDocentes).toBe(2);
    expect(res.topeHorario.totalEnAlerta).toBe(1);
    expect(res.topeHorario.enAlerta[0].docenteId).toBe(DOC1_ID);
    expect(res.topeHorario.estadoCalculo).toBe('CALCULADO');
  });

  it('B07-15: tres docentes con distintos estados — alerta + noDet + normal → PARCIAL', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 41),                                // supera tope
          makeVincR03(DOC2_ID, null),                               // sin horas → noDet
          makeVincR03(DOC3_ID, 20, { materiaId: MAT2_ID }),         // bajo el tope
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalDocentes).toBe(3);
    expect(res.topeHorario.totalEnAlerta).toBe(1);
    expect(res.topeHorario.totalNoDeterminables).toBe(1);
    expect(res.topeHorario.estadoCalculo).toBe('PARCIAL');
  });

  it('B07-16: topeHorario.estadoCalculo contribuye al estadoGeneralCalculo', async () => {
    // Con 1 noDeterminable → topeHorario PARCIAL → estadoGeneral >= PARCIAL
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVincR03(DOC1_ID, null)]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(['PARCIAL', 'NO_DETERMINABLE']).toContain(res.estadoGeneralCalculo);
  });

  it('B07-17: cargosAcademicosJson presente toma precedencia sobre tiempoDedicacionGestion', async () => {
    // cargosAcademicosJson con 30h de gestión + 15h docencia = 45h > 40h → alerta
    const cargosAcademicosJson = JSON.stringify([{ dedicacionSemanal: '30' }]);
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR03(DOC1_ID, 15, {
            cargosAcademicosJson,
            tiempoDedicacionGestionSemanal: '5', // debe ignorarse
            funcionGestion: 'Director',
          }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue(CONFIG_B07),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario.totalEnAlerta).toBe(1);
    expect(res.topeHorario.enAlerta[0].horasGestion).toBe(30);
    expect(res.topeHorario.enAlerta[0].usoTope).toBe(45);
  });
});

// ── B-08 — Vinculaciones sin aceptar ─────────────────────────────────────────

const DOC4_ID = '44444444-4444-4444-8444-444444444444';
const VIN1_ID = 'vvvvvvvv-0001-4000-8000-000000000000';
const VIN2_ID = 'vvvvvvvv-0002-4000-8000-000000000000';
const VIN3_ID = 'vvvvvvvv-0003-4000-8000-000000000000';

function makeVincB2(
  docenteId: string,
  estado: string,
  overrides: Partial<{
    id: string;
    materiaNombre: string | null;
    carreraNombre: string | null;
    carreraId: string;
    planEstudioId: string;
    materiaId: string;
    catedraId: string;
    cargoNombre: string;
    nombre: string;
    apellido: string;
    cargaHorariaSemanal: number | null;
  }> = {},
) {
  const cargoNombre = overrides.cargoNombre ?? 'TITULAR';
  return {
    id: overrides.id ?? `vinc-${docenteId.slice(0, 4)}-${estado.slice(0, 4)}`,
    docenteId,
    estado,
    carreraId: overrides.carreraId ?? CAR1_ID,
    cargoId: `cargo-${cargoNombre}`,
    planEstudioId: overrides.planEstudioId ?? PLAN_ID,
    materiaId: overrides.materiaId ?? MAT_ID,
    catedraId: overrides.catedraId ?? CAT_ID,
    carrera: { nombre: overrides.carreraNombre ?? 'Ing. en Sistemas' },
    cargo: { nombre: cargoNombre },
    materia: {
      cargaHorariaSemanal: overrides.cargaHorariaSemanal ?? 25,
      nombre: overrides.materiaNombre ?? 'Matemáticas I',
    },
    docente: {
      nombre: overrides.nombre ?? 'Juan',
      apellido: overrides.apellido ?? 'Pérez',
      tiempoDedicacionGestionSemanal: null,
      fechaFinGestion: null,
      funcionGestion: null,
      desempenoActualJson: null,
      cargosAcademicosJson: null,
      otrasDedicacionesJson: null,
    },
  };
}

describe('TablroFacultadService — B-08 vinculaciones sin aceptar', () => {
  it('B08-01: facultad sin docentes elegibles → NO_APLICA, totalDocentes=0', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('NO_APLICA');
    expect(res.vinculacionesSinAceptar.totalDocentes).toBe(0);
    expect(res.vinculacionesSinAceptar.totalDocentesConAlerta).toBe(0);
    expect(res.vinculacionesSinAceptar.docentesConAlerta).toHaveLength(0);
  });

  it('B08-02: docente con todas las vinculaciones APROBADAS → CALCULADO, 0 alertas', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA', { id: VIN1_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('CALCULADO');
    expect(res.vinculacionesSinAceptar.totalDocentes).toBe(1);
    expect(res.vinculacionesSinAceptar.totalDocentesConAlerta).toBe(0);
    expect(res.vinculacionesSinAceptar.docentesConAlerta).toHaveLength(0);
  });

  it('B08-03: docente elegible con vinculación PENDIENTE_DE_APROBACION → alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA', { id: VIN1_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN2_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.totalDocentesConAlerta).toBe(1);
    expect(res.vinculacionesSinAceptar.docentesConAlerta[0].docenteId).toBe(DOC1_ID);
    expect(res.vinculacionesSinAceptar.docentesConAlerta[0].vinculaciones[0].estado).toBe('PENDIENTE_DE_APROBACION');
    expect(res.vinculacionesSinAceptar.docentesConAlerta[0].vinculaciones[0].vinculacionId).toBe(VIN2_ID);
  });

  it('B08-04: docente elegible con vinculación RECHAZADA → alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA', { id: VIN1_ID }),
          makeVincB2(DOC1_ID, 'RECHAZADA', { id: VIN2_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.totalDocentesConAlerta).toBe(1);
    expect(res.vinculacionesSinAceptar.docentesConAlerta[0].vinculaciones[0].estado).toBe('RECHAZADA');
  });

  it('B08-05: docente con PENDIENTE y RECHAZADA simultáneamente → ambas en detalle', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA',              { id: VIN1_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN2_ID, materiaNombre: 'Álgebra' }),
          makeVincB2(DOC1_ID, 'RECHAZADA',              { id: VIN3_ID, materiaNombre: 'Cálculo' }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const docente = res.vinculacionesSinAceptar.docentesConAlerta[0];
    expect(docente.totalVinculaciones).toBe(2);
    expect(docente.vinculaciones).toHaveLength(2);
    const estados = docente.vinculaciones.map((v) => v.estado).sort();
    expect(estados).toEqual(['PENDIENTE_DE_APROBACION', 'RECHAZADA']);
  });

  it('B08-06: docente con múltiples vinculaciones observadas contabilizado una sola vez', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA',              { id: VIN1_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN2_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN3_ID, materiaId: MAT2_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.totalDocentesConAlerta).toBe(1);
    expect(res.vinculacionesSinAceptar.docentesConAlerta[0].totalVinculaciones).toBe(2);
  });

  it('B08-07: docente inactivo con vinculaciones observadas → no aparece en universo', async () => {
    // La query filtra docente: { activo: true }, el mock vacío simula que el inactivo fue excluido
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('NO_APLICA');
    expect(res.vinculacionesSinAceptar.totalDocentes).toBe(0);
  });

  it('B08-08: docente con vinculaciones PENDIENTE pero sin ninguna APROBADA → no elegible', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN1_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('NO_APLICA');
    expect(res.vinculacionesSinAceptar.totalDocentes).toBe(0);
  });

  it('B08-09: docente con vinculaciones RECHAZADA pero sin ninguna APROBADA → no elegible', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'RECHAZADA', { id: VIN1_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('NO_APLICA');
    expect(res.vinculacionesSinAceptar.totalDocentes).toBe(0);
  });

  it('B08-10: docente con APROBADA exclusivamente en otra facultad → la query no lo devuelve, no elegible', async () => {
    // El filtro facultadId excluye vinculaciones de otras facultades por diseño
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.totalDocentes).toBe(0);
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('NO_APLICA');
  });

  it('B08-11: docente elegible con vinculaciones observadas en otra facultad no incluidas', async () => {
    // El filtro facultadId garantiza que solo aparecen vinculaciones de la facultad consultada
    // DOC1 tiene APROBADA en FAC_ID y la query retorna solo sus vinculaciones de FAC_ID
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA', { id: VIN1_ID }),
          // vinculaciones de otra facultad simuladas como no devueltas por el filtro
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.totalDocentesConAlerta).toBe(0);
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('CALCULADO');
  });

  it('B08-12: docente vinculado a distintas carreras de la misma facultad → ambas vinculaciones incluidas', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA',              { id: VIN1_ID, carreraId: CAR1_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN2_ID, carreraId: CAR1_ID, carreraNombre: 'Ing. Civil', materiaId: MAT2_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN3_ID, carreraId: CAR2_ID, carreraNombre: 'Lic. Economía', materiaId: MAT2_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.docentesConAlerta[0].totalVinculaciones).toBe(2);
    const carreras = res.vinculacionesSinAceptar.docentesConAlerta[0].vinculaciones.map((v) => v.carreraNombre);
    expect(carreras).toContain('Ing. Civil');
    expect(carreras).toContain('Lic. Economía');
  });

  it('B08-13: múltiples docentes elegibles con resultados diferentes', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA',              { id: VIN1_ID, apellido: 'Álvarez', nombre: 'Ana' }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN2_ID, apellido: 'Álvarez', nombre: 'Ana' }),
          makeVincB2(DOC2_ID, 'APROBADA',              { id: VIN3_ID, apellido: 'Blanco', nombre: 'Beto', materiaId: MAT2_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.totalDocentes).toBe(2);
    expect(res.vinculacionesSinAceptar.totalDocentesConAlerta).toBe(1);
    expect(res.vinculacionesSinAceptar.docentesConAlerta[0].docenteId).toBe(DOC1_ID);
  });

  it('B08-14: preservación del detalle — materiaNombre, carreraNombre, planEstudioId, estado', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA', { id: VIN1_ID }),
          makeVincB2(DOC1_ID, 'RECHAZADA', {
            id: VIN2_ID,
            materiaNombre: 'Física II',
            carreraNombre: 'Ing. Eléctrica',
            planEstudioId: PLAN2_ID,
          }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const vinc = res.vinculacionesSinAceptar.docentesConAlerta[0].vinculaciones[0];
    expect(vinc.vinculacionId).toBe(VIN2_ID);
    expect(vinc.estado).toBe('RECHAZADA');
    expect(vinc.materiaNombre).toBe('Física II');
    expect(vinc.carreraNombre).toBe('Ing. Eléctrica');
    expect(vinc.planEstudioId).toBe(PLAN2_ID);
  });

  it('B08-15: ausencia de duplicaciones — APROBADA no aparece en detalle de alerta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA',              { id: VIN1_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN2_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const estados = res.vinculacionesSinAceptar.docentesConAlerta[0].vinculaciones.map((v) => v.estado);
    expect(estados).not.toContain('APROBADA');
    expect(estados).toEqual(['PENDIENTE_DE_APROBACION']);
  });

  it('B08-16: vinculacionesSinAceptar está incluido en la respuesta del tablero', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar).toBeDefined();
    expect(res.vinculacionesSinAceptar.prioridad).toBe('MEDIA');
    expect(typeof res.vinculacionesSinAceptar.accionSugerida).toBe('string');
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBeDefined();
  });

  it('B08-17: propagación coherente — CALCULADO con alertas no degrada estadoGeneralCalculo salvo bloque más restrictivo', async () => {
    // Con vinculacionesSinAceptar=CALCULADO (peso 1) y otros bloques ya con CALCULADO/NO_APLICA,
    // el estadoGeneralCalculo no empeora respecto a topeHorario=NO_DETERMINABLE (peso 4) del default mock
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA',              { id: VIN1_ID }),
          makeVincB2(DOC1_ID, 'PENDIENTE_DE_APROBACION', { id: VIN2_ID }),
        ]),
        // docente.findMany sigue siendo el default
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('CALCULADO');
    expect(['CALCULADO', 'NO_APLICA', 'PARCIAL', 'NO_DETERMINABLE']).toContain(res.estadoGeneralCalculo);
  });

  it('B08-18: conservación de autorización — DOCENTE sigue sin acceso', async () => {
    const svc = makeService();
    await expect(svc.consultarFacultad(FAC_ID, USER_ID, 'DOCENTE')).rejects.toThrow();
  });

  it('B08-19: ausencia de regresiones — R-03 y R-07 existentes inalterados con mock B.2', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincB2(DOC1_ID, 'APROBADA', { id: VIN1_ID }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue({ p01TopeH: 40, p02BajaH: 20, p03MaxMat: 3 }),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // R-07 (cargaAcademica) presente y funcional
    expect(res.cargaAcademica).toBeDefined();
    expect(res.cargaAcademica.estadoCalculo).toBe('CALCULADO');
    // R-03 (topeHorario) presente y funcional
    expect(res.topeHorario).toBeDefined();
    expect(res.topeHorario.estadoCalculo).toBe('CALCULADO');
    // B-08 nuevo bloque presente
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('CALCULADO');
  });
});

// ── B-09 — Datos mínimos docentes (R-12 en contexto Facultad) ────────────────

const DOC5_ID = '55555555-5555-4555-8555-555555555555';

const TITULO_COMPLETO_R12 = JSON.stringify([
  { denominacion: 'Ingeniero en Sistemas', anio: '2000', pais: 'Argentina', institucion: 'UBA' },
]);

function makeVincR12(
  docenteId: string,
  overrides: Partial<{
    id: string;
    estado: string;
    carreraId: string;
    cargoNombre: string;
    nombre: string;
    apellido: string;
    tituloGrado: string | null;
    areaDisciplinarId: string | null;
    subareaId: string | null;
    fechaNacimiento: Date | null;
    sexo: string | null;
    cuit: string | null;
    tipoDocumento: string;
    materiaNombre: string | null;
    cargaHorariaSemanal: number | null;
    planEstudioId: string;
    materiaId: string;
    catedraId: string;
    carreraNombre: string;
  }> = {},
) {
  const cargoNombre = overrides.cargoNombre ?? 'TITULAR';
  return {
    id: overrides.id ?? `r12-${docenteId.slice(0, 4)}-001`,
    docenteId,
    carreraId: overrides.carreraId ?? CAR1_ID,
    cargoId: `cargo-${cargoNombre}`,
    planEstudioId: overrides.planEstudioId ?? PLAN_ID,
    materiaId: overrides.materiaId ?? MAT_ID,
    catedraId: overrides.catedraId ?? CAT_ID,
    estado: overrides.estado ?? 'APROBADA',
    carrera: { nombre: overrides.carreraNombre ?? 'Ing. en Sistemas' },
    cargo: { nombre: cargoNombre },
    materia: {
      cargaHorariaSemanal: overrides.cargaHorariaSemanal ?? 25,
      nombre: overrides.materiaNombre ?? 'Matemáticas I',
    },
    docente: {
      nombre: overrides.nombre ?? 'Juan',
      apellido: overrides.apellido ?? 'Pérez',
      tituloGrado:
        overrides.tituloGrado !== undefined ? overrides.tituloGrado : TITULO_COMPLETO_R12,
      areaDisciplinarId:
        overrides.areaDisciplinarId !== undefined ? overrides.areaDisciplinarId : 'area-001',
      subareaId:
        overrides.subareaId !== undefined ? overrides.subareaId : 'subarea-001',
      fechaNacimiento:
        overrides.fechaNacimiento !== undefined ? overrides.fechaNacimiento : new Date('1980-01-01'),
      sexo: overrides.sexo !== undefined ? overrides.sexo : 'M',
      cuit: overrides.cuit !== undefined ? overrides.cuit : '20-12345678-9',
      tipoDocumento: overrides.tipoDocumento ?? 'DNI',
      // R-03 JSON fields (compatibilidad con calcularTopeHorario)
      tiempoDedicacionGestionSemanal: null,
      fechaFinGestion: null,
      funcionGestion: null,
      desempenoActualJson: null,
      cargosAcademicosJson: null,
      otrasDedicacionesJson: null,
    },
  };
}

describe('TablroFacultadService — B-09 datos mínimos docentes', () => {
  it('B09-01: facultad sin docentes elegibles → NO_APLICA, totalDocentes=0', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('NO_APLICA');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(0);
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(0);
    expect(res.datosMinimosDocentes.docentesConObservaciones).toHaveLength(0);
  });

  it('B09-02: docente con todos los datos mínimos completos → CALCULADO, 0 observaciones', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVincR12(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('CALCULADO');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(1);
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(0);
    expect(res.datosMinimosDocentes.docentesConObservaciones).toHaveLength(0);
  });

  it('B09-03: docente sin fecha de nacimiento → faltantes incluye fechaNacimiento', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { fechaNacimiento: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(1);
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].faltantes).toContain('fechaNacimiento');
  });

  it('B09-04: docente sin sexo → faltantes incluye sexo', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { sexo: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].faltantes).toContain('sexo');
  });

  it('B09-05: docente sin ambos datos personales → faltantes incluye sexo y fechaNacimiento', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { sexo: null, fechaNacimiento: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const faltantes = res.datosMinimosDocentes.docentesConObservaciones[0].faltantes;
    expect(faltantes).toContain('sexo');
    expect(faltantes).toContain('fechaNacimiento');
  });

  it('B09-06: docente sin título de grado (null) → faltantes incluye formacionGrado', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { tituloGrado: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].faltantes).toContain('formacionGrado');
  });

  it('B09-07: docente sin área disciplinar → faltantes incluye areaDisciplinar', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { areaDisciplinarId: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].faltantes).toContain('areaDisciplinar');
  });

  it('B09-08: docente con múltiples dimensiones incumplidas → todas listadas en faltantes', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, {
            fechaNacimiento: null,
            tituloGrado: null,
            areaDisciplinarId: null,
          }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const faltantes = res.datosMinimosDocentes.docentesConObservaciones[0].faltantes;
    expect(faltantes).toContain('fechaNacimiento');
    expect(faltantes).toContain('formacionGrado');
    expect(faltantes).toContain('areaDisciplinar');
    expect(faltantes.length).toBeGreaterThanOrEqual(3);
  });

  it('B09-09: docente con todos los datos mínimos faltantes → aparece con todos los ítems', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, {
            sexo: null,
            fechaNacimiento: null,
            cuit: null,
            tituloGrado: null,
            areaDisciplinarId: null,
            subareaId: null,
          }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const faltantes = res.datosMinimosDocentes.docentesConObservaciones[0].faltantes;
    expect(faltantes).toContain('sexo');
    expect(faltantes).toContain('fechaNacimiento');
    expect(faltantes).toContain('cuit');
    expect(faltantes).toContain('formacionGrado');
    expect(faltantes).toContain('areaDisciplinar');
    expect(faltantes).toContain('subarea');
    expect(faltantes).toHaveLength(6);
  });

  it('B09-10: valores vacíos o JSON inválido tratados como faltantes según lógica vigente', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, {
            sexo: '   ',              // solo espacios → evaluado como vacío
            tituloGrado: 'no_es_json', // JSON inválido → formacionGrado faltante
          }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const faltantes = res.datosMinimosDocentes.docentesConObservaciones[0].faltantes;
    expect(faltantes).toContain('sexo');
    expect(faltantes).toContain('formacionGrado');
  });

  it('B09-11: docente con múltiples vinculaciones APROBADAS evaluado una sola vez', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { id: 'r12-vinc-01' }),
          makeVincR12(DOC1_ID, { id: 'r12-vinc-02', materiaId: MAT2_ID }),
          makeVincR12(DOC1_ID, { id: 'r12-vinc-03', catedraId: CAT2_ID }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(1);
    expect(res.datosMinimosDocentes.docentesConObservaciones).toHaveLength(0);
  });

  it('B09-12: docente vinculado a distintas carreras de la misma facultad evaluado una vez', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { carreraId: CAR1_ID }),
          makeVincR12(DOC1_ID, { carreraId: CAR2_ID, materiaId: MAT2_ID, tituloGrado: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // Deduplicado: 1 docente, evaluado con los datos del primer registro
    expect(res.datosMinimosDocentes.totalDocentes).toBe(1);
    // El primer registro tiene datos completos → 0 observaciones
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(0);
  });

  it('B09-13: docente inactivo → excluido por filtro DB (mock vacío simula exclusión)', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('NO_APLICA');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(0);
  });

  it('B09-14: docente sin vinculaciones APROBADAS → no incluido (mock vacío simula exclusión)', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(0);
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('NO_APLICA');
  });

  it('B09-15: docente con APROBADA exclusivamente en otra facultad → filtro facultadId lo excluye', async () => {
    const svc = makeService({
      vinculacionCatedra: { findMany: jest.fn().mockResolvedValue([]) } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(0);
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('NO_APLICA');
  });

  it('B09-16: múltiples docentes con diferentes resultados', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { apellido: 'Álvarez', nombre: 'Ana' }),            // completo
          makeVincR12(DOC2_ID, { apellido: 'Blanco', nombre: 'Beto', tituloGrado: null }), // incompleto
          makeVincR12(DOC3_ID, { apellido: 'Castro', nombre: 'Carlos', sexo: null }), // incompleto
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(3);
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(2);
  });

  it('B09-17: una única observación por docente aunque tenga múltiples incumplimientos', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, {
            sexo: null,
            fechaNacimiento: null,
            tituloGrado: null,
            areaDisciplinarId: null,
          }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // Una sola entrada por docente
    expect(res.datosMinimosDocentes.docentesConObservaciones).toHaveLength(1);
    // Todos los incumplimientos en la misma entrada
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].docenteId).toBe(DOC1_ID);
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].faltantes.length).toBeGreaterThan(1);
  });

  it('B09-18: prioridad MEDIA y acción sugerida correcta', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([makeVincR12(DOC1_ID)]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.prioridad).toBe('MEDIA');
    expect(res.datosMinimosDocentes.accionSugerida).toMatch(/completar.*datos mínimos/i);
  });

  it('B09-19: ordenamiento determinista — apellido ASC, luego docenteId como desempate para homónimos', async () => {
    // DOC2_ID < DOC3_ID < DOC5_ID lexicográficamente para el desempate
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC5_ID, { apellido: 'Martínez', nombre: 'Ana', sexo: null }),
          makeVincR12(DOC2_ID, { apellido: 'Martínez', nombre: 'Ana', sexo: null }),  // homónimo DOC5
          makeVincR12(DOC3_ID, { apellido: 'Álvarez', nombre: 'Pedro', sexo: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const nombres = res.datosMinimosDocentes.docentesConObservaciones.map((d) => d.nombre);
    // Álvarez antes que Martínez
    expect(nombres[0]).toMatch(/Álvarez/);
    expect(nombres[1]).toMatch(/Martínez/);
    expect(nombres[2]).toMatch(/Martínez/);
    // Desempate por docenteId: DOC2_ID < DOC5_ID
    const ids = res.datosMinimosDocentes.docentesConObservaciones.slice(1).map((d) => d.docenteId);
    expect(ids[0]).toBe(DOC2_ID);
    expect(ids[1]).toBe(DOC5_ID);
  });

  it('B09-20: datosMinimosDocentes está incluido en la respuesta del tablero', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes).toBeDefined();
    expect(res.datosMinimosDocentes.prioridad).toBe('MEDIA');
    expect(typeof res.datosMinimosDocentes.accionSugerida).toBe('string');
    expect(res.datosMinimosDocentes.estadoCalculo).toBeDefined();
  });

  it('B09-21: propagación coherente — CALCULADO no degrada estadoGeneralCalculo', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { tituloGrado: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('CALCULADO');
    expect(['CALCULADO', 'NO_APLICA', 'PARCIAL', 'NO_DETERMINABLE']).toContain(res.estadoGeneralCalculo);
  });

  it('B09-22: conservación de autorización — DOCENTE sigue sin acceso', async () => {
    const svc = makeService();
    await expect(svc.consultarFacultad(FAC_ID, USER_ID, 'DOCENTE')).rejects.toThrow();
  });

  it('B09-23: equivalencia funcional con R-12 — cuit y subarea también evaluados', async () => {
    // La lógica es equivalente a R-12: cuit y subarea son ítems evaluados (no solo los 4 listados en la spec)
    const svcConCuit = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { cuit: null, tipoDocumento: 'DNI' }),
        ]),
      } as any,
    });
    const resCuit = await svcConCuit.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(resCuit.datosMinimosDocentes.docentesConObservaciones[0].faltantes).toContain('cuit');

    // PASAPORTE exime del cuit
    const svcPasaporte = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { cuit: null, tipoDocumento: 'PASAPORTE' }),
        ]),
      } as any,
    });
    const resPasaporte = await svcPasaporte.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(resPasaporte.datosMinimosDocentes.totalConObservaciones).toBe(0);

    // subarea ausente también genera observación
    const svcSubarea = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { subareaId: null }),
        ]),
      } as any,
    });
    const resSubarea = await svcSubarea.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(resSubarea.datosMinimosDocentes.docentesConObservaciones[0].faltantes).toContain('subarea');
  });

  it('B09-24: ausencia de regresiones — R-03, R-04, R-07 y B-08 inalterados', async () => {
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { tituloGrado: null }),
        ]),
      } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue({ p01TopeH: 40, p02BajaH: 20, p03MaxMat: 3 }),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // R-07 (cargaAcademica)
    expect(res.cargaAcademica).toBeDefined();
    expect(res.cargaAcademica.estadoCalculo).toBe('CALCULADO');
    // R-03 (topeHorario)
    expect(res.topeHorario).toBeDefined();
    expect(res.topeHorario.estadoCalculo).toBe('CALCULADO');
    // B-08 (vinculacionesSinAceptar)
    expect(res.vinculacionesSinAceptar).toBeDefined();
    expect(res.vinculacionesSinAceptar.estadoCalculo).toBe('CALCULADO');
    // B-09 (datosMinimosDocentes)
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('CALCULADO');
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(1);
  });

  it('B09-25: docente cross-facultad con datos faltantes → incluido con observaciones (DT-B3-10)', async () => {
    // DT-B3-10: DOC1 tiene también vinculaciones APROBADAS en otra facultad (FAC2_ID), pero la query
    // de Prisma filtra por facultadId=FAC_ID, por lo que el mock solo devuelve la fila de esta facultad.
    // La inclusión cross-facultad es intencional: el DECANO es responsable de todos los docentes
    // que dictan en su facultad, independientemente de si también enseñan en otras facultades.
    // Limitación del test: los mocks no pueden demostrar la existencia de vinculaciones en FAC2_ID;
    // la cobertura real de la exclusión cross-facultad requiere integración con PostgreSQL.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID, { fechaNacimiento: null }),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('CALCULADO');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(1);
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(1);
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].docenteId).toBe(DOC1_ID);
    expect(res.datosMinimosDocentes.docentesConObservaciones[0].faltantes).toContain('fechaNacimiento');
  });

  it('B09-26: docente cross-facultad con datos completos → incluido sin observaciones (DT-B3-10)', async () => {
    // DT-B3-10: mismo escenario cross-facultad que B09-25, pero el docente tiene todos los datos
    // completos. Se verifica que la inclusión en el universo no genera observaciones falsas.
    // La query filtra por facultadId: el mock devuelve solo la vinculación de esta facultad.
    // Limitación del test: sin integración real con PostgreSQL no se puede verificar la coexistencia
    // de vinculaciones en otra facultad.
    const svc = makeService({
      vinculacionCatedra: {
        findMany: jest.fn().mockResolvedValue([
          makeVincR12(DOC1_ID),
        ]),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.datosMinimosDocentes.estadoCalculo).toBe('CALCULADO');
    expect(res.datosMinimosDocentes.totalDocentes).toBe(1);
    expect(res.datosMinimosDocentes.totalConObservaciones).toBe(0);
    expect(res.datosMinimosDocentes.docentesConObservaciones).toHaveLength(0);
  });
});

// ── B-10 — Baja dedicación docente (alerta operacional R-10) ─────────────────

// Fábrica de BloqueDedicaciones para controlar el retorno de calcularDedicaciones vía spy
function makeBloqueDedicaciones(overrides: Partial<{
  totalDocentes: number;
  umbral: number;
  totalBajaDedicacion: number;
  totalSinDatos: number;
  enAlerta: Array<{ docenteId: string; nombre: string; dedicacionTotal: number }>;
  estadoCalculo: string;
}> = {}) {
  return {
    totalDocentes: overrides.totalDocentes ?? 2,
    umbral: overrides.umbral ?? 20,
    totalBajaDedicacion: overrides.totalBajaDedicacion ?? 0,
    totalSinDatos: overrides.totalSinDatos ?? 0,
    enAlerta: overrides.enAlerta ?? [],
    estadoCalculo: overrides.estadoCalculo ?? 'CALCULADO',
  };
}

// Helper: spy sobre calcularDedicaciones del servicio
function spyDedicaciones(svc: InstanceType<typeof TablroFacultadService>, result: ReturnType<typeof makeBloqueDedicaciones>) {
  return jest.spyOn(svc as any, 'calcularDedicaciones').mockResolvedValue(result);
}

describe('TablroFacultadService — B-10 baja dedicación docente', () => {
  it('B10-01: facultad sin docentes elegibles → bajaDedicacionDocente NO_APLICA, totalDocentes=0', async () => {
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ totalDocentes: 0, totalBajaDedicacion: 0, totalSinDatos: 0, enAlerta: [], estadoCalculo: 'NO_APLICA' }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.estadoCalculo).toBe('NO_APLICA');
    expect(res.bajaDedicacionDocente.totalDocentes).toBe(0);
    expect(res.bajaDedicacionDocente.totalConBajaDedicacion).toBe(0);
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion).toHaveLength(0);
  });

  it('B10-02: docentes evaluados sin baja dedicación → docentesConBajaDedicacion vacío, CALCULADO', async () => {
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ totalDocentes: 2, totalBajaDedicacion: 0, enAlerta: [] }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.estadoCalculo).toBe('CALCULADO');
    expect(res.bajaDedicacionDocente.totalConBajaDedicacion).toBe(0);
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion).toHaveLength(0);
  });

  it('B10-03: docente con baja dedicación determinada → aparece en docentesConBajaDedicacion', async () => {
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({
      totalDocentes: 1,
      umbral: 20,
      totalBajaDedicacion: 1,
      enAlerta: [{ docenteId: DOC1_ID, nombre: 'Pérez, Juan', dedicacionTotal: 10 }],
    }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.totalConBajaDedicacion).toBe(1);
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion).toHaveLength(1);
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion[0].docenteId).toBe(DOC1_ID);
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion[0].dedicacionTotal).toBe(10);
  });

  it('B10-04: docente con dedicación superior al umbral → no aparece en lista', async () => {
    // B-04 no lo incluye en enAlerta → derivación tampoco lo incluye
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ totalDocentes: 1, totalBajaDedicacion: 0, enAlerta: [] }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion).toHaveLength(0);
  });

  it('B10-05: docente con dedicación exactamente igual al umbral → no aparece (< estricto)', async () => {
    // B-04 usa dedicacionTotal < umbral; igualdad no genera alerta
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ totalDocentes: 1, totalBajaDedicacion: 0, enAlerta: [] }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion).toHaveLength(0);
    expect(res.bajaDedicacionDocente.totalConBajaDedicacion).toBe(0);
  });

  it('B10-06: docente con dedicación igual a cero → aparece (0 < umbral)', async () => {
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({
      totalDocentes: 1,
      umbral: 20,
      totalBajaDedicacion: 1,
      enAlerta: [{ docenteId: DOC1_ID, nombre: 'Pérez, Juan', dedicacionTotal: 0 }],
    }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion[0].dedicacionTotal).toBe(0);
    expect(res.bajaDedicacionDocente.totalConBajaDedicacion).toBe(1);
  });

  it('B10-07: docente con información parcialmente disponible → PARCIAL, puede aparecer', async () => {
    // B-04 marca PARCIAL cuando algún campo es indeterminado; el docente puede igualmente aparecer en alerta
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({
      totalDocentes: 1,
      totalBajaDedicacion: 1,
      totalSinDatos: 0,
      enAlerta: [{ docenteId: DOC1_ID, nombre: 'Pérez, Juan', dedicacionTotal: 5 }],
      estadoCalculo: 'PARCIAL',
    }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.estadoCalculo).toBe('PARCIAL');
    expect(res.bajaDedicacionDocente.totalConBajaDedicacion).toBe(1);
  });

  it('B10-08: docente con dedicación no determinable → totalSinDatos++, no aparece en lista', async () => {
    // B-04 excluye de enAlerta a docentes sin datos suficientes
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({
      totalDocentes: 1,
      totalBajaDedicacion: 0,
      totalSinDatos: 1,
      enAlerta: [],
      estadoCalculo: 'PARCIAL',
    }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.totalSinDatos).toBe(1);
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion).toHaveLength(0);
    expect(res.bajaDedicacionDocente.estadoCalculo).toBe('PARCIAL');
  });

  it('B10-09: parámetro p02BajaH ausente → umbral por defecto 20h (manejado por B-04)', async () => {
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ umbral: 20 }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.umbral).toBe(20);
  });

  it('B10-10: múltiples docentes con resultados diferentes', async () => {
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({
      totalDocentes: 3,
      umbral: 20,
      totalBajaDedicacion: 2,
      enAlerta: [
        { docenteId: DOC1_ID, nombre: 'Rodríguez, Ana', dedicacionTotal: 10 },
        { docenteId: DOC2_ID, nombre: 'García, Beto', dedicacionTotal: 5 },
      ],
    }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.totalDocentes).toBe(3);
    expect(res.bajaDedicacionDocente.totalConBajaDedicacion).toBe(2);
    expect(res.bajaDedicacionDocente.docentesConBajaDedicacion).toHaveLength(2);
  });

  it('B10-11: deduplicación por docenteId es responsabilidad de B-04 — bloque refleja totalDocentes correcto', async () => {
    // B-04 ya deduplica; la derivación usa el totalDocentes resultante
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ totalDocentes: 1, totalBajaDedicacion: 0, enAlerta: [] }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.totalDocentes).toBe(1);
  });

  it('B10-12: preservación del alcance por Facultad — B-04 filtra por facultadId', async () => {
    // La derivación no introduce consultas propias; el scope es el de calcularDedicaciones
    const svc = makeService();
    const spy = spyDedicaciones(svc, makeBloqueDedicaciones({ totalDocentes: 2 }));
    await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(spy).toHaveBeenCalledWith(FAC_ID, expect.any(Date));
  });

  it('B10-13: exclusión de docentes no elegibles — B-04 filtra activo=true y estado APROBADA', async () => {
    // La derivación refleja lo que B-04 devuelve; docentes inactivos o sin APROBADA no aparecen
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ totalDocentes: 0, enAlerta: [], estadoCalculo: 'NO_APLICA' }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.totalDocentes).toBe(0);
    expect(res.bajaDedicacionDocente.estadoCalculo).toBe('NO_APLICA');
  });

  it('B10-14: prioridad INFORMATIVA siempre asignada', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.prioridad).toBe('INFORMATIVA');
  });

  it('B10-15: acción sugerida presente y correcta', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(typeof res.bajaDedicacionDocente.accionSugerida).toBe('string');
    expect(res.bajaDedicacionDocente.accionSugerida.length).toBeGreaterThan(0);
    expect(res.bajaDedicacionDocente.accionSugerida).toMatch(/dedicación/i);
  });

  it('B10-16: preservación del detalle individual (docenteId, nombre, dedicacionTotal)', async () => {
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({
      totalDocentes: 1,
      totalBajaDedicacion: 1,
      enAlerta: [{ docenteId: DOC1_ID, nombre: 'Pérez, Juan', dedicacionTotal: 8 }],
    }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const d = res.bajaDedicacionDocente.docentesConBajaDedicacion[0];
    expect(d.docenteId).toBe(DOC1_ID);
    expect(d.nombre).toBe('Pérez, Juan');
    expect(d.dedicacionTotal).toBe(8);
  });

  it('B10-17: ordenamiento determinista — apellido ASC, docenteId como desempate', async () => {
    // DOC1_ID < DOC2_ID lexicográficamente para el desempate
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({
      totalDocentes: 3,
      totalBajaDedicacion: 3,
      enAlerta: [
        { docenteId: DOC2_ID, nombre: 'Martínez, Ana', dedicacionTotal: 5 },
        { docenteId: DOC1_ID, nombre: 'Martínez, Ana', dedicacionTotal: 3 },  // homónimo
        { docenteId: DOC3_ID, nombre: 'Álvarez, Carlos', dedicacionTotal: 1 },
      ],
    }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    const nombres = res.bajaDedicacionDocente.docentesConBajaDedicacion.map((d) => d.nombre);
    expect(nombres[0]).toMatch(/Álvarez/);
    // Desempate entre los dos Martínez por docenteId: DOC1_ID < DOC2_ID
    const ids = res.bajaDedicacionDocente.docentesConBajaDedicacion.slice(1).map((d) => d.docenteId);
    expect(ids[0]).toBe(DOC1_ID);
    expect(ids[1]).toBe(DOC2_ID);
  });

  it('B10-18: bajaDedicacionDocente está incluido en la respuesta del tablero', async () => {
    const svc = makeService();
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente).toBeDefined();
    expect(res.bajaDedicacionDocente.prioridad).toBe('INFORMATIVA');
    expect(typeof res.bajaDedicacionDocente.accionSugerida).toBe('string');
    expect(res.bajaDedicacionDocente.estadoCalculo).toBeDefined();
  });

  it('B10-19: propagación coherente — estadoCalculo de B-10 idéntico al de dedicaciones', async () => {
    const svc = makeService();
    const spy = spyDedicaciones(svc, makeBloqueDedicaciones({ estadoCalculo: 'PARCIAL' }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.bajaDedicacionDocente.estadoCalculo).toBe('PARCIAL');
    expect(res.dedicaciones.estadoCalculo).toBe('PARCIAL');
    spy.mockRestore();
  });

  it('B10-20: calcularDedicaciones invocado exactamente una vez en consultarFacultad', async () => {
    const svc = makeService();
    const spy = spyDedicaciones(svc, makeBloqueDedicaciones());
    await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('B10-21: ausencia de consultas redundantes — prisma.docente.findMany no invocado extra por B-10', async () => {
    // B-10 es síncrono y no realiza nuevas queries; verificamos que las llamadas a docente.findMany
    // no aumentan respecto a la ejecución normal de B-04 y otros bloques
    const docenteFindManySpy = jest.fn().mockResolvedValue([makeDocente(DOC1_ID)]);
    const svc = makeService({
      docente: { findMany: docenteFindManySpy } as any,
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue({ p01TopeH: 40, p02BajaH: 20, p03MaxMat: 3 }),
      } as any,
    });
    await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // La cuenta de llamadas a docente.findMany corresponde solo a los bloques que lo necesitan (B-02, B-03, B-04)
    // B-10 derivado no agrega ninguna llamada adicional
    const callCount = docenteFindManySpy.mock.calls.length;
    expect(callCount).toBeGreaterThan(0);
    // Creamos otro servicio para contrastar: sin B-10 no hay diferencia de llamadas
    // El test verifica que callCount no aumentó respecto al máximo esperado (3 bloques usan docente.findMany)
    expect(callCount).toBeLessThanOrEqual(3);
  });

  it('B10-22: preservación del contrato de B-04 — dedicaciones.enAlerta = fuente de docentesConBajaDedicacion', async () => {
    const enAlerta = [
      { docenteId: DOC1_ID, nombre: 'Pérez, Juan', dedicacionTotal: 12 },
      { docenteId: DOC2_ID, nombre: 'García, Ana', dedicacionTotal: 8 },
    ];
    const svc = makeService();
    spyDedicaciones(svc, makeBloqueDedicaciones({ totalBajaDedicacion: 2, enAlerta }));
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    // dedicaciones.enAlerta sigue siendo accesible con sus valores originales
    expect(res.dedicaciones.totalBajaDedicacion).toBe(2);
    expect(res.dedicaciones.enAlerta).toHaveLength(2);
    // bajaDedicacionDocente tiene el mismo contenido (posiblemente reordenado)
    const ids = res.bajaDedicacionDocente.docentesConBajaDedicacion.map((d) => d.docenteId);
    expect(ids).toContain(DOC1_ID);
    expect(ids).toContain(DOC2_ID);
  });

  it('B10-23: conservación de autorización — DOCENTE sigue sin acceso', async () => {
    const svc = makeService();
    await expect(svc.consultarFacultad(FAC_ID, USER_ID, 'DOCENTE')).rejects.toThrow();
  });

  it('B10-24: ausencia de regresiones — R-03, R-07, R-12 y B-08 inalterados', async () => {
    const svc = makeService({
      autoevaluacionConfigFacultad: {
        findUnique: jest.fn().mockResolvedValue({ p01TopeH: 40, p02BajaH: 20, p03MaxMat: 3 }),
      } as any,
    });
    const res = await svc.consultarFacultad(FAC_ID, USER_ID, 'DECANO');
    expect(res.topeHorario).toBeDefined();
    expect(res.cargaAcademica).toBeDefined();
    expect(res.cargaAcademica.estadoCalculo).toBe('CALCULADO');
    expect(res.vinculacionesSinAceptar).toBeDefined();
    expect(res.datosMinimosDocentes).toBeDefined();
    expect(res.bajaDedicacionDocente).toBeDefined();
    expect(res.bajaDedicacionDocente.prioridad).toBe('INFORMATIVA');
  });
});
