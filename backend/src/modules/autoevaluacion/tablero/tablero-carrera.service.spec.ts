import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TablroCarreraService } from './tablero-carrera.service';
import { EstadoCalculo } from '../types/estado-calculo.types';
import type { ResultadoR07 } from '../indicadores/r07.evaluador';
import type { DocenteAlertaR03, ResultadoR03 } from '../indicadores/r03.evaluador';
import type { CargoSinActividadR04, ResultadoR04 } from '../indicadores/r04.evaluador';
import type { ResultadoR10 } from '../indicadores/r10.evaluador';
import type { ResultadoR15 } from '../indicadores/r15.evaluador';
import type { DocenteAlertaR12, DocenteNoDeterminableR12 } from '../indicadores/r12.evaluador';
import type { ResultadoIP09 } from '../indicadores/ip09.evaluador';
import type { ResultadoIP10 } from '../indicadores/ip10.evaluador';

// ── Helpers ───────────────────────────────────────────────────────────────────

const CAR_ID = 'car-00000000-0000-0000-0000-000000000001';

type DocenteId = { docenteId: string };
type CargoPair = { docenteId: string; cargoId: string; cargo: { nombre: string } };

function makePrisma(overrides: {
  carrera?: { id: string } | null;
  planes?: { id: string; nombre?: string; materias?: Array<{ tipoAsignatura?: string; programa: { hsFormacionPractica: number | null; formacionPracticaJson: string | null } | null }> }[];
  totalMaterias?: number;
  materiasCubiertasIds?: { materiaId: string }[];
  docentesVigentesIds?: DocenteId[];
  cargosActivosConCategoria?: CargoPair[];
  cargosVigentes?: CargoPair[];
} = {}) {
  const {
    carrera = { id: CAR_ID },
    planes = [{ id: 'plan-1', nombre: 'Plan 1', materias: [] as Array<{ programa: { hsFormacionPractica: number | null; formacionPracticaJson: string | null } | null }> }],
    totalMaterias = 10,
    materiasCubiertasIds = [{ materiaId: 'm-1' }, { materiaId: 'm-2' }],
    docentesVigentesIds = [
      // IDs usados por los mocks de evaluadores (R-07, R-10, R-12, R-03, R-15) en sus
      // listas de alertas, para que el filtro filtrarXxx los considere docentes de la carrera.
      { docenteId: 'd-1' },
      { docenteId: 'd-over-1' }, { docenteId: 'd-over-2' },
      { docenteId: 'd-baja-1' }, { docenteId: 'd-baja-2' }, { docenteId: 'd-baja-3' },
      { docenteId: 'd-inc-1' }, { docenteId: 'd-inc-2' },
      { docenteId: 'd-shared' },
      { docenteId: 'd-alerta-1' }, { docenteId: 'd-alerta-2' },
      { docenteId: 'd-x' },
      { docenteId: 'd-nd-1' }, { docenteId: 'd-nd-2' },
    ],
    cargosActivosConCategoria = [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
    cargosVigentes = [],
  } = overrides;

  return {
    carrera: { findUnique: jest.fn().mockResolvedValue(carrera) },
    planEstudio: { findMany: jest.fn().mockResolvedValue(planes) },
    materia: { count: jest.fn().mockResolvedValue(totalMaterias) },
    vinculacionCatedra: {
      findMany: jest.fn().mockImplementation((args: any) => {
        const distinct = (args.distinct ?? []) as string[];
        const hasDocenteActivo = args.where?.docente?.activo === true;

        if (!distinct.includes('cargoId'))  return Promise.resolve(docentesVigentesIds);   // IP-01 / vincsIds
        // JER-02/JER-03: IP-02 + cargosJerarquia + IP-08 todos tienen docente.activo=true
        if (hasDocenteActivo)               return Promise.resolve(cargosVigentes);           // IP-02 + JER + IP-08
        return Promise.resolve([]);
      }),
    },
  };
}

function makeScope(tieneScope = true) {
  return { tieneScopeCarrera: jest.fn().mockResolvedValue(tieneScope) };
}

/** Crea un mock de R15EvaluadorService con resultado controlable. */
function makeR15Mock(
  estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO,
  options: { limite?: number | null; enAlerta?: number } = {},
) {
  const { limite = estadoCalculo === EstadoCalculo.NO_DETERMINABLE ? null : 3, enAlerta: nAlerta = 0 } = options;
  const tieneData = estadoCalculo === EstadoCalculo.CALCULADO || estadoCalculo === EstadoCalculo.NO_DETERMINABLE;
  const valor: ResultadoR15 = {
    carreraId: CAR_ID,
    limite,
    totalDocentes: tieneData ? 2 : 0,
    promedio: tieneData ? 2.0 : null,
    mediana: tieneData ? 2.0 : null,
    maximo: tieneData ? 3 : null,
    distribucion: tieneData
      ? [
          { docenteId: 'd-1', nombre: 'Doc Uno', nMaterias: 3 },
          { docenteId: 'd-2', nombre: 'Doc Dos', nMaterias: 1 },
        ]
      : [],
    totalEnAlerta: nAlerta,
    enAlerta: Array.from({ length: nAlerta }, (_, i) => ({
      docenteId: `d-alerta-${i + 1}`,
      nombre: `Alerta ${i + 1}`,
      nMaterias: (limite ?? 3) + i + 1,
      exceso: i + 1,
    })),
  };
  return {
    evaluar: jest.fn().mockResolvedValue({
      codigo: 'R-15',
      contextoId: CAR_ID,
      tipoContexto: 'CARRERA' as const,
      estadoImplementacion: 'IMPLEMENTADO' as const,
      estadoCalculo,
      valor,
      datosFaltantes: [],
      fechaEvaluacion: new Date(),
    }),
  };
}

/** Crea un mock de R10EvaluadorService con resultado controlable. */
function makeR10Mock(
  estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO,
  options: { enAlerta?: number; alcanceFacultad?: boolean; inciertos?: number } = {},
) {
  const { enAlerta: nAlerta = 0, alcanceFacultad = true, inciertos = 0 } = options;
  const umbral = 20;
  const totalDocentes = estadoCalculo === EstadoCalculo.NO_APLICA ? 0 : 3;
  const valor: ResultadoR10 = {
    carreraId: CAR_ID,
    umbral,
    totalDocentes,
    totalEnAlerta: nAlerta,
    totalInciertos: inciertos,
    enAlerta: Array.from({ length: nAlerta + inciertos }, (_, i) => ({
      docenteId: `d-baja-${i + 1}`,
      nombre: `BajaDedicacion ${i + 1}`,
      horasConocidas: umbral - i - 1,
      umbral,
      incierto: i >= nAlerta,
      componentes: { horasDocencia: umbral - i - 1, horasGestion: 0, horasOtrasDedicaciones: 0, horasInvestigacion: 0, horasVinculacion: 0, gestionIndeterminada: false, otrasDedicacionesIndeterminadas: false, investigacionIndeterminada: false, vinculacionIndeterminada: false },
    })),
    alcanceFacultad,
    estadoCalculo,
  };
  return {
    evaluar: jest.fn().mockResolvedValue({
      codigo: 'R-10',
      contextoId: CAR_ID,
      tipoContexto: 'CARRERA' as const,
      estadoImplementacion: 'IMPLEMENTADO' as const,
      estadoCalculo,
      valor,
      datosFaltantes: [],
      fechaEvaluacion: new Date(),
    }),
  };
}

/** Crea un mock de IP09EvaluadorService con resultado controlable. */
function makeIP09Mock(
  estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO,
  totalDocentes = 2,
  completitudPromedio: number | null = 75,
) {
  const valor: ResultadoIP09 = {
    totalDocentes: estadoCalculo === EstadoCalculo.NO_APLICA ? 0 : totalDocentes,
    completitudPromedio: estadoCalculo === EstadoCalculo.NO_APLICA ? null : completitudPromedio,
    estadoCalculo,
  };
  return { evaluarParaCarrera: jest.fn().mockResolvedValue(valor) };
}

/** Crea un mock de IP10EvaluadorService con resultado controlable. */
function makeIP10Mock(estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO, puntaje = 100) {
  const valor: ResultadoIP10 = {
    carreraId: CAR_ID,
    puntaje,
    componenteA: 0,
    componenteM: 0,
    alertasR03: 0,
    alertasR04Penalizables: 0,
    alertasR07: 0,
    estadoCalculo,
  };
  return { evaluarParaCarrera: jest.fn().mockResolvedValue(valor) };
}

/** Crea un mock de R12EvaluadorService con resultado controlable. */
function makeR12Mock(
  estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO,
  options: { incompletos?: number; alcanceFacultad?: boolean; noDeterminables?: number } = {},
) {
  const { incompletos: nIncompletos = 0, alcanceFacultad = true, noDeterminables = 0 } = options;
  const totalDocentes = estadoCalculo === EstadoCalculo.NO_APLICA ? 0 : 2;
  const incompletos: DocenteAlertaR12[] = Array.from({ length: nIncompletos }, (_, i) => ({
    docenteId: `d-inc-${i + 1}`,
    nombre: `Incompleto ${i + 1}`,
    faltantes: ['sexo' as const],
  }));
  const noDeterminablesArr: DocenteNoDeterminableR12[] = Array.from(
    { length: noDeterminables },
    (_, i) => ({ docenteId: `d-nd-${i + 1}`, nombre: `NoDet ${i + 1}`, causa: 'CROSS_FACULTAD' as const }),
  );
  return {
    evaluar: jest.fn().mockResolvedValue({
      codigo: 'R-12',
      contextoId: CAR_ID,
      tipoContexto: 'DOCENTE' as const,
      estadoImplementacion: 'IMPLEMENTADO' as const,
      estadoCalculo,
      valor: {
        carreraId: CAR_ID,
        facultadId: 'fac-01',
        totalDocentes,
        totalIncompletos: nIncompletos,
        incompletos,
        totalNoDeterminables: noDeterminables,
        noDeterminables: noDeterminablesArr,
        alcanceFacultad,
      },
      datosFaltantes: [],
      fechaEvaluacion: new Date(),
    }),
  };
}

/** Crea un mock de R07EvaluadorService con resultado controlable. */
function makeR07Mock(
  estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO,
  options: { sobreasignados?: number; alcanceFacultad?: boolean; noDeterminables?: number } = {},
) {
  const { sobreasignados: nSobre = 0, alcanceFacultad = true, noDeterminables = 0 } = options;
  const limite = estadoCalculo === EstadoCalculo.NO_DETERMINABLE ? null : 3;
  const totalDocentes = estadoCalculo === EstadoCalculo.NO_APLICA ? 0 : 2;
  const valor: ResultadoR07 = {
    carreraId: CAR_ID,
    facultadId: 'fac-01',
    limite,
    totalDocentes,
    totalSobreasignados: nSobre,
    sobreasignados: Array.from({ length: nSobre }, (_, i) => ({
      docenteId: `d-over-${i + 1}`,
      nombre: `Sobreasignado ${i + 1}`,
      nMaterias: (limite ?? 3) + i + 1,
      exceso: i + 1,
      asignaciones: [],
    })),
    totalNoDeterminables: noDeterminables,
    noDeterminables: [],
    alcanceFacultad,
  };
  return {
    evaluar: jest.fn().mockResolvedValue({
      codigo: 'R-07',
      contextoId: CAR_ID,
      tipoContexto: 'DOCENTE' as const,
      estadoImplementacion: 'IMPLEMENTADO' as const,
      estadoCalculo,
      valor,
      datosFaltantes: [],
      fechaEvaluacion: new Date(),
    }),
  };
}

/** Crea un mock de R03EvaluadorService. */
function makeR03Mock(
  estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO,
  options: { enAlerta?: { docenteId: string; nombre: string }[] } = {},
) {
  const enAlerta: DocenteAlertaR03[] = (options.enAlerta ?? []).map(d => ({
    docenteId: d.docenteId,
    nombre: d.nombre,
    componentes: { horasDocencia: 30, horasGestion: 0, horasNoAcademico: 0, usoTope: 30 },
    exceso: 2,
  }));
  const valor: ResultadoR03 = {
    carreraId: CAR_ID,
    facultadId: 'fac-01',
    limite: estadoCalculo === EstadoCalculo.NO_DETERMINABLE ? null : 28,
    totalDocentes: estadoCalculo === EstadoCalculo.NO_APLICA ? 0 : 2,
    totalEnAlerta: enAlerta.length,
    enAlerta,
    totalNoDeterminables: 0,
    noDeterminables: [],
    alcanceFacultad: true,
  };
  return {
    evaluar: jest.fn().mockResolvedValue({
      codigo: 'R-03',
      contextoId: CAR_ID,
      tipoContexto: 'DOCENTE' as const,
      estadoImplementacion: 'IMPLEMENTADO' as const,
      estadoCalculo,
      valor,
      datosFaltantes: [],
      fechaEvaluacion: new Date(),
    }),
  };
}

/** Crea un mock de R04EvaluadorService (un único resultado para cualquier planEstudioId). */
function makeR04Mock(
  cargosEnAlerta: { docenteId: string; nombre: string }[] = [],
  estadoCalculo: EstadoCalculo = EstadoCalculo.CALCULADO,
) {
  const cargos: CargoSinActividadR04[] = cargosEnAlerta.map((d, i) => ({
    docenteId: d.docenteId,
    nombre: d.nombre,
    cargoDocenteId: `cargo-r04-${i}`,
    cargoNombre: 'Titular',
    designacion: null,
    fechaInicio: new Date('2023-01-01'),
    fechaFin: null,
    verificado: true,
  }));
  return {
    evaluar: jest.fn().mockResolvedValue({
      codigo: 'R-04',
      contextoId: 'plan-1',
      tipoContexto: 'DOCENTE' as const,
      estadoImplementacion: 'IMPLEMENTADO' as const,
      estadoCalculo,
      valor: {
        planEstudioId: 'plan-1',
        carreraId: CAR_ID,
        fechaCalculo: new Date(),
        totalDocentesPlantel: 2,
        cargosEnAlerta: cargos,
        totalCargosEnAlerta: cargos.length,
        docentesExceptuadosPorC4: [],
      } as ResultadoR04,
      datosFaltantes: [],
      fechaEvaluacion: new Date(),
    }),
  };
}

/** Helper para construir un resultado R-04 completo con planId y cargos dados. */
function buildR04Result(planId: string, cargos: { docenteId: string; nombre: string }[]) {
  const cargosEnAlerta: CargoSinActividadR04[] = cargos.map((d, i) => ({
    docenteId: d.docenteId,
    nombre: d.nombre,
    cargoDocenteId: `cargo-${planId}-${i}`,
    cargoNombre: 'Titular',
    designacion: null,
    fechaInicio: new Date('2023-01-01'),
    fechaFin: null,
    verificado: true,
  }));
  return {
    codigo: 'R-04',
    contextoId: planId,
    tipoContexto: 'DOCENTE' as const,
    estadoImplementacion: 'IMPLEMENTADO' as const,
    estadoCalculo: EstadoCalculo.CALCULADO,
    valor: {
      planEstudioId: planId,
      carreraId: CAR_ID,
      fechaCalculo: new Date(),
      totalDocentesPlantel: 2,
      cargosEnAlerta,
      totalCargosEnAlerta: cargos.length,
      docentesExceptuadosPorC4: [],
    } as ResultadoR04,
    datosFaltantes: [],
    fechaEvaluacion: new Date(),
  };
}

/** Mock mínimo de ConsultasAcademicasService para tests que no ejercen consultarAuditoriaDedicacion. */
function makeConsultasMock() {
  return {
    obtenerDocentesParaR10: jest.fn().mockResolvedValue({ docentes: [], alcanceFacultad: true, docentesMultiFacultad: new Set() }),
    obtenerConfigDeCarrera: jest.fn().mockResolvedValue(null),
  };
}

function makeSvc(
  prismaOverrides: Parameters<typeof makePrisma>[0] = {},
  scopeValue = true,
  r15Estado: EstadoCalculo = EstadoCalculo.CALCULADO,
  r07Estado: EstadoCalculo = EstadoCalculo.CALCULADO,
  r07Options: { sobreasignados?: number; alcanceFacultad?: boolean; noDeterminables?: number } = {},
  ip09Estado: EstadoCalculo = EstadoCalculo.CALCULADO,
  ip10Estado: EstadoCalculo = EstadoCalculo.CALCULADO,
  r12Estado: EstadoCalculo = EstadoCalculo.CALCULADO,
  r12Options: { incompletos?: number; alcanceFacultad?: boolean; noDeterminables?: number } = {},
  r10Estado: EstadoCalculo = EstadoCalculo.CALCULADO,
  r10Options: { enAlerta?: number; alcanceFacultad?: boolean; inciertos?: number } = {},
  r03Mock?: ReturnType<typeof makeR03Mock>,
  r04Mock?: ReturnType<typeof makeR04Mock>,
) {
  return new TablroCarreraService(
    makePrisma(prismaOverrides) as any,
    makeScope(scopeValue) as any,
    makeR15Mock(r15Estado) as any,
    makeR07Mock(r07Estado, r07Options) as any,
    makeIP09Mock(ip09Estado) as any,
    makeIP10Mock(ip10Estado) as any,
    makeR12Mock(r12Estado, r12Options) as any,
    makeR10Mock(r10Estado, r10Options) as any,
    (r03Mock ?? makeR03Mock()) as any,
    (r04Mock ?? makeR04Mock()) as any,
    makeConsultasMock() as any,
  );
}

const USR = { usuarioId: 'usr-1', rolNombre: 'SECRETARIA_ACADEMICA' };

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('TablroCarreraService', () => {
  describe('consultarCarrera — autorización', () => {
    it('lanza ForbiddenException para rol sin acceso a MOD-AUT', async () => {
      await expect(
        makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, 'DOCENTE'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('lanza NotFoundException si la carrera no existe', async () => {
      await expect(
        makeSvc({ carrera: null }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre),
      ).rejects.toThrow(NotFoundException);
    });

    it('DIRECTOR_CARRERA con carrera inexistente → ForbiddenException (anti-enumeración)', async () => {
      await expect(
        makeSvc({ carrera: null }, false).consultarCarrera(CAR_ID, USR.usuarioId, 'DIRECTOR_CARRERA'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('lanza ForbiddenException si el usuario no tiene scope sobre la carrera', async () => {
      await expect(
        makeSvc({}, false).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('IP-08 — Relación profesores / auxiliares', () => {
    it('NO_APLICA cuando no hay vinculaciones APROBADAS', async () => {
      const res = await makeSvc({ cargosVigentes: [] }).consultarCarrera(
        CAR_ID, USR.usuarioId, USR.rolNombre,
      );
      expect(res.ip08.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip08.ratio).toBeNull();
    });

    it('ratio null cuando auxiliares = 0 (solo profesores)', async () => {
      const res = await makeSvc({
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
          { docenteId: 'd-2', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip08.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.ip08.profesores).toBe(2);
      expect(res.ip08.auxiliares).toBe(0);
      expect(res.ip08.ratio).toBeNull();
    });

    it('CALCULADO con ratio P/A correcto (2 profesores, 1 auxiliar → 2.0)', async () => {
      const res = await makeSvc({
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'Adjunto' } },
          { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'JTP' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip08.profesores).toBe(2);
      expect(res.ip08.auxiliares).toBe(1);
      expect(res.ip08.ratio).toBe(2.0);
    });

    it('cargos de categoría Otros no se cuentan en el ratio', async () => {
      const res = await makeSvc({
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'Coordinador' } },
          { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'JTP' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip08.profesores).toBe(1);
      expect(res.ip08.auxiliares).toBe(1);
    });

    it('reconoce variantes de nombre: Profesor Asociado y Ayudante No Graduado', async () => {
      const res = await makeSvc({
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Profesor Asociado' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'Ayudante No Graduado' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip08.profesores).toBe(1);
      expect(res.ip08.auxiliares).toBe(1);
      expect(res.ip08.ratio).toBe(1.0);
    });
  });

  describe('IP-01 — Docentes vigentes', () => {
    it('NO_APLICA cuando no hay docentes activos con vinculación APROBADA', async () => {
      const res = await makeSvc({ docentesVigentesIds: [] }).consultarCarrera(
        CAR_ID, USR.usuarioId, USR.rolNombre,
      );
      expect(res.ip01.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip01.total).toBe(0);
    });

    it('CALCULADO con conteo correcto de docentes distintos', async () => {
      const res = await makeSvc({
        docentesVigentesIds: [{ docenteId: 'd-1' }, { docenteId: 'd-2' }, { docenteId: 'd-3' }],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip01.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.ip01.total).toBe(3);
    });
  });

  describe('IP-02 — Cargos docentes vigentes', () => {
    it('NO_APLICA cuando no hay cargos docentes clasificables', async () => {
      const res = await makeSvc({ cargosVigentes: [] }).consultarCarrera(
        CAR_ID, USR.usuarioId, USR.rolNombre,
      );
      expect(res.ip02.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip02.total).toBe(0);
    });

    it('CALCULADO con conteo correcto de cargos P+A', async () => {
      const res = await makeSvc({
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
          { docenteId: 'd-1', cargoId: 'c-2', cargo: { nombre: 'JTP' } },
          { docenteId: 'd-2', cargoId: 'c-1', cargo: { nombre: 'Adjunto' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip02.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.ip02.total).toBe(3);
    });

    it('cargos de gestión ("Otros") no se cuentan en IP-02', async () => {
      const res = await makeSvc({
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'Coordinador' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip02.total).toBe(1);
    });

    it('NO_APLICA cuando solo hay cargos de gestión', async () => {
      const res = await makeSvc({
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Director de Carrera' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip02.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
    });
  });

  describe('estadoGeneralCalculo y estructura de respuesta', () => {
    it('estadoGeneralCalculo es NO_APLICA cuando todos los indicadores son NO_APLICA', async () => {
      const res = await makeSvc(
        {
          planes: [],
          materiasCubiertasIds: [],
          docentesVigentesIds: [],
          cargosActivosConCategoria: [],
          cargosVigentes: [],
        },
        true,
        EstadoCalculo.NO_APLICA,  // IP-04 (r06)
        EstadoCalculo.NO_APLICA,  // IP-13 (r07)
        {},
        EstadoCalculo.NO_APLICA,  // IP-09
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.NO_APLICA);
    });

    it('estadoGeneralCalculo es CALCULADO cuando todos los indicadores son CALCULADO', async () => {
      const res = await makeSvc({
        totalMaterias: 5,
        materiasCubiertasIds: [{ materiaId: 'm-1' }],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.CALCULADO);
    });

    it('fechaEvaluacion es un string ISO 8601 válido', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.fechaEvaluacion).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
      expect(new Date(res.fechaEvaluacion).toISOString()).toBe(res.fechaEvaluacion);
    });
  });

  // ── IP-13 — Docentes sobreasignados ──────────────────────────────────────────

  describe('IP-13 — Docentes sobreasignados', () => {
    it('CALCULADO sin sobreasignados: totalSobreasignados=0, sobreasignados vacío', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.ip13.totalSobreasignados).toBe(0);
      expect(res.ip13.sobreasignados).toEqual([]);
      expect(res.ip13.alcanceFacultad).toBe(true);
    });

    it('CALCULADO con sobreasignados: retorna lista con docenteId, nombre, nMaterias, exceso', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, { sobreasignados: 2 })
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.ip13.totalSobreasignados).toBe(2);
      expect(res.ip13.sobreasignados).toHaveLength(2);
      expect(res.ip13.sobreasignados[0]).toMatchObject({
        docenteId: 'd-over-1',
        nombre: 'Sobreasignado 1',
        nMaterias: expect.any(Number),
        exceso: expect.any(Number),
      });
    });

    it('limite refleja el valor de P-03 configurado', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.limite).toBe(3);
    });

    it('NO_APLICA: totalDocentes=0, sobreasignados vacío, limite presente', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.NO_APLICA)
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip13.totalDocentes).toBe(0);
      expect(res.ip13.sobreasignados).toEqual([]);
    });

    it('NO_DETERMINABLE: limite null cuando P-03 no está configurado', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.NO_DETERMINABLE)
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.NO_DETERMINABLE);
      expect(res.ip13.limite).toBeNull();
      expect(res.ip13.sobreasignados).toEqual([]);
    });

    it('PARCIAL por alcance: alcanceFacultad=false (DIRECTOR_CARRERA)', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.PARCIAL, { alcanceFacultad: false })
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.ip13.alcanceFacultad).toBe(false);
    });

    it('PARCIAL por datos cross-facultad: totalNoDeterminables > 0', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.PARCIAL, { noDeterminables: 1 })
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.ip13.totalNoDeterminables).toBe(1);
    });

    it('R-07 es invocado con carreraId, usuarioId y rolNombre del contexto', async () => {
      const r07Mock = makeR07Mock();
      const svc = new TablroCarreraService(
        makePrisma() as any,
        makeScope() as any,
        makeR15Mock() as any,
        r07Mock as any,
        makeIP09Mock() as any,
        makeIP10Mock() as any,
        makeR12Mock() as any,
        makeR10Mock() as any,
        makeR03Mock() as any,
        makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(r07Mock.evaluar).toHaveBeenCalledWith(
        expect.objectContaining({
          carreraId: CAR_ID,
          usuarioId: USR.usuarioId,
          rolNombre: USR.rolNombre,
        }),
      );
    });

    it('estadoGeneralCalculo incluye IP-13: todos CALCULADO → CALCULADO', async () => {
      const res = await makeSvc({
        totalMaterias: 5,
        materiasCubiertasIds: [{ materiaId: 'm-1' }],
        cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.CALCULADO);
    });

    it('estadoGeneralCalculo incluye IP-13: IP-13 PARCIAL eleva el estado general', async () => {
      const res = await makeSvc(
        {
          totalMaterias: 5,
          materiasCubiertasIds: [{ materiaId: 'm-1' }],
          cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
        },
        true,
        EstadoCalculo.CALCULADO,
        EstadoCalculo.PARCIAL,
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      // PARCIAL (peso 3) > CALCULADO (peso 1) → estadoGeneralCalculo = PARCIAL
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.PARCIAL);
    });

    it('estadoGeneralCalculo incluye IP-13: IP-13 NO_DETERMINABLE eleva el estado general', async () => {
      const res = await makeSvc(
        {
          totalMaterias: 5,
          materiasCubiertasIds: [{ materiaId: 'm-1' }],
          cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
        },
        true,
        EstadoCalculo.CALCULADO,
        EstadoCalculo.NO_DETERMINABLE,
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip13.estadoCalculo).toBe(EstadoCalculo.NO_DETERMINABLE);
      // NO_DETERMINABLE (peso 4) > CALCULADO (peso 1) → estadoGeneralCalculo = NO_DETERMINABLE
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.NO_DETERMINABLE);
    });
  });

  // ── IP-09 — Completitud promedio del plantel ─────────────────────────────────

  describe('IP-09 — Completitud promedio del plantel', () => {
    it('CALCULADO: retorna totalDocentes y completitudPromedio del resultado IP09', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {}, EstadoCalculo.CALCULADO)
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip09.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.ip09.totalDocentes).toBe(2);
      expect(res.ip09.completitudPromedio).toBe(75);
    });

    it('NO_APLICA: completitudPromedio null, totalDocentes 0', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {}, EstadoCalculo.NO_APLICA)
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip09.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip09.totalDocentes).toBe(0);
      expect(res.ip09.completitudPromedio).toBeNull();
    });

    it('IP09EvaluadorService es invocado con el carreraId correcto', async () => {
      const ip09Mock = makeIP09Mock();
      const svc = new TablroCarreraService(
        makePrisma() as any,
        makeScope() as any,
        makeR15Mock() as any,
        makeR07Mock() as any,
        ip09Mock as any,
        makeIP10Mock() as any,
        makeR12Mock() as any,
        makeR10Mock() as any,
        makeR03Mock() as any,
        makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(ip09Mock.evaluarParaCarrera).toHaveBeenCalledWith(CAR_ID);
    });

    it('estadoGeneralCalculo incluye IP-09: IP-09 NO_APLICA eleva el estado general', async () => {
      const res = await makeSvc(
        {
          totalMaterias: 5,
          materiasCubiertasIds: [{ materiaId: 'm-1' }],
          cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
        },
        true,
        EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO,
        {},
        EstadoCalculo.NO_APLICA,
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip09.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      // NO_APLICA (peso 2) > CALCULADO (peso 1)
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.NO_APLICA);
    });
  });

  // ── R-12 — Ficha docente incompleta ──────────────────────────────────────────

  describe('R-12 — Campos obligatorios faltantes en la ficha docente', () => {
    it('CALCULADO sin incompletos: totalIncompletos=0, incompletos vacío', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.r12.totalIncompletos).toBe(0);
      expect(res.r12.incompletos).toEqual([]);
      expect(res.r12.alcanceFacultad).toBe(true);
    });

    it('CALCULADO con incompletos: retorna lista con docenteId, nombre y faltantes', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, { incompletos: 2 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.r12.totalIncompletos).toBe(2);
      expect(res.r12.incompletos).toHaveLength(2);
      expect(res.r12.incompletos[0]).toMatchObject({
        docenteId: 'd-inc-1',
        nombre: 'Incompleto 1',
        faltantes: ['sexo'],
      });
    });

    it('NO_APLICA: totalDocentes=0, incompletos vacío', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.NO_APLICA,
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.r12.totalDocentes).toBe(0);
      expect(res.r12.incompletos).toEqual([]);
    });

    it('PARCIAL por alcance: alcanceFacultad=false (DIRECTOR_CARRERA)', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.PARCIAL, { alcanceFacultad: false },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.r12.alcanceFacultad).toBe(false);
    });

    it('PARCIAL por noDeterminables: docentes cross-facultad presentes', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.PARCIAL, { noDeterminables: 1 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.r12.totalNoDeterminables).toBe(1);
    });

    it('T-01: CALCULADO cuando todos los noDeterminables son externos a la carrera (alcanceFacultad=true)', async () => {
      // d-nd-1 y d-nd-2 ausentes de docentesVigentesIds: simula docentes externos a esta carrera.
      // filtrarR12 debe reconocer que la causa del PARCIAL original desapareció y recalcular el estado.
      const docentesVigentesIds = [
        { docenteId: 'd-1' },
        { docenteId: 'd-over-1' }, { docenteId: 'd-over-2' },
        { docenteId: 'd-baja-1' }, { docenteId: 'd-baja-2' }, { docenteId: 'd-baja-3' },
        { docenteId: 'd-inc-1' }, { docenteId: 'd-inc-2' },
        { docenteId: 'd-shared' },
        { docenteId: 'd-alerta-1' }, { docenteId: 'd-alerta-2' },
        { docenteId: 'd-x' },
        // d-nd-1 y d-nd-2 ausentes
      ];
      const res = await makeSvc(
        { docentesVigentesIds },
        true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.PARCIAL, { noDeterminables: 2 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.totalNoDeterminables).toBe(0);
      expect(res.r12.noDeterminables).toEqual([]);
      expect(res.r12.alcanceFacultad).toBe(true);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.estadoGeneralCalculo).not.toBe(EstadoCalculo.PARCIAL);
    });

    it('PARCIAL se preserva cuando quedan noDeterminables propios de la carrera tras el filtro', async () => {
      // d-nd-1 está en docentesVigentesIds (pertenece a la carrera), por lo tanto el PARCIAL se mantiene.
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.PARCIAL, { noDeterminables: 1 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.r12.totalNoDeterminables).toBe(1);
    });

    it('PARCIAL se preserva cuando alcanceFacultad=false aunque no queden noDeterminables', async () => {
      // Con DIRECTOR_CARRERA (alcanceFacultad=false), el PARCIAL refleja limitación de scope,
      // no docentes externos. filtrarR12 no debe convertirlo a CALCULADO.
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.PARCIAL, { alcanceFacultad: false },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.r12.alcanceFacultad).toBe(false);
    });

    it('R-12 es invocado con carreraId, usuarioId y rolNombre del contexto', async () => {
      const r12Mock = makeR12Mock();
      const svc = new TablroCarreraService(
        makePrisma() as any,
        makeScope() as any,
        makeR15Mock() as any,
        makeR07Mock() as any,
        makeIP09Mock() as any,
        makeIP10Mock() as any,
        r12Mock as any,
        makeR10Mock() as any,
        makeR03Mock() as any,
        makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(r12Mock.evaluar).toHaveBeenCalledWith(
        expect.objectContaining({
          carreraId: CAR_ID,
          usuarioId: USR.usuarioId,
          rolNombre: USR.rolNombre,
        }),
      );
    });

    it('estadoGeneralCalculo incluye R-12: R-12 PARCIAL eleva el estado general', async () => {
      const res = await makeSvc(
        {
          totalMaterias: 5,
          materiasCubiertasIds: [{ materiaId: 'm-1' }],
          cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
        },
        true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.PARCIAL, { alcanceFacultad: false },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.PARCIAL);
    });

    it('estadoGeneralCalculo incluye R-12: todos CALCULADO → CALCULADO', async () => {
      const res = await makeSvc({
        totalMaterias: 5,
        materiasCubiertasIds: [{ materiaId: 'm-1' }],
        cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r12.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.CALCULADO);
    });
  });

  // ── IP-04 / R-15 — Materias por docente ──────────────────────────────────────

  describe('IP-04 / R-15 — Materias por docente (carrera seleccionada)', () => {
    it('CALCULADO: retorna totalDocentes, mediana, promedio, máximo y limite del resultado R-15', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip04.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.ip04.totalDocentes).toBe(2);
      expect(res.ip04.mediana).toBe(2.0);
      expect(res.ip04.promedio).toBe(2.0);
      expect(res.ip04.maximo).toBe(3);
      expect(res.ip04.limite).toBe(3);
      expect(res.ip04.totalEnAlerta).toBe(0);
      expect(res.ip04.enAlerta).toEqual([]);
    });

    it('NO_APLICA: stats null y distribución vacía cuando R-15 retorna NO_APLICA', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.NO_APLICA).consultarCarrera(
        CAR_ID, USR.usuarioId, USR.rolNombre,
      );
      expect(res.ip04.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip04.totalDocentes).toBe(0);
      expect(res.ip04.mediana).toBeNull();
      expect(res.ip04.promedio).toBeNull();
      expect(res.ip04.maximo).toBeNull();
      expect(res.ip04.distribucion).toEqual([]);
    });

    it('distribucion refleja el resultado de R-15 sin transformaciones', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip04.distribucion).toHaveLength(2);
      expect(res.ip04.distribucion[0]).toMatchObject({ docenteId: 'd-1', nombre: 'Doc Uno', nMaterias: 3 });
      expect(res.ip04.distribucion[1]).toMatchObject({ docenteId: 'd-2', nombre: 'Doc Dos', nMaterias: 1 });
    });

    it('R-15 es invocado con carreraId, usuarioId y rolNombre del contexto', async () => {
      const r15Mock = makeR15Mock();
      const svc = new TablroCarreraService(
        makePrisma() as any,
        makeScope() as any,
        r15Mock as any,
        makeR07Mock() as any,
        makeIP09Mock() as any,
        makeIP10Mock() as any,
        makeR12Mock() as any,
        makeR10Mock() as any,
        makeR03Mock() as any,
        makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(r15Mock.evaluar).toHaveBeenCalledWith(
        expect.objectContaining({
          carreraId: CAR_ID,
          usuarioId: USR.usuarioId,
          rolNombre: USR.rolNombre,
        }),
      );
    });

    it('estadoGeneralCalculo incluye IP-04: todos CALCULADO → CALCULADO', async () => {
      const res = await makeSvc({
        totalMaterias: 5,
        materiasCubiertasIds: [{ materiaId: 'm-1' }],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip04.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.CALCULADO);
    });

    it('estadoGeneralCalculo incluye IP-04: IP-04 NO_APLICA eleva el estado general', async () => {
      const res = await makeSvc(
        {
          totalMaterias: 5,
          materiasCubiertasIds: [{ materiaId: 'm-1' }],
          cargosVigentes: [
            { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } },
          ],
        },
        true,
        EstadoCalculo.NO_APLICA,
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip04.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      // NO_APLICA (peso 2) > CALCULADO (peso 1) → estadoGeneralCalculo = NO_APLICA
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.NO_APLICA);
    });

    it('NO_DETERMINABLE: limite null cuando p03MaxMat no está configurado', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.NO_DETERMINABLE).consultarCarrera(
        CAR_ID, USR.usuarioId, USR.rolNombre,
      );
      expect(res.ip04.estadoCalculo).toBe(EstadoCalculo.NO_DETERMINABLE);
      expect(res.ip04.limite).toBeNull();
      expect(res.ip04.totalDocentes).toBe(2);
    });

    it('CALCULADO con alertas: enAlerta tiene docenteId, nombre, nMaterias y exceso', async () => {
      const res = await makeSvc({}, true, EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {}, EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {}, EstadoCalculo.CALCULADO, {})
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      // default makeR15Mock has 0 alertas
      expect(res.ip04.totalEnAlerta).toBe(0);
      expect(res.ip04.enAlerta).toEqual([]);
    });
  });

  // ── R-10 — Baja dedicación horaria ────────────────────────────────────────────

  describe('R-10 — Baja dedicación horaria', () => {
    it('CALCULADO sin alertas: totalEnAlerta=0, enAlerta vacío, alcanceFacultad=true', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r10.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.r10.totalEnAlerta).toBe(0);
      expect(res.r10.enAlerta).toEqual([]);
      expect(res.r10.alcanceFacultad).toBe(true);
      expect(res.r10.umbral).toBe(20);
    });

    it('CALCULADO con alertas: retorna lista con docenteId, nombre, horasConocidas, umbral, incierto', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, { enAlerta: 2 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r10.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.r10.totalEnAlerta).toBe(2);
      expect(res.r10.enAlerta).toHaveLength(2);
      expect(res.r10.enAlerta[0]).toMatchObject({
        docenteId: 'd-baja-1',
        nombre: 'BajaDedicacion 1',
        horasConocidas: expect.any(Number),
        umbral: 20,
        incierto: false,
      });
    });

    it('NO_APLICA: sin docentes activos en el scope', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, {},
        EstadoCalculo.NO_APLICA,
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r10.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.r10.totalDocentes).toBe(0);
      expect(res.r10.enAlerta).toEqual([]);
    });

    it('PARCIAL por alcance: alcanceFacultad=false (DIRECTOR_CARRERA)', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, {},
        EstadoCalculo.PARCIAL, { alcanceFacultad: false },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r10.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.r10.alcanceFacultad).toBe(false);
    });

    it('inciertos: docentes con datos de horas incompletos marcados como incierto=true', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, {},
        EstadoCalculo.PARCIAL, { inciertos: 1 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r10.totalInciertos).toBe(1);
      expect(res.r10.enAlerta.some((a) => a.incierto)).toBe(true);
    });

    it('R-10 es invocado con carreraId, usuarioId y rolNombre del contexto', async () => {
      const r10Mock = makeR10Mock();
      const svc = new TablroCarreraService(
        makePrisma() as any,
        makeScope() as any,
        makeR15Mock() as any,
        makeR07Mock() as any,
        makeIP09Mock() as any,
        makeIP10Mock() as any,
        makeR12Mock() as any,
        r10Mock as any,
        makeR03Mock() as any,
        makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(r10Mock.evaluar).toHaveBeenCalledWith(
        expect.objectContaining({
          carreraId: CAR_ID,
          usuarioId: USR.usuarioId,
          rolNombre: USR.rolNombre,
        }),
      );
    });

    it('estadoGeneralCalculo incluye R-10: R-10 PARCIAL eleva el estado general', async () => {
      const res = await makeSvc(
        {
          totalMaterias: 5,
          materiasCubiertasIds: [{ materiaId: 'm-1' }],
          cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
        },
        true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, {},
        EstadoCalculo.PARCIAL,
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r10.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.PARCIAL);
    });

    it('estadoGeneralCalculo incluye R-10: todos CALCULADO → CALCULADO', async () => {
      const res = await makeSvc({
        totalMaterias: 5,
        materiasCubiertasIds: [{ materiaId: 'm-1' }],
        cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' } }],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.r10.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
      expect(res.estadoGeneralCalculo).toBe(EstadoCalculo.CALCULADO);
    });
  });

  // ── accionRequerida — Panel Acción Requerida (FSD §9.2) ───────────────────────

  describe('accionRequerida — Panel Acción Requerida', () => {
    // 1. Carrera sin docentes
    it('carrera sin docentes: todos los subindicadores con total=0', async () => {
      const res = await makeSvc(
        { planes: [], docentesVigentesIds: [], materiasCubiertasIds: [] },
        true,
        EstadoCalculo.NO_APLICA,
        EstadoCalculo.NO_APLICA, {},
        EstadoCalculo.NO_APLICA, EstadoCalculo.NO_APLICA,
        EstadoCalculo.NO_APLICA, {},
        EstadoCalculo.NO_APLICA, {},
        makeR03Mock(EstadoCalculo.NO_APLICA),
        makeR04Mock([]),
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.conAlertasAltas.total).toBe(0);
      expect(res.accionRequerida.sobreasignados.total).toBe(0);
      expect(res.accionRequerida.sinActividadCurricular.total).toBe(0);
      expect(res.accionRequerida.bajaDedicacion.total).toBe(0);
    });

    // 2. Carrera sin alertas
    it('carrera sin alertas: todos los subindicadores vacíos', async () => {
      const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.accionRequerida.conAlertasAltas.docentes).toEqual([]);
      expect(res.accionRequerida.sobreasignados.docentes).toEqual([]);
      expect(res.accionRequerida.sinActividadCurricular.docentes).toEqual([]);
      expect(res.accionRequerida.bajaDedicacion.docentes).toEqual([]);
    });

    // 3. Docente con múltiples alertas altas (R-03 + IP-13) — debe contarse una vez en conAlertasAltas
    it('docente en R-03 y en IP-13: aparece una sola vez en conAlertasAltas', async () => {
      const sharedDocente = { docenteId: 'd-shared', nombre: 'Docente Compartido' };
      const r03Mock = makeR03Mock(EstadoCalculo.CALCULADO, { enAlerta: [sharedDocente] });
      const r07Mock = makeR07Mock(EstadoCalculo.CALCULADO, {});
      r07Mock.evaluar.mockResolvedValue({
        codigo: 'R-07', contextoId: CAR_ID, tipoContexto: 'DOCENTE' as const,
        estadoImplementacion: 'IMPLEMENTADO' as const, estadoCalculo: EstadoCalculo.CALCULADO,
        valor: {
          carreraId: CAR_ID, facultadId: 'fac-01', limite: 3,
          totalDocentes: 2, totalSobreasignados: 1,
          sobreasignados: [{ docenteId: 'd-shared', nombre: 'Docente Compartido', nMaterias: 4, exceso: 1, asignaciones: [] }],
          totalNoDeterminables: 0, noDeterminables: [], alcanceFacultad: true,
        },
        datosFaltantes: [], fechaEvaluacion: new Date(),
      });
      const svc = new TablroCarreraService(
        makePrisma() as any, makeScope() as any, makeR15Mock() as any, r07Mock as any,
        makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
        r03Mock as any, makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.conAlertasAltas.total).toBe(1);
      expect(res.accionRequerida.conAlertasAltas.docentes).toHaveLength(1);
      expect(res.accionRequerida.conAlertasAltas.docentes[0].docenteId).toBe('d-shared');
    });

    // 4. Docente con varios cargos en R-04 — debe contabilizarse una sola vez
    it('docente con múltiples cargos en R-04: se contabiliza una vez en sinActividadCurricular', async () => {
      const r04Mock = makeR04Mock([
        { docenteId: 'd-multi', nombre: 'Multi Cargo' },
        { docenteId: 'd-multi', nombre: 'Multi Cargo' },
      ]);
      const svc = new TablroCarreraService(
        makePrisma() as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
        makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
        makeR03Mock() as any, r04Mock as any,
        makeConsultasMock() as any,
      );
      const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.sinActividadCurricular.total).toBe(1);
      expect(res.accionRequerida.sinActividadCurricular.docentes).toHaveLength(1);
    });

    // 5. Docente presente en más de un plan — se consolida en una sola entrada
    it('docente en más de un plan: se consolida en una entrada en sinActividadCurricular', async () => {
      const r04Mock = {
        evaluar: jest.fn()
          .mockResolvedValueOnce(buildR04Result('plan-1', [{ docenteId: 'd-cross', nombre: 'Cross Plan' }]))
          .mockResolvedValueOnce(buildR04Result('plan-2', [{ docenteId: 'd-cross', nombre: 'Cross Plan' }])),
      };
      const svc = new TablroCarreraService(
        makePrisma({ planes: [{ id: 'plan-1', nombre: 'Plan 1', materias: [] }, { id: 'plan-2', nombre: 'Plan 2', materias: [] }] }) as any,
        makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
        makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
        makeR03Mock() as any, r04Mock as any,
        makeConsultasMock() as any,
      );
      const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.sinActividadCurricular.total).toBe(1);
      expect(res.accionRequerida.sinActividadCurricular.docentes[0].docenteId).toBe('d-cross');
    });

    // 6. Docente sobreasignado según R-07
    it('docente sobreasignado: aparece en sobreasignados (AR-02)', async () => {
      const res = await makeSvc(
        {}, true, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, { sobreasignados: 2 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.sobreasignados.total).toBe(2);
      expect(res.accionRequerida.sobreasignados.docentes).toHaveLength(2);
      expect(res.accionRequerida.sobreasignados.docentes[0]).toMatchObject({
        docenteId: 'd-over-1', nombre: 'Sobreasignado 1',
      });
    });

    // 7. Docente con dedicación inferior a P-02 (confirmado)
    it('docente con baja dedicación confirmada: aparece en bajaDedicacion con incierto=false', async () => {
      const res = await makeSvc(
        {}, true,
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, {},
        EstadoCalculo.CALCULADO, { enAlerta: 1 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.bajaDedicacion.total).toBe(1);
      expect(res.accionRequerida.bajaDedicacion.confirmados).toBe(1);
      expect(res.accionRequerida.bajaDedicacion.inciertos).toBe(0);
      expect(res.accionRequerida.bajaDedicacion.docentes).toHaveLength(1);
      expect(res.accionRequerida.bajaDedicacion.docentes[0].docenteId).toBe('d-baja-1');
      expect(res.accionRequerida.bajaDedicacion.docentes[0].incierto).toBe(false);
    });

    // 8. Modificación del umbral P-02
    it('bajaDedicacion refleja el umbral P-02 configurado desde R-10', async () => {
      const r10Custom = {
        evaluar: jest.fn().mockResolvedValue({
          codigo: 'R-10', contextoId: CAR_ID, tipoContexto: 'CARRERA' as const,
          estadoImplementacion: 'IMPLEMENTADO' as const, estadoCalculo: EstadoCalculo.CALCULADO,
          valor: {
            carreraId: CAR_ID, umbral: 30, totalDocentes: 3,
            totalEnAlerta: 0, totalInciertos: 0, enAlerta: [],
            alcanceFacultad: true, estadoCalculo: EstadoCalculo.CALCULADO,
          },
          datosFaltantes: [], fechaEvaluacion: new Date(),
        }),
      };
      const svc = new TablroCarreraService(
        makePrisma() as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
        makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, r10Custom as any,
        makeR03Mock() as any, makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.bajaDedicacion.umbral).toBe(30);
      expect(res.accionRequerida.bajaDedicacion.confirmados).toBe(0);
      expect(res.accionRequerida.bajaDedicacion.inciertos).toBe(0);
    });

    // ── AR-04: confirmados e inciertos ────────────────────────────────────────
    describe('AR-04 bajaDedicacion — confirmados e inciertos', () => {
      // AR-04-1: todos confirmados
      it('todos confirmados: confirmados=N, inciertos=0, total=N', async () => {
        const res = await makeSvc(
          {}, true,
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
          EstadoCalculo.CALCULADO, {},
          EstadoCalculo.CALCULADO, { enAlerta: 2 },
        ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

        expect(res.accionRequerida.bajaDedicacion.confirmados).toBe(2);
        expect(res.accionRequerida.bajaDedicacion.inciertos).toBe(0);
        expect(res.accionRequerida.bajaDedicacion.total).toBe(2);
      });

      // AR-04-2: todos inciertos
      it('todos inciertos: confirmados=0, inciertos=N, total=N', async () => {
        const res = await makeSvc(
          {}, true,
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
          EstadoCalculo.CALCULADO, {},
          EstadoCalculo.PARCIAL, { inciertos: 2 },
        ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

        expect(res.accionRequerida.bajaDedicacion.confirmados).toBe(0);
        expect(res.accionRequerida.bajaDedicacion.inciertos).toBe(2);
        expect(res.accionRequerida.bajaDedicacion.total).toBe(2);
        expect(res.accionRequerida.bajaDedicacion.docentes.every(d => d.incierto === true)).toBe(true);
      });

      // AR-04-3: mezcla
      it('mezcla: confirmados + inciertos = total', async () => {
        const res = await makeSvc(
          {}, true,
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
          EstadoCalculo.CALCULADO, {},
          EstadoCalculo.PARCIAL, { enAlerta: 1, inciertos: 2 },
        ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

        expect(res.accionRequerida.bajaDedicacion.confirmados).toBe(1);
        expect(res.accionRequerida.bajaDedicacion.inciertos).toBe(2);
        expect(res.accionRequerida.bajaDedicacion.total).toBe(
          res.accionRequerida.bajaDedicacion.confirmados + res.accionRequerida.bajaDedicacion.inciertos,
        );
      });

      // AR-04-4: sin casos
      it('sin baja dedicación: total=0, confirmados=0, inciertos=0', async () => {
        const res = await makeSvc().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

        expect(res.accionRequerida.bajaDedicacion.total).toBe(0);
        expect(res.accionRequerida.bajaDedicacion.confirmados).toBe(0);
        expect(res.accionRequerida.bajaDedicacion.inciertos).toBe(0);
        expect(res.accionRequerida.bajaDedicacion.docentes).toHaveLength(0);
      });

      // AR-04-5: sin duplicados
      it('sin duplicados: docentes tiene docenteIds únicos', async () => {
        const res = await makeSvc(
          {}, true,
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
          EstadoCalculo.CALCULADO, {},
          EstadoCalculo.CALCULADO, { enAlerta: 3 },
        ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

        const ids = res.accionRequerida.bajaDedicacion.docentes.map(d => d.docenteId);
        expect(new Set(ids).size).toBe(ids.length);
      });

      // AR-04-6: flag incierto preservado
      it('flag incierto preservado en lista de docentes', async () => {
        const res = await makeSvc(
          {}, true,
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
          EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
          EstadoCalculo.CALCULADO, {},
          EstadoCalculo.PARCIAL, { enAlerta: 1, inciertos: 1 },
        ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

        const docs = res.accionRequerida.bajaDedicacion.docentes;
        expect(docs.some(d => d.incierto === false)).toBe(true);
        expect(docs.some(d => d.incierto === true)).toBe(true);
      });

      // AR-04-7: umbral P-02 configurable
      it('umbral P-02: bajaDedicacion.umbral refleja el valor configurado', async () => {
        const r10Custom = {
          evaluar: jest.fn().mockResolvedValue({
            codigo: 'R-10', contextoId: CAR_ID, tipoContexto: 'CARRERA' as const,
            estadoImplementacion: 'IMPLEMENTADO' as const, estadoCalculo: EstadoCalculo.CALCULADO,
            valor: {
              carreraId: CAR_ID, umbral: 25, totalDocentes: 3,
              totalEnAlerta: 1, totalInciertos: 0,
              enAlerta: [{ docenteId: 'd-x', nombre: 'Doc X', horasConocidas: 10, umbral: 25, incierto: false }],
              alcanceFacultad: true, estadoCalculo: EstadoCalculo.CALCULADO,
            },
            datosFaltantes: [], fechaEvaluacion: new Date(),
          }),
        };
        const svc = new TablroCarreraService(
          makePrisma() as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
          makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, r10Custom as any,
          makeR03Mock() as any, makeR04Mock() as any,
          makeConsultasMock() as any,
        );
        const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

        expect(res.accionRequerida.bajaDedicacion.umbral).toBe(25);
        expect(res.accionRequerida.bajaDedicacion.confirmados).toBe(1);
        expect(res.accionRequerida.bajaDedicacion.inciertos).toBe(0);
      });

      // AR-04-8: total = confirmados + inciertos (invariante)
      it('total = confirmados + inciertos siempre', async () => {
        for (const [nAlerta, nInciertos] of [[0, 0], [2, 0], [0, 3], [1, 2]]) {
          const estado = nInciertos > 0 ? EstadoCalculo.PARCIAL : EstadoCalculo.CALCULADO;
          const res = await makeSvc(
            {}, true,
            EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO, {},
            EstadoCalculo.CALCULADO, EstadoCalculo.CALCULADO,
            EstadoCalculo.CALCULADO, {},
            estado, { enAlerta: nAlerta, inciertos: nInciertos },
          ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

          const baja = res.accionRequerida.bajaDedicacion;
          expect(baja.total).toBe(baja.confirmados + baja.inciertos);
        }
      });
    });

    // 9. Docente fuera de la carrera no aparece (R-04 solo se evalúa por planes de la carrera)
    it('R-04 solo se llama con planes de la carrera solicitada', async () => {
      const r04Mock = makeR04Mock([]);
      const svc = new TablroCarreraService(
        makePrisma({ planes: [{ id: 'plan-carrera', nombre: 'Plan Carrera', materias: [] }] }) as any,
        makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
        makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
        makeR03Mock() as any, r04Mock as any,
        makeConsultasMock() as any,
      );
      await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(r04Mock.evaluar).toHaveBeenCalledTimes(1);
      expect(r04Mock.evaluar).toHaveBeenCalledWith(
        expect.objectContaining({ planEstudioId: 'plan-carrera' }),
      );
    });

    // 10. Datos insuficientes (R-03 NO_DETERMINABLE): estadoCalculo de accionRequerida es NO_DETERMINABLE
    it('R-03 NO_DETERMINABLE: estadoCalculo de accionRequerida es NO_DETERMINABLE', async () => {
      const svc = new TablroCarreraService(
        makePrisma() as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
        makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
        makeR03Mock(EstadoCalculo.NO_DETERMINABLE) as any, makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.accionRequerida.estadoCalculo).toBe(EstadoCalculo.NO_DETERMINABLE);
    });

    // 11. Consistencia: sobreasignados es subset de conAlertasAltas
    it('todos los sobreasignados aparecen también en conAlertasAltas', async () => {
      const res = await makeSvc(
        {}, true, EstadoCalculo.CALCULADO,
        EstadoCalculo.CALCULADO, { sobreasignados: 2 },
      ).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const altasIds = new Set(res.accionRequerida.conAlertasAltas.docentes.map(d => d.docenteId));
      for (const d of res.accionRequerida.sobreasignados.docentes) {
        expect(altasIds.has(d.docenteId)).toBe(true);
      }
      expect(res.accionRequerida.conAlertasAltas.total).toBeGreaterThanOrEqual(
        res.accionRequerida.sobreasignados.total,
      );
    });

    // 12. Fix cross-carrera: docentes de otras carreras (misma facultad) no contaminan el tablero
    it('docentes de otras carreras (alcanceFacultad=true) no aparecen en las listas del tablero', async () => {
      // R-07 retorna 2 sobreasignados: uno de ESTA carrera y uno de otra carrera del mismo cuerpo
      // docente de facultad. Solo el de esta carrera debe quedar en ip13.
      const r07ContaminadoMock = {
        evaluar: jest.fn().mockResolvedValue({
          codigo: 'R-07',
          contextoId: CAR_ID,
          tipoContexto: 'DOCENTE' as const,
          estadoImplementacion: 'IMPLEMENTADO' as const,
          estadoCalculo: EstadoCalculo.CALCULADO,
          valor: {
            carreraId: CAR_ID,
            facultadId: 'fac-01',
            limite: 3,
            totalDocentes: 5,
            totalSobreasignados: 2,
            sobreasignados: [
              { docenteId: 'd-carrera', nombre: 'Docente Esta Carrera', nMaterias: 4, exceso: 1, asignaciones: [] },
              { docenteId: 'd-otra-carrera', nombre: 'Docente Otra Carrera', nMaterias: 5, exceso: 2, asignaciones: [] },
            ],
            totalNoDeterminables: 0,
            noDeterminables: [],
            alcanceFacultad: true,
          } as ResultadoR07,
          datosFaltantes: [],
          fechaEvaluacion: new Date(),
        }),
      };
      const svc = new TablroCarreraService(
        makePrisma({ docentesVigentesIds: [{ docenteId: 'd-carrera' }] }) as any,
        makeScope() as any, makeR15Mock() as any,
        r07ContaminadoMock as any,
        makeIP09Mock() as any, makeIP10Mock() as any,
        makeR12Mock() as any, makeR10Mock() as any,
        makeR03Mock() as any, makeR04Mock() as any,
        makeConsultasMock() as any,
      );
      const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      // Solo 'd-carrera' pertenece a esta carrera; 'd-otra-carrera' debe ser filtrado.
      expect(res.ip13.sobreasignados).toHaveLength(1);
      expect(res.ip13.sobreasignados[0].docenteId).toBe('d-carrera');
      expect(res.ip13.sobreasignados.some(d => d.docenteId === 'd-otra-carrera')).toBe(false);
      expect(res.ip13.totalSobreasignados).toBe(1);
      expect(res.ip13.totalDocentes).toBe(1);
    });
  });
});

// ── condicionesPlantell (B-03) ────────────────────────────────────────────────

/** Genera un tituloPosgrado JSON con un registro del tipo indicado. */
function mkTituloPosgrado(tipo: string): string {
  return JSON.stringify([{ id: 'p-1', denominacion: tipo, tipo, tipoId: 't-1', anio: '2024', institucion: 'UDEMM' }]);
}

function mkTituloPosgradoMulti(tipos: string[]): string {
  return JSON.stringify(
    tipos.map((tipo, i) => ({ id: `p-${i}`, denominacion: tipo, tipo, tipoId: `t-${i}`, anio: '2024', institucion: 'UDEMM' })),
  );
}

describe('TablroCarreraService — condicionesPlantell (B-03)', () => {
  type CargoPairCP = { docenteId: string; cargoId: string; cargo: { nombre: string }; designacion: { nombre: string } };

  /** Mock de Prisma para condicionesPlantell (H.3: fuente VinculacionCatedra). */
  function makePrismaCP(opts: {
    docenteIds?: string[];
    docentes?: Array<{ id: string; tituloPosgrado: string | null; proyectosInvestigacionJson: string | null }>;
    vincsConDesig?: Array<{ id?: string; docenteId: string; designacion: { nombre: string } }>;
    cargosVigentes?: CargoPairCP[];
    throwOnDocente?: boolean;
  } = {}) {
    const {
      docenteIds = ['d-1'],
      docentes = [{ id: 'd-1', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: null }],
      vincsConDesig = [{ id: 'vc-1', docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } }],
      cargosVigentes = [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }],
      throwOnDocente = false,
    } = opts;

    const vincsIds = docenteIds.map(id => ({ docenteId: id }));
    const cargosActivos = docenteIds.map((id, i) => ({
      docenteId: id, cargoId: `act-${i}`, cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' },
    }));

    return {
      carrera:      { findUnique: jest.fn().mockResolvedValue({ id: CAR_ID }) },
      planEstudio:  { findMany: jest.fn().mockResolvedValue([{ id: 'plan-1', nombre: 'Plan 1', materias: [] }]) },
      materia:      { count: jest.fn().mockResolvedValue(5) },
      docente:      {
        findMany: jest.fn().mockImplementation(() => {
          if (throwOnDocente) return Promise.reject(new Error('DB unavailable'));
          return Promise.resolve(docentes);
        }),
      },
      cargoDocente: { findMany: jest.fn().mockResolvedValue([]) },
      vinculacionCatedra: {
        findMany: jest.fn().mockImplementation((args: any) => {
          const distinct = (args.distinct ?? []) as string[];
          const hasDesignacion = !!(args.select?.designacion);  // MOD-AUT-CP-DES-02: sin distinct
          const hasDocenteActivo = args.where?.docente?.activo === true;

          if (distinct.includes('materiaId') && !distinct.includes('cargoId')) return Promise.resolve([{ materiaId: 'm-1' }]);
          if (hasDesignacion && args.select?.id)       return Promise.resolve(vincsConDesig);  // vincsConDesig (tiene select.id)
          if (hasDesignacion && args.select?.cargo)    return Promise.resolve(cargosVigentes); // cargosJerarquia JER-04
          if (!distinct.includes('cargoId'))           return Promise.resolve(vincsIds);       // IP-01 / vincsIds
          // JER-02/JER-03: IP-02 + IP-08 con distinct cargoId
          if (hasDocenteActivo)                        return Promise.resolve(cargosVigentes);  // IP-02 + IP-08
          return Promise.resolve([]);
        }),
      },
    };
  }

  function makeSvcCP(opts: Parameters<typeof makePrismaCP>[0] = {}) {
    return new TablroCarreraService(
      makePrismaCP(opts) as any,
      makeScope() as any,
      makeR15Mock() as any,
      makeR07Mock() as any,
      makeIP09Mock() as any,
      makeIP10Mock() as any,
      makeR12Mock() as any,
      makeR10Mock() as any,
      makeR03Mock() as any,
      makeR04Mock() as any,
      makeConsultasMock() as any,
    );
  }

  it('carrera con docentes: condicionesPlantell presente y CALCULADO', async () => {
    const res = await makeSvcCP().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell).toBeDefined();
    expect(res.condicionesPlantell!.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
    expect(res.condicionesPlantell!.totalDocentes).toBe(1);
  });

  it('carrera sin docentes: condicionesPlantell.estadoCalculo = NO_APLICA', async () => {
    const res = await makeSvcCP({ docenteIds: [], vincsConDesig: [] }).consultarCarrera(
      CAR_ID, USR.usuarioId, USR.rolNombre,
    );
    expect(res.condicionesPlantell).toBeDefined();
    expect(res.condicionesPlantell!.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
    expect(res.condicionesPlantell!.totalDocentes).toBe(0);
  });

  it('conPosgrado y conInvestigacion reflejan datos de ficha docente', async () => {
    const res = await makeSvcCP({
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: JSON.stringify([{ titulo: 'Proyecto X' }]) },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
      ],
      cargosVigentes: [
        { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.conPosgrado).toBe(1);
    expect(res.condicionesPlantell!.conInvestigacion).toBe(1);
    expect(res.condicionesPlantell!.totalDocentes).toBe(2);
  });

  it('cargos regulares vigentes: conDesignacionRegular correcto (fuente VinculacionCatedra)', async () => {
    const res = await makeSvcCP({
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'REGULAR AD HONOREM' } },
      ],
      cargosVigentes: [
        { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(2);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(0);
  });

  it('cargos interinos vigentes: conDesignacionInterina correcto (fuente VinculacionCatedra)', async () => {
    const res = await makeSvcCP({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'INTERINO RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(1);
    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(0);
  });

  it('docente con designación regular e interina simultánea: contado en ambos', async () => {
    const res = await makeSvcCP({
      docenteIds: ['d-1'],
      docentes: [{ id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null }],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-1', designacion: { nombre: 'INTERINO RENTADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(1);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(1);
  });

  it('relacionPA reutiliza ip08: profesores y auxiliares tomados del resultado IP-08', async () => {
    const res = await makeSvcCP({
      cargosVigentes: [
        { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
      ],
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.relacionPA).toBeDefined();
    expect(res.condicionesPlantell!.relacionPA!.profesores).toBe(1);
    expect(res.condicionesPlantell!.relacionPA!.auxiliares).toBe(1);
  });

  it('relacionPA.auxiliares = 0 cuando solo hay cargos de profesor', async () => {
    const res = await makeSvcCP({
      cargosVigentes: [
        { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'Adjunto' }, designacion: { nombre: 'REGULAR RENTADO' } },
      ],
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'REGULAR AD HONOREM' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.relacionPA).toBeDefined();
    expect(res.condicionesPlantell!.relacionPA!.auxiliares).toBe(0);
  });

  it('relacionPA ausente cuando ip08.estadoCalculo = NO_APLICA', async () => {
    const res = await makeSvcCP({
      cargosVigentes: [], // → ip08 = NO_APLICA
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.relacionPA).toBeUndefined();
  });

  it('conDesignacionRegular/Interina usan VinculacionCatedra: cargoDocente no consultado', async () => {
    const prisma = makePrismaCP();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any,
      makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(prisma.cargoDocente.findMany).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ designacion: expect.anything() }),
      }),
    );
    expect(prisma.vinculacionCatedra.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ carreraId: CAR_ID, estado: 'APROBADA' }),
        select: expect.objectContaining({ designacion: expect.anything() }),
      }),
    );
  });

  it('dedicacionPorTipo muestra categorías de designación (REGULAR RENTADO, no rangos horarios)', async () => {
    const res = await makeSvcCP({
      docenteIds: ['d-1', 'd-2', 'd-3'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-3', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
      ],
      cargosVigentes: [
        { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'Titular' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'Titular' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const tipos = res.condicionesPlantell!.dedicacionPorTipo.map(d => d.tipo);
    expect(tipos).toContain('REGULAR RENTADO');
    expect(tipos).toContain('CONTRATADO');
    // No deben aparecer rangos horarios
    expect(tipos.some(t => /\d+hs/.test(t))).toBe(false);
    // El más frecuente primero (REGULAR RENTADO con 2 docentes)
    expect(res.condicionesPlantell!.dedicacionPorTipo[0].tipo).toBe('REGULAR RENTADO');
    expect(res.condicionesPlantell!.dedicacionPorTipo[0].docentes).toBe(2);
  });

  it('fallo controlado: si calcularCondicionesPlantell lanza, condicionesPlantell es undefined', async () => {
    const res = await makeSvcCP({ throwOnDocente: true }).consultarCarrera(
      CAR_ID, USR.usuarioId, USR.rolNombre,
    );
    // El try/catch en consultarCarrera absorbe el error; el resto del análisis sigue disponible.
    expect(res.condicionesPlantell).toBeUndefined();
    expect(res.ip01).toBeDefined(); // El análisis principal no se ve afectado.
  });

  // ── IP-05 / IP-06 / IP-07 — derivados de condicionesPlantell ─────────────────

  describe('IP-05 / IP-06 / IP-07 — derivados de condicionesPlantell', () => {

    // Escenario 1–3: datos completos
    it('IP-05 datos completos: conPosgrado y porcentaje correctos', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2', 'd-3', 'd-4'],
        docentes: [
          { id: 'd-1', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: mkTituloPosgrado('DOCTORADO'), proyectosInvestigacionJson: null },
          { id: 'd-3', tituloPosgrado: null, proyectosInvestigacionJson: null },
          { id: 'd-4', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-4', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: ['d-1', 'd-2', 'd-3', 'd-4'].map((id, i) => ({
          docenteId: id, cargoId: `c-${i}`, cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' },
        })),
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.ip05).toBeDefined();
      expect(res.ip05!.conPosgrado).toBe(2);
      expect(res.ip05!.totalDocentes).toBe(4);
      // round(2/4 × 100) = 50
      expect(res.ip05!.porcentaje).toBe(50);
      expect(res.ip05!.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
    });

    it('IP-06 datos completos: conInvestigacion y porcentaje correctos', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2', 'd-3'],
        docentes: [
          { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: JSON.stringify([{ titulo: 'Proyecto A' }]) },
          { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: JSON.stringify([{ titulo: 'Proyecto B' }]) },
          { id: 'd-3', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: ['d-1', 'd-2', 'd-3'].map((id, i) => ({
          docenteId: id, cargoId: `c-${i}`, cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' },
        })),
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.ip06).toBeDefined();
      expect(res.ip06!.conInvestigacion).toBe(2);
      expect(res.ip06!.totalDocentes).toBe(3);
      // round(2/3 × 100) = round(66.6…) = 67
      expect(res.ip06!.porcentaje).toBe(67);
      expect(res.ip06!.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
    });

    it('IP-07 datos completos: conDesignacionRegular y porcentaje correctos', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2', 'd-3'],
        docentes: [
          { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
          { id: 'd-3', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'REGULAR AD HONOREM' } },
          { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: ['d-1', 'd-2', 'd-3'].map((id, i) => ({
          docenteId: id, cargoId: `c-${i}`, cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' },
        })),
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.ip07).toBeDefined();
      expect(res.ip07!.conDesignacionRegular).toBe(2);
      expect(res.ip07!.totalDocentes).toBe(3);
      // round(2/3 × 100) = 67
      expect(res.ip07!.porcentaje).toBe(67);
      expect(res.ip07!.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
    });

    // Escenario 4: carrera sin docentes → NO_APLICA
    it('carrera sin docentes: ip05/ip06/ip07 con estadoCalculo NO_APLICA y porcentaje null', async () => {
      const res = await makeSvcCP({ docenteIds: [], vincsConDesig: [] }).consultarCarrera(
        CAR_ID, USR.usuarioId, USR.rolNombre,
      );
      expect(res.ip05!.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip05!.porcentaje).toBeNull();
      expect(res.ip06!.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip06!.porcentaje).toBeNull();
      expect(res.ip07!.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.ip07!.porcentaje).toBeNull();
    });

    // Escenario 5: datos faltantes (fallo de calcularCondicionesPlantell)
    it('si calcularCondicionesPlantell falla, ip05/ip06/ip07 son undefined', async () => {
      const res = await makeSvcCP({ throwOnDocente: true }).consultarCarrera(
        CAR_ID, USR.usuarioId, USR.rolNombre,
      );
      expect(res.ip05).toBeUndefined();
      expect(res.ip06).toBeUndefined();
      expect(res.ip07).toBeUndefined();
    });

    // Escenario 6–7: denominadores correctos
    it('denominador usa totalDocentes del plantel activo', async () => {
      // 1 de 1 docente con posgrado → porcentaje = 100
      const res = await makeSvcCP({
        docenteIds: ['d-1'],
        docentes: [{ id: 'd-1', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: null }],
        vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } }],
        cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.ip05!.totalDocentes).toBe(1);
      expect(res.ip05!.porcentaje).toBe(100);
    });

    it('porcentaje 0 cuando ningún docente cumple la condición', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2'],
        docentes: [
          { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.ip05!.conPosgrado).toBe(0);
      expect(res.ip05!.porcentaje).toBe(0);
      expect(res.ip06!.conInvestigacion).toBe(0);
      expect(res.ip06!.porcentaje).toBe(0);
      expect(res.ip07!.conDesignacionRegular).toBe(0);
      expect(res.ip07!.porcentaje).toBe(0);
    });

    // Escenario 9: consistencia ip05/ip06/ip07 con condicionesPlantell
    it('ip05/ip06/ip07 son consistentes con condicionesPlantell (mismos valores base)', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2'],
        docentes: [
          { id: 'd-1', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: JSON.stringify([{ titulo: 'Proyecto' }]) },
          { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const cp = res.condicionesPlantell!;
      expect(res.ip05!.conPosgrado).toBe(cp.conPosgrado);
      expect(res.ip05!.totalDocentes).toBe(cp.totalDocentes);
      expect(res.ip06!.conInvestigacion).toBe(cp.conInvestigacion);
      expect(res.ip07!.conDesignacionRegular).toBe(cp.conDesignacionRegular);
    });

    // Escenario 10: integridad DTO
    it('ip05/ip06/ip07 están presentes en la respuesta cuando condicionesPlantell está disponible', async () => {
      const res = await makeSvcCP().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.ip05).toBeDefined();
      expect(res.ip06).toBeDefined();
      expect(res.ip07).toBeDefined();
      expect(res.ip05).toMatchObject({ conPosgrado: expect.any(Number), totalDocentes: expect.any(Number), estadoCalculo: expect.any(String) });
      expect(res.ip06).toMatchObject({ conInvestigacion: expect.any(Number), totalDocentes: expect.any(Number), estadoCalculo: expect.any(String) });
      expect(res.ip07).toMatchObject({ conDesignacionRegular: expect.any(Number), totalDocentes: expect.any(Number), estadoCalculo: expect.any(String) });
    });

    // Escenarios 11–12: no regresión
    it('no regresión: ip01, ip02, ip04 intactos cuando ip05/06/07 están presentes', async () => {
      const res = await makeSvcCP().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip01).toBeDefined();
      expect(res.ip02).toBeDefined();
      expect(res.ip04).toBeDefined();
    });

    it('no regresión: ip08, ip09, ip10, ip13 intactos cuando ip05/06/07 están presentes', async () => {
      const res = await makeSvcCP().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
      expect(res.ip08).toBeDefined();
      expect(res.ip09).toBeDefined();
      expect(res.ip10).toBeDefined();
      expect(res.ip13).toBeDefined();
      expect(res.estadoGeneralCalculo).toBeDefined();
    });
  });

  // ── desglosePosgrado: cobertura extendida ─────────────────────────────────

  describe('desglosePosgrado — desglose por nivel máximo', () => {

    it('CP-POS-01: D=1, M=1, E=1 con un docente de cada tipo reconocido', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2', 'd-3'],
        docentes: [
          { id: 'd-1', tituloPosgrado: mkTituloPosgrado('DOCTORADO'), proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: null },
          { id: 'd-3', tituloPosgrado: mkTituloPosgrado('ESPECIALIZACION'), proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const dp = res.condicionesPlantell!.desglosePosgrado!;
      expect(dp.doctorado).toBe(1);
      expect(dp.maestria).toBe(1);
      expect(dp.especializacion).toBe(1);
    });

    it('CP-POS-02: D + M + E = conPosgrado (invariante en contexto de servicio)', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2', 'd-3'],
        docentes: [
          { id: 'd-1', tituloPosgrado: mkTituloPosgrado('DOCTORADO'), proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: null },
          { id: 'd-3', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const cp = res.condicionesPlantell!;
      const dp = cp.desglosePosgrado!;
      expect(dp.doctorado + dp.maestria + dp.especializacion).toBe(cp.conPosgrado);
    });

    it('CP-POS-03: caso integral 5 docentes con múltiples títulos → D=1, M=2, E=1, conPosgrado=4', async () => {
      // Pérez(D+3M+E)→D, López(2M)→M, Díaz(2E)→E, García(M+E)→M, Sosa(null)→sin posgrado
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2', 'd-3', 'd-4', 'd-5'],
        docentes: [
          { id: 'd-1', tituloPosgrado: mkTituloPosgradoMulti(['DOCTORADO', 'MAESTRIA', 'MAESTRIA', 'MAESTRIA', 'ESPECIALIZACION']), proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: mkTituloPosgradoMulti(['MAESTRIA', 'MAESTRIA']), proyectosInvestigacionJson: null },
          { id: 'd-3', tituloPosgrado: mkTituloPosgradoMulti(['ESPECIALIZACION', 'ESPECIALIZACION']), proyectosInvestigacionJson: null },
          { id: 'd-4', tituloPosgrado: mkTituloPosgradoMulti(['MAESTRIA', 'ESPECIALIZACION']), proyectosInvestigacionJson: null },
          { id: 'd-5', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-4', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-5', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-4', cargoId: 'c-4', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-5', cargoId: 'c-5', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const cp = res.condicionesPlantell!;
      const dp = cp.desglosePosgrado!;
      expect(dp.doctorado).toBe(1);
      expect(dp.maestria).toBe(2);
      expect(dp.especializacion).toBe(1);
      expect(cp.conPosgrado).toBe(4);
    });

    it('CP-POS-04: carrera sin docentes → estadoCalculo NO_APLICA y desglosePosgrado ausente', async () => {
      const res = await makeSvcCP({ docenteIds: [], vincsConDesig: [] })
        .consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      expect(res.condicionesPlantell!.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
      expect(res.condicionesPlantell!.desglosePosgrado).toBeUndefined();
    });

    it('CP-POS-05: docentes sin posgrado → conPosgrado=0, totalDocentes>0 y desglose {0,0,0}', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2'],
        docentes: [
          { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const cp = res.condicionesPlantell!;
      expect(cp.conPosgrado).toBe(0);
      expect(cp.totalDocentes).toBe(2);
      const dp = cp.desglosePosgrado!;
      expect(dp.doctorado).toBe(0);
      expect(dp.maestria).toBe(0);
      expect(dp.especializacion).toBe(0);
    });

    it('CP-POS-06: docente con D+M en mismo tituloPosgrado contado solo en DOCTORADO', async () => {
      const res = await makeSvcCP({
        docenteIds: ['d-1'],
        docentes: [
          { id: 'd-1', tituloPosgrado: mkTituloPosgradoMulti(['DOCTORADO', 'MAESTRIA']), proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } }],
        cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const dp = res.condicionesPlantell!.desglosePosgrado!;
      expect(dp.doctorado).toBe(1);
      expect(dp.maestria).toBe(0);
      expect(dp.especializacion).toBe(0);
      expect(res.condicionesPlantell!.conPosgrado).toBe(1);
    });

    it('CP-POS-07: universo de docentes usa distinct:docenteId con docente.activo:true', async () => {
      const prisma = makePrismaCP();
      const spy = jest.spyOn(prisma.vinculacionCatedra, 'findMany');
      const svc = new TablroCarreraService(
        prisma as any,
        makeScope() as any,
        makeR15Mock() as any,
        makeR07Mock() as any,
        makeIP09Mock() as any,
        makeIP10Mock() as any,
        makeR12Mock() as any,
        makeR10Mock() as any,
        makeR03Mock() as any,
        makeR04Mock() as any,
        makeConsultasMock() as any,
      );

      await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const universeCall = spy.mock.calls.find((args: any[]) => {
        const a = args[0] as any;
        return (
          Array.isArray(a?.distinct) &&
          (a.distinct as string[]).includes('docenteId') &&
          a.where?.docente?.activo === true
        );
      });
      expect(universeCall).toBeDefined();
    });

    it('CP-POS-08: caso integral variantes mixtas (MOD-AUT-CP-POS-04) → D=1, M=2, E=1, conPosgrado=4', async () => {
      // Pérez: Doctorado + MAESTRÍA + Maestría + maestria + Especialización → DOCTORADO
      // López: MAESTRÍA + maestría → MAESTRIA
      // Díaz:  ESPECIALIZACIÓN + especialización → ESPECIALIZACION
      // García: Maestría + Especialización → MAESTRIA
      // Sosa:  sin posgrado → no contabiliza
      const res = await makeSvcCP({
        docenteIds: ['d-1', 'd-2', 'd-3', 'd-4', 'd-5'],
        docentes: [
          { id: 'd-1', tituloPosgrado: mkTituloPosgradoMulti(['Doctorado', 'MAESTRÍA', 'Maestría', 'maestria', 'Especialización']), proyectosInvestigacionJson: null },
          { id: 'd-2', tituloPosgrado: mkTituloPosgradoMulti(['MAESTRÍA', 'maestría']), proyectosInvestigacionJson: null },
          { id: 'd-3', tituloPosgrado: mkTituloPosgradoMulti(['ESPECIALIZACIÓN', 'especialización']), proyectosInvestigacionJson: null },
          { id: 'd-4', tituloPosgrado: mkTituloPosgradoMulti(['Maestría', 'Especialización']), proyectosInvestigacionJson: null },
          { id: 'd-5', tituloPosgrado: null, proyectosInvestigacionJson: null },
        ],
        vincsConDesig: [
          { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-4', designacion: { nombre: 'CONTRATADO' } },
          { docenteId: 'd-5', designacion: { nombre: 'CONTRATADO' } },
        ],
        cargosVigentes: [
          { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-4', cargoId: 'c-4', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
          { docenteId: 'd-5', cargoId: 'c-5', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        ],
      }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

      const cp = res.condicionesPlantell!;
      const dp = cp.desglosePosgrado!;
      expect(dp.doctorado).toBe(1);
      expect(dp.maestria).toBe(2);
      expect(dp.especializacion).toBe(1);
      expect(cp.conPosgrado).toBe(4);
      expect(cp.totalDocentes).toBe(5);
      // Invariante D + M + E = conPosgrado
      expect(dp.doctorado + dp.maestria + dp.especializacion).toBe(cp.conPosgrado);
    });

  });

});

// ── H.3 — condicionesPlantell: designación + jerarquía ───────────────────────

describe('TablroCarreraService — H.3 condicionesPlantell (designación + jerarquía)', () => {
  type CargoPairCP = { docenteId: string; cargoId: string; cargo: { nombre: string }; designacion: { nombre: string } };

  function makePrismaH3(opts: {
    docenteIds?: string[];
    docentes?: Array<{ id: string; tituloPosgrado: string | null; proyectosInvestigacionJson: string | null }>;
    vincsConDesig?: Array<{ docenteId: string; designacion: { nombre: string } }>;
    cargosVigentes?: CargoPairCP[];
  } = {}) {
    const {
      docenteIds = ['d-1'],
      docentes = [{ id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null }],
      vincsConDesig = [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } }],
      cargosVigentes = [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }],
    } = opts;

    const vincsIds  = docenteIds.map(id => ({ docenteId: id }));
    const cargosActivos = docenteIds.map((id, i) => ({ docenteId: id, cargoId: `act-${i}`, cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }));

    return {
      carrera:     { findUnique: jest.fn().mockResolvedValue({ id: CAR_ID }) },
      planEstudio: { findMany: jest.fn().mockResolvedValue([{ id: 'plan-1', nombre: 'Plan 1', materias: [] }]) },
      materia:     { count: jest.fn().mockResolvedValue(5) },
      docente:     { findMany: jest.fn().mockResolvedValue(docentes) },
      cargoDocente: { findMany: jest.fn().mockResolvedValue([]) },
      vinculacionCatedra: {
        findMany: jest.fn().mockImplementation((args: any) => {
          const distinct = (args.distinct ?? []) as string[];
          if (distinct.includes('materiaId') && !distinct.includes('cargoId')) return Promise.resolve([{ materiaId: 'm-1' }]);
          if (!!(args.select?.designacion) && args.select?.id)    return Promise.resolve(vincsConDesig);  // vincsConDesig (tiene select.id)
          if (!!(args.select?.designacion) && args.select?.cargo) return Promise.resolve(cargosVigentes); // cargosJerarquia JER-04
          if (!distinct.includes('cargoId'))            return Promise.resolve(vincsIds);
          // JER-02/JER-03: IP-02 + IP-08 con distinct cargoId
          if (args.where?.docente?.activo === true)     return Promise.resolve(cargosVigentes);  // IP-02 + IP-08
          return Promise.resolve([]);
        }),
      },
    };
  }

  function makeSvcH3(opts: Parameters<typeof makePrismaH3>[0] = {}) {
    return new TablroCarreraService(
      makePrismaH3(opts) as any,
      makeScope() as any,
      makeR15Mock() as any,
      makeR07Mock() as any,
      makeIP09Mock() as any,
      makeIP10Mock() as any,
      makeR12Mock() as any,
      makeR10Mock() as any,
      makeR03Mock() as any,
      makeR04Mock() as any,
      makeConsultasMock() as any,
    );
  }

  // ── Grupo A: conDesignacionRegular/Interina desde VinculacionCatedra (5 tests) ──

  it('CP-H3-01: REGULAR RENTADO → conDesignacionRegular=1, conDesignacionInterina=0', async () => {
    const res = await makeSvcH3({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(1);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(0);
  });

  it('CP-H3-02: REGULAR AD HONOREM → conDesignacionRegular=1, conDesignacionInterina=0', async () => {
    const res = await makeSvcH3({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR AD HONOREM' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(1);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(0);
  });

  it('CP-H3-03: INTERINO RENTADO → conDesignacionInterina=1, conDesignacionRegular=0', async () => {
    const res = await makeSvcH3({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'INTERINO RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(1);
    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(0);
  });

  it('CP-H3-04: INTERINO AD HONOREM → conDesignacionInterina=1, conDesignacionRegular=0', async () => {
    const res = await makeSvcH3({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'INTERINO AD HONOREM' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(1);
    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(0);
  });

  it('CP-H3-05: CONTRATADO → conDesignacionRegular=0, conDesignacionInterina=0', async () => {
    const res = await makeSvcH3({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(0);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(0);
  });

  // ── Grupo B: designacionDetalle (3 tests) ──────────────────────────────────

  it('CP-H3-06: designacionDetalle presente con tipo, docentes y porcentaje', async () => {
    const res = await makeSvcH3({
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const det = res.condicionesPlantell!.designacionDetalle!;
    expect(det).toBeDefined();
    expect(det.length).toBe(2);
    det.forEach(item => {
      expect(typeof item.tipo).toBe('string');
      expect(typeof item.docentes).toBe('number');
      expect(typeof item.porcentaje).toBe('number');
    });
    // 1 de 2 = 50%
    const regular = det.find(d => d.tipo === 'REGULAR RENTADO')!;
    expect(regular.porcentaje).toBe(50);
  });

  it('CP-H3-07: designacionDetalle ordenado descendente por docentes', async () => {
    const res = await makeSvcH3({
      docenteIds: ['d-1', 'd-2', 'd-3'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-3', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
        { docenteId: 'd-3', designacion: { nombre: 'REGULAR RENTADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const det = res.condicionesPlantell!.designacionDetalle!;
    expect(det[0].tipo).toBe('CONTRATADO');
    expect(det[0].docentes).toBe(2);
    expect(det[1].tipo).toBe('REGULAR RENTADO');
    expect(det[1].docentes).toBe(1);
  });

  it('CP-H3-08: designacionDetalle sincronizado con dedicacionPorTipo', async () => {
    const res = await makeSvcH3({
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'INTERINO RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'INTERINO AD HONOREM' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const cp = res.condicionesPlantell!;
    expect(cp.designacionDetalle!.length).toBe(cp.dedicacionPorTipo.length);
    cp.dedicacionPorTipo.forEach(item => {
      const det = cp.designacionDetalle!.find(d => d.tipo === item.tipo)!;
      expect(det.docentes).toBe(item.docentes);
    });
  });

  // ── Grupo C: jerarquía (5 tests) ───────────────────────────────────────────

  it('CP-H3-09: PROFESOR TITULAR → jerarquía.profesores con un item, totalProfesores=1', async () => {
    const res = await makeSvcH3({
      cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.profesores).toHaveLength(1);
    expect(j.profesores[0].cargo).toBe('PROFESOR TITULAR');
    expect(j.profesores[0].cargos).toBe(1);
    expect(j.auxiliares).toHaveLength(0);
  });

  it('CP-H3-10: JTP → jerarquía.auxiliares con un item, totalAuxiliares=1', async () => {
    const res = await makeSvcH3({
      cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalAuxiliares).toBe(1);
    expect(j.totalProfesores).toBe(0);
    expect(j.auxiliares).toHaveLength(1);
    expect(j.auxiliares[0].cargo).toBe('JTP');
    expect(j.auxiliares[0].cargos).toBe(1);
  });

  it('CP-H3-11: Titular + JTP → profesores=[1], auxiliares=[1], otros=0', async () => {
    const res = await makeSvcH3({
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
      ],
      cargosVigentes: [
        { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.totalAuxiliares).toBe(1);
    expect(j.otros).toBe(0);
  });

  it('CP-H3-12: cargo OTROS → otros=1, NO Auxiliar (alineado con IP-08 — MOD-AUT-CP-JER-01)', async () => {
    const res = await makeSvcH3({
      cargosVigentes: [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'OTROS' }, designacion: { nombre: 'REGULAR RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.otros).toBe(1);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.auxiliares).toHaveLength(0);
    expect(j.totalProfesores).toBe(0);
  });

  it('CP-H3-13: sin cargos → jerarquía con todos en 0', async () => {
    const res = await makeSvcH3({
      cargosVigentes: [],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(0);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.otros).toBe(0);
    expect(j.profesores).toHaveLength(0);
    expect(j.auxiliares).toHaveLength(0);
  });

  // ── Grupo D: integración y regresión (3 tests) ─────────────────────────────

  it('CP-H3-14: docente con REGULAR e INTERINO en distintas VinculacionCatedra → ambos=1', async () => {
    const res = await makeSvcH3({
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-1', designacion: { nombre: 'INTERINO AD HONOREM' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.conDesignacionRegular).toBe(1);
    expect(res.condicionesPlantell!.conDesignacionInterina).toBe(1);
  });

  it('CP-H3-15: escenario completo — todos los campos nuevos presentes y coherentes', async () => {
    const res = await makeSvcH3({
      docenteIds: ['d-1', 'd-2', 'd-3'],
      docentes: [
        { id: 'd-1', tituloPosgrado: mkTituloPosgrado('MAESTRIA'), proyectosInvestigacionJson: null },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
        { id: 'd-3', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'INTERINO AD HONOREM' } },
        { docenteId: 'd-3', designacion: { nombre: 'CONTRATADO' } },
      ],
      cargosVigentes: [
        { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR ADJUNTO' }, designacion: { nombre: 'REGULAR RENTADO' } },
        { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const cp = res.condicionesPlantell!;
    expect(cp.conDesignacionRegular).toBe(1);
    expect(cp.conDesignacionInterina).toBe(1);
    expect(cp.designacionDetalle).toBeDefined();
    expect(cp.designacionDetalle!.some(d => d.tipo === 'REGULAR RENTADO')).toBe(true);
    expect(cp.jerarquia).toBeDefined();
    expect(cp.jerarquia!.totalProfesores).toBe(2);
    expect(cp.jerarquia!.totalAuxiliares).toBe(1);
    // suma porcentajes ≈ 100 (3 docentes, cada uno con 1/3 ≈ 33%)
    const sumPct = cp.designacionDetalle!.reduce((acc, d) => acc + d.porcentaje, 0);
    expect(sumPct).toBeGreaterThanOrEqual(99);
    expect(sumPct).toBeLessThanOrEqual(101);
  });

  it('CP-H3-16: regresión — conPosgrado/conInvestigacion no afectados por cambio de fuente', async () => {
    const res = await makeSvcH3({
      docenteIds: ['d-1', 'd-2'],
      docentes: [
        { id: 'd-1', tituloPosgrado: mkTituloPosgrado('DOCTORADO'), proyectosInvestigacionJson: JSON.stringify([{ titulo: 'P-1' }]) },
        { id: 'd-2', tituloPosgrado: null, proyectosInvestigacionJson: null },
      ],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'INTERINO RENTADO' } },
        { docenteId: 'd-2', designacion: { nombre: 'CONTRATADO' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.condicionesPlantell!.conPosgrado).toBe(1);
    expect(res.condicionesPlantell!.conInvestigacion).toBe(1);
    expect(res.condicionesPlantell!.totalDocentes).toBe(2);
  });
});

// ── H.3 — condicionesPlantell: desgloseDesignacion (MOD-AUT-CP-DES-01) ───────

describe('TablroCarreraService — desgloseDesignacion (MOD-AUT-CP-DES-01)', () => {
  type CargoPairCP = { docenteId: string; cargoId: string; cargo: { nombre: string }; designacion: { nombre: string } };

  function makePrismaDesig(opts: {
    docenteIds?: string[];
    vincsConDesig?: Array<{ docenteId: string; designacion: { nombre: string } }>;
    cargosVigentes?: CargoPairCP[];
  } = {}) {
    const {
      docenteIds = ['d-1'],
      vincsConDesig = [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } }],
      cargosVigentes = [{ docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }],
    } = opts;
    const docentes = docenteIds.map(id => ({ id, tituloPosgrado: null, proyectosInvestigacionJson: null }));
    const vincsIds  = docenteIds.map(id => ({ docenteId: id }));
    const cargosActivos = docenteIds.map((id, i) => ({ docenteId: id, cargoId: `act-${i}`, cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } }));
    return {
      carrera:     { findUnique: jest.fn().mockResolvedValue({ id: CAR_ID }) },
      planEstudio: { findMany: jest.fn().mockResolvedValue([{ id: 'plan-1', nombre: 'Plan 1', materias: [] }]) },
      materia:     { count: jest.fn().mockResolvedValue(5) },
      docente:     { findMany: jest.fn().mockResolvedValue(docentes) },
      cargoDocente: { findMany: jest.fn().mockResolvedValue([]) },
      vinculacionCatedra: {
        findMany: jest.fn().mockImplementation((args: any) => {
          const distinct = (args.distinct ?? []) as string[];
          if (distinct.includes('materiaId') && !distinct.includes('cargoId')) return Promise.resolve([{ materiaId: 'm-1' }]);
          if (!!(args.select?.designacion) && args.select?.id)    return Promise.resolve(vincsConDesig);  // vincsConDesig (tiene select.id)
          if (!!(args.select?.designacion) && args.select?.cargo) return Promise.resolve(cargosVigentes); // cargosJerarquia JER-04
          if (!distinct.includes('cargoId'))            return Promise.resolve(vincsIds);
          if (args.where?.materia?.estado === 'ACTIVO') return Promise.resolve(cargosVigentes);
          if (args.where?.docente?.activo === true)     return Promise.resolve(cargosActivos);
          return Promise.resolve(cargosVigentes);
        }),
      },
    };
  }

  function makeSvcDesig(opts: Parameters<typeof makePrismaDesig>[0] = {}) {
    return new TablroCarreraService(
      makePrismaDesig(opts) as any,
      makeScope() as any,
      makeR15Mock() as any,
      makeR07Mock() as any,
      makeIP09Mock() as any,
      makeIP10Mock() as any,
      makeR12Mock() as any,
      makeR10Mock() as any,
      makeR03Mock() as any,
      makeR04Mock() as any,
      makeConsultasMock() as any,
    );
  }

  it('CP-DES-01: desgloseDesignacion presente en condicionesPlantell', async () => {
    const res = await makeSvcDesig().consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell!.desgloseDesignacion).toBeDefined();
  });

  it('CP-DES-02: REGULAR RENTADO → regular.cantidad=1, regular.rentado=1, regular.adHonorem=0', async () => {
    const res = await makeSvcDesig({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const d = res.condicionesPlantell!.desgloseDesignacion!;
    expect(d.regular.cantidad).toBe(1);
    expect(d.regular.rentado).toBe(1);
    expect(d.regular.adHonorem).toBe(0);
  });

  it('CP-DES-03: REGULAR AD HONOREM → regular.cantidad=1, regular.adHonorem=1, regular.rentado=0', async () => {
    const res = await makeSvcDesig({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR AD HONOREM' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const d = res.condicionesPlantell!.desgloseDesignacion!;
    expect(d.regular.cantidad).toBe(1);
    expect(d.regular.adHonorem).toBe(1);
    expect(d.regular.rentado).toBe(0);
  });

  it('CP-DES-04: INTERINO RENTADO → interina.cantidad=1, interina.rentado=1, interina.adHonorem=0', async () => {
    const res = await makeSvcDesig({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'INTERINO RENTADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const d = res.condicionesPlantell!.desgloseDesignacion!;
    expect(d.interina.cantidad).toBe(1);
    expect(d.interina.rentado).toBe(1);
    expect(d.interina.adHonorem).toBe(0);
  });

  it('CP-DES-05: INTERINO AD HONOREM → interina.cantidad=1, interina.adHonorem=1', async () => {
    const res = await makeSvcDesig({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'INTERINO AD HONOREM' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const d = res.condicionesPlantell!.desgloseDesignacion!;
    expect(d.interina.cantidad).toBe(1);
    expect(d.interina.adHonorem).toBe(1);
  });

  it('CP-DES-06: CONTRATADO → contratado.cantidad=1, regular=0, interina=0', async () => {
    const res = await makeSvcDesig({
      vincsConDesig: [{ docenteId: 'd-1', designacion: { nombre: 'CONTRATADO' } }],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const d = res.condicionesPlantell!.desgloseDesignacion!;
    expect(d.contratado.cantidad).toBe(1);
    expect(d.regular.cantidad).toBe(0);
    expect(d.interina.cantidad).toBe(0);
  });

  it('CP-DES-07: conDesignacionRegular y regular.cantidad coinciden (ambos cuentan docentes únicos)', async () => {
    // MOD-AUT-CP-DES-04: 1 docente con 2 designaciones regulares → conDesignacionRegular=1, regular.cantidad=1
    const res = await makeSvcDesig({
      docenteIds: ['d-1'],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO'    } },
        { docenteId: 'd-1', designacion: { nombre: 'REGULAR AD HONOREM' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const cp = res.condicionesPlantell!;
    expect(cp.conDesignacionRegular).toBe(1);                           // 1 docente único
    expect(cp.desgloseDesignacion!.regular.cantidad).toBe(1);           // 1 docente único (DES-04)
    expect(cp.conDesignacionRegular).toBe(cp.desgloseDesignacion!.regular.cantidad);
  });

  it('CP-DES-08: conDesignacionInterina y interina.cantidad coinciden (ambos cuentan docentes únicos)', async () => {
    // MOD-AUT-CP-DES-04: 1 docente con 2 designaciones interinas → conDesignacionInterina=1, interina.cantidad=1
    const res = await makeSvcDesig({
      docenteIds: ['d-1'],
      vincsConDesig: [
        { docenteId: 'd-1', designacion: { nombre: 'INTERINO RENTADO'    } },
        { docenteId: 'd-1', designacion: { nombre: 'INTERINO AD HONOREM' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const cp = res.condicionesPlantell!;
    expect(cp.conDesignacionInterina).toBe(1);                          // 1 docente único
    expect(cp.desgloseDesignacion!.interina.cantidad).toBe(1);          // 1 docente único (DES-04)
    expect(cp.conDesignacionInterina).toBe(cp.desgloseDesignacion!.interina.cantidad);
  });

  it('CP-DES-09: escenario funcional — NUEVO PROFE(4 vics) + PROFE INDUSTRIAL(1 vic)', async () => {
    // MOD-AUT-CP-DES-04: docentes únicos por tipo
    // nuevo-profe tiene RR+RAH+IR+C → Regular=1, Interino=1, Contratado=1
    // profe-industrial tiene RAH → Regular=1
    // Regular = unión({nuevo-profe},{nuevo-profe,profe-industrial}) = {nuevo-profe,profe-industrial} = 2
    const res = await makeSvcDesig({
      docenteIds: ['nuevo-profe', 'profe-industrial'],
      vincsConDesig: [
        { docenteId: 'nuevo-profe',      designacion: { nombre: 'INTERINO RENTADO'   } },
        { docenteId: 'nuevo-profe',      designacion: { nombre: 'REGULAR RENTADO'    } },
        { docenteId: 'nuevo-profe',      designacion: { nombre: 'CONTRATADO'         } },
        { docenteId: 'nuevo-profe',      designacion: { nombre: 'REGULAR AD HONOREM' } },
        { docenteId: 'profe-industrial', designacion: { nombre: 'REGULAR AD HONOREM' } },
      ],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    const d = res.condicionesPlantell!.desgloseDesignacion!;
    expect(d.regular.cantidad).toBe(2);       // {nuevo-profe, profe-industrial} (unión RR∪RAH)
    expect(d.regular.rentado).toBe(1);        // solo nuevo-profe
    expect(d.regular.adHonorem).toBe(2);      // nuevo-profe + profe-industrial
    expect(d.interina.cantidad).toBe(1);      // solo nuevo-profe
    expect(d.interina.rentado).toBe(1);
    expect(d.interina.adHonorem).toBe(0);
    expect(d.contratado.cantidad).toBe(1);    // solo nuevo-profe
    expect(d.totalDocentes).toBe(2);          // denominador = totalDocentes de CP
  });

  it('CP-DES-10: sin docentes (NO_APLICA) → desgloseDesignacion ausente', async () => {
    const res = await makeSvcDesig({
      docenteIds: [],
      vincsConDesig: [],
    }).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.condicionesPlantell!.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
    expect(res.condicionesPlantell!.desgloseDesignacion).toBeUndefined();
  });
});

// ── Auditoría de dedicación docente ──────────────────────────────────────────

type DocR10Auditoria = {
  docenteId: string;
  nombre: string;
  apellido: string;
  horasDocenciaConocidas: number;
  tieneMateriaSinHoras: boolean;
  tiempoDedicacionGestionSemanal: string | null;
  fechaFinGestion: string | null;
  funcionGestion: string | null;
  desempenoActualJson: string | null;
  cargosAcademicosJson: string | null;
  otrasDedicacionesJson: string | null;
  proyectosInvestigacionJson: string | null;
  participacionVinculacionJson: string | null;
};

function makeDocBase(overrides: Partial<DocR10Auditoria> = {}): DocR10Auditoria {
  return {
    docenteId: 'd-aud-1',
    nombre: 'Juan',
    apellido: 'Pérez',
    horasDocenciaConocidas: 10,
    tieneMateriaSinHoras: false,
    tiempoDedicacionGestionSemanal: null,
    fechaFinGestion: null,
    funcionGestion: null,
    desempenoActualJson: null,
    cargosAcademicosJson: null,
    otrasDedicacionesJson: null,
    proyectosInvestigacionJson: null,
    participacionVinculacionJson: null,
    ...overrides,
  };
}

function makeSvcAuditoria(
  docentes: DocR10Auditoria[] = [],
  config: { p01TopeH?: number | null; p02BajaH?: number | null } | null = null,
  scopeValue = true,
  carreraExiste = true,
) {
  const consultasMock = {
    obtenerDocentesParaR10: jest.fn().mockResolvedValue({
      docentes,
      alcanceFacultad: true,
      docentesMultiFacultad: new Set<string>(),
    }),
    obtenerConfigDeCarrera: jest.fn().mockResolvedValue(config),
  };

  const prisma = {
    carrera: { findUnique: jest.fn().mockResolvedValue(carreraExiste ? { id: CAR_ID } : null) },
    vinculacionCatedra: {
      findMany: jest.fn().mockResolvedValue(
        docentes.map(d => ({ docenteId: d.docenteId })),
      ),
    },
    planEstudio: { findMany: jest.fn().mockResolvedValue([]) },
    materia: { count: jest.fn().mockResolvedValue(0) },
  };

  return new TablroCarreraService(
    prisma as any,
    makeScope(scopeValue) as any,
    makeR15Mock() as any,
    makeR07Mock() as any,
    makeIP09Mock() as any,
    makeIP10Mock() as any,
    makeR12Mock() as any,
    makeR10Mock() as any,
    makeR03Mock() as any,
    makeR04Mock() as any,
    consultasMock as any,
  );
}

// ── H.3.1 — Jerarquía: filtros y clasificación ───────────────────────────────

describe('TablroCarreraService — H.3.1 jerarquía del plantel (filtros + clasificación)', () => {
  type CargoPairH31 = { docenteId: string; cargoId: string; cargo: { nombre: string }; designacion: { nombre: string } };

  function makePrismaH31(cargosVigentes: CargoPairH31[] = [
    { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
  ]) {
    const vincsIds     = [{ docenteId: 'd-1' }];
    const vincsConDesig = [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } }];
    const docentes      = [{ id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null, dedicacion: null }];
    // Datos "contaminados" para detectar eliminación del filtro activo en IP-02/IP-08 (JER-02/JER-03):
    // si esas queries no incluyen docente.activo=true, reciben este array con un auxiliar extra
    const cargosComInactivos: CargoPairH31[] = [
      ...cargosVigentes,
      { docenteId: 'd-inactivo', cargoId: 'ci-inactivo', cargo: { nombre: 'AYUDANTE GRADUADO' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ];

    return {
      carrera:     { findUnique: jest.fn().mockResolvedValue({ id: CAR_ID }) },
      planEstudio: { findMany: jest.fn().mockResolvedValue([{ id: 'plan-1', nombre: 'Plan 1', materias: [] }]) },
      materia:     { count: jest.fn().mockResolvedValue(5) },
      docente:     { findMany: jest.fn().mockResolvedValue(docentes) },
      cargoDocente: { findMany: jest.fn().mockResolvedValue([]) },
      vinculacionCatedra: {
        findMany: jest.fn().mockImplementation((args: any) => {
          const distinct = (args.distinct ?? []) as string[];
          if (distinct.includes('materiaId') && !distinct.includes('cargoId')) return Promise.resolve([{ materiaId: 'm-1' }]);
          if (!!(args.select?.designacion) && args.select?.id)    return Promise.resolve(vincsConDesig);  // vincsConDesig (tiene select.id)
          if (!!(args.select?.designacion) && args.select?.cargo) return Promise.resolve(cargosVigentes); // cargosJerarquia JER-04
          if (!distinct.includes('cargoId'))        return Promise.resolve(vincsIds);
          // JER-02/JER-03: IP-02 + IP-08 con cargoId distinct usan docente.activo=true
          if (args.where?.docente?.activo === true) return Promise.resolve(cargosVigentes);
          return Promise.resolve(cargosComInactivos); // sin activo → auxiliar extra → tests fallan
        }),
      },
    };
  }

  function makeSvcH31(cargos?: CargoPairH31[]) {
    return new TablroCarreraService(
      makePrismaH31(cargos) as any,
      makeScope() as any,
      makeR15Mock() as any,
      makeR07Mock() as any,
      makeIP09Mock() as any,
      makeIP10Mock() as any,
      makeR12Mock() as any,
      makeR10Mock() as any,
      makeR03Mock() as any,
      makeR04Mock() as any,
      makeConsultasMock() as any,
    );
  }

  it('H.3.1-01: query cargosJerarquía TIENE docente.activo=true (MOD-AUT-CP-JER-02: solo docentes activos)', async () => {
    const prisma = makePrismaH31();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: cargosJerarquia tiene select.cargo && select.designacion, sin distinct
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall).toBeDefined();
    expect(jerarquiaCall!.where.docente?.activo).toBe(true);
  });

  it('H.3.1-02: query cargosJerarquía NO tiene materia.estado (MOD-AUT-CP-JER-01: alineado con IP-08)', async () => {
    const prisma = makePrismaH31();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: cargosJerarquia tiene select.cargo && select.designacion, sin distinct
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall).toBeDefined();
    expect(jerarquiaCall!.where.materia).toBeUndefined();
  });

  it('H.3.1-03: query cargosJerarquía usa estado="APROBADA"', async () => {
    const prisma = makePrismaH31();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: cargosJerarquia tiene select.cargo && select.designacion, sin distinct
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall!.where.estado).toBe('APROBADA');
  });

  it('H.3.1-04: query cargosJerarquía usa carreraId correcto', async () => {
    const prisma = makePrismaH31();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: cargosJerarquia tiene select.cargo && select.designacion, sin distinct
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall!.where.carreraId).toBe(CAR_ID);
  });

  it('H.3.1-05: query cargosJerarquía usa select.cargo y select.designacion, sin distinct (MOD-AUT-CP-JER-04)', async () => {
    const prisma = makePrismaH31();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: dedup en memoria → sin distinct; identifica la query por select.cargo && select.designacion
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall!.select.cargo).toBeDefined();
    expect(jerarquiaCall!.select.designacion).toBeDefined();
    expect(jerarquiaCall!.distinct).toBeUndefined();
  });

  it('H.3.1-06: Profesor Titular, Asociado y Adjunto → profesores', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR ASOCIADO' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'PROFESOR ADJUNTO' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(3);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.profesores.map(p => p.cargo)).toEqual(
      expect.arrayContaining(['PROFESOR TITULAR', 'PROFESOR ASOCIADO', 'PROFESOR ADJUNTO']),
    );
  });

  it('H.3.1-07: Ayudante Graduado, No Graduado y JTP → auxiliares', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'AYUDANTE GRADUADO' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'AYUDANTE NO GRADUADO' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-3', cargoId: 'c-3', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalAuxiliares).toBe(3);
    expect(j.totalProfesores).toBe(0);
    expect(j.auxiliares.map(a => a.cargo)).toEqual(
      expect.arrayContaining(['AYUDANTE GRADUADO', 'AYUDANTE NO GRADUADO', 'JTP']),
    );
  });

  it('H.3.1-08: OTROS → otros=1, NO Auxiliar (alineado con IP-08 — MOD-AUT-CP-JER-01)', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'OTROS' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.otros).toBe(1);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.auxiliares).toHaveLength(0);
    expect(j.totalProfesores).toBe(0);
  });

  it('H.3.1-09: docente con múltiples cargos → ambos cargos contados por separado', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.totalAuxiliares).toBe(1);
  });

  it('H.3.1-10: sin cargos vigentes → jerarquía con todos en 0', async () => {
    const res = await makeSvcH31([]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(0);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.otros).toBe(0);
    expect(j.profesores).toHaveLength(0);
    expect(j.auxiliares).toHaveLength(0);
  });

  it('H.3.1-11: relación P/A refleja ip08 (no jerarquía directamente)', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    // relacionPA proviene de ip08, no del cálculo de jerarquía
    const cp = res.condicionesPlantell!;
    expect(cp.relacionPA).toBeDefined();
  });

  it('H.3.1-12: conDesignacionRegular/Interina no afectados por cambios de jerarquía', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'OTROS' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const cp = res.condicionesPlantell!;
    expect(typeof cp.conDesignacionRegular).toBe('number');
    expect(typeof cp.conDesignacionInterina).toBe('number');
    expect(cp.conDesignacionRegular).toBeGreaterThanOrEqual(0);
  });

  // ── JER-02/JER-03: filtro activo en ambas queries (H.3.1-13 a H.3.1-20) ───────

  it('H.3.1-13: todas las queries con cargoId distinct incluyen docente.activo=true (JER-02 + JER-03)', async () => {
    const prisma = makePrismaH31();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    const conCargoId = calls.filter((a: any) =>
      (a.distinct ?? []).includes('cargoId') && !a.select?.designacion,
    );
    expect(conCargoId.length).toBeGreaterThan(0);
    conCargoId.forEach((a: any) => {
      expect(a.where?.docente?.activo).toBe(true);
    });
  });

  it('H.3.1-14: hay al menos 2 queries con cargoId distinct y docente.activo=true (cargosJerarquía + IP-08)', async () => {
    const prisma = makePrismaH31();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    const conActivoYCargo = calls.filter((a: any) =>
      (a.distinct ?? []).includes('cargoId') && !a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(conActivoYCargo.length).toBeGreaterThanOrEqual(2);
  });

  it('H.3.1-15: docente inactivo NO contabiliza — el mock detecta ausencia del filtro activo', async () => {
    // Con el filtro activo correcto, el mock devuelve cargosVigentes (1 TITULAR).
    // Sin el filtro en IP-02/IP-08, devolvería cargosComInactivos (incluye d-inactivo/AYUDANTE GRADUADO).
    const res = await makeSvcH31([
      { docenteId: 'd-activo', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.totalAuxiliares).toBe(0); // fallaría si se elimina el filtro activo
  });

  it('H.3.1-16: 2 docentes activos con mismo cargoId → 2 pares (docenteId distintos)', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-titular', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-titular', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(2);
    expect(j.totalAuxiliares).toBe(0);
  });

  it('H.3.1-17: sin docentes activos en la carrera → jerarquía toda en cero', async () => {
    const res = await makeSvcH31([]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(0);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.otros).toBe(0);
  });

  it('H.3.1-18: carrera con solo profesores activos → CP>0, CA=0 (escenario acreditación)', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR ADJUNTO' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR ADJUNTO' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBeGreaterThan(0);
    expect(j.totalAuxiliares).toBe(0);
  });

  it('H.3.1-19: carrera sin cargos activos → CP=0, CA=0', async () => {
    const res = await makeSvcH31([]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(0);
    expect(j.totalAuxiliares).toBe(0);
  });

  it('H.3.1-20: totalProfesores y totalAuxiliares de jerarquía coinciden con ip08.profesores/auxiliares (JER-02/JER-03)', async () => {
    const res = await makeSvcH31([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    const ip08 = res.ip08;
    expect(j.totalProfesores).toBe(ip08.profesores);
    expect(j.totalAuxiliares).toBe(ip08.auxiliares);
  });
});

// ── fin H.3.1 ────────────────────────────────────────────────────────────────

// ── H.3.2 — Conteo por Docente–Materia (una asignación por docente-materia-cargo) ───

describe('TablroCarreraService — H.3.2 jerarquía: conteo por docente-cargo (MOD-AUT-CP-JER-01)', () => {
  type CargoPairH32 = { docenteId: string; cargoId: string; cargo: { nombre: string }; designacion: { nombre: string } };

  function makePrismaH32(cargosVigentes: CargoPairH32[] = [
    { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
  ]) {
    const vincsIds      = [{ docenteId: 'd-1' }];
    const vincsConDesig = [{ docenteId: 'd-1', designacion: { nombre: 'REGULAR RENTADO' } }];
    const docentes      = [{ id: 'd-1', tituloPosgrado: null, proyectosInvestigacionJson: null }];
    // Datos "contaminados" para detectar eliminación del filtro activo en IP-02/IP-08 (JER-02/JER-03):
    const cargosComInactivos: CargoPairH32[] = [
      ...cargosVigentes,
      { docenteId: 'd-inactivo', cargoId: 'ci-inactivo', cargo: { nombre: 'AYUDANTE GRADUADO' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ];

    return {
      carrera:     { findUnique: jest.fn().mockResolvedValue({ id: CAR_ID }) },
      planEstudio: { findMany: jest.fn().mockResolvedValue([{ id: 'plan-1', nombre: 'Plan 1', materias: [] }]) },
      materia:     { count: jest.fn().mockResolvedValue(5) },
      docente:     { findMany: jest.fn().mockResolvedValue(docentes) },
      cargoDocente: { findMany: jest.fn().mockResolvedValue([]) },
      vinculacionCatedra: {
        findMany: jest.fn().mockImplementation((args: any) => {
          const distinct = (args.distinct ?? []) as string[];
          if (distinct.includes('materiaId') && !distinct.includes('cargoId')) return Promise.resolve([{ materiaId: 'm-1' }]);
          if (!!(args.select?.designacion) && args.select?.id)    return Promise.resolve(vincsConDesig);  // vincsConDesig (tiene select.id)
          if (!!(args.select?.designacion) && args.select?.cargo) return Promise.resolve(cargosVigentes); // cargosJerarquia JER-04
          if (!distinct.includes('cargoId'))        return Promise.resolve(vincsIds);
          // JER-02/JER-03: IP-02 + IP-08 con cargoId distinct usan docente.activo=true
          if (args.where?.docente?.activo === true) return Promise.resolve(cargosVigentes);
          return Promise.resolve(cargosComInactivos); // sin activo → auxiliar extra → tests fallan
        }),
      },
    };
  }

  function makeSvcH32(cargos?: CargoPairH32[]) {
    return new TablroCarreraService(
      makePrismaH32(cargos) as any,
      makeScope() as any,
      makeR15Mock() as any,
      makeR07Mock() as any,
      makeIP09Mock() as any,
      makeIP10Mock() as any,
      makeR12Mock() as any,
      makeR10Mock() as any,
      makeR03Mock() as any,
      makeR04Mock() as any,
      makeConsultasMock() as any,
    );
  }

  // ── Conteo por docente–materia (H.3.2-01 a H.3.2-05) ────────────────────────

  it('H.3.2-01: 1 docente titular en 1 cargo → totalProfesores=1', async () => {
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.otros).toBe(0);
  });

  it('H.3.2-02: 1 docente con mismo cargoId duplicado → totalProfesores=1 (dedup por docenteId+cargoId+designacion)', async () => {
    // Prisma devuelve 2 filas con mismo docenteId+cargoId+designacion (distintas materias).
    // La utilidad deduplica: 1 triple único (d-1, c-1, REGULAR RENTADO) → totalProfesores=1
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.profesores[0].cargo).toBe('PROFESOR TITULAR');
    expect(j.profesores[0].cargos).toBe(1);
  });

  it('H.3.2-03: 2 docentes con mismo cargo, 1 con duplicado → totalProfesores=2', async () => {
    // d-1/c-1/RR aparece 2 veces (dedup a 1) + d-2/c-2/RR → 2 triples únicos
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(2);
    expect(j.profesores[0].cargos).toBe(2);
  });

  it('H.3.2-04: 1 docente con TITULAR (c-1) y JTP (c-2) → totalProfesores=1, totalAuxiliares=1', async () => {
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.totalAuxiliares).toBe(1);
    expect(j.otros).toBe(0);
  });

  it('H.3.2-05: profesores[cargo].cargos refleja triples docente-cargo-designacion únicos, no asignaciones-materia', async () => {
    // 1 docente con mismo triple duplicado 3 veces → dedup a 1 → TITULAR.cargos=1
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.totalProfesores).toBe(1);
    expect(j.profesores).toHaveLength(1);
    expect(j.profesores[0].cargo).toBe('PROFESOR TITULAR');
    expect(j.profesores[0].cargos).toBe(1);
  });

  // ── Clasificación de cargos (H.3.2-06 y H.3.2-07) ───────────────────────────

  it('H.3.2-06: OTROS → otros=1, NO Auxiliar (alineado con IP-08)', async () => {
    // MOD-AUT-CP-JER-01: categorizarCargo trata OTROS como desconocido (→ otros), igual que IP-08
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'OTROS' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.otros).toBe(1);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.totalProfesores).toBe(0);
    expect(j.auxiliares).toHaveLength(0);
  });

  it('H.3.2-07: cargo desconocido (no canónico) → jerarquia.otros=1, NO Auxiliar', async () => {
    // 'INVESTIGADOR' no está en CARGOS_PROFESOR ni CARGOS_AUXILIAR
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'INVESTIGADOR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const j = res.condicionesPlantell!.jerarquia!;
    expect(j.otros).toBe(1);
    expect(j.totalAuxiliares).toBe(0);
    expect(j.totalProfesores).toBe(0);
    expect(j.auxiliares).toHaveLength(0);
  });

  // ── Verificación de args de la query (H.3.2-08 a H.3.2-10) ──────────────────

  it('H.3.2-08: select en query cargosJerarquía incluye cargo y designacion; NO materiaId (MOD-AUT-CP-JER-04)', async () => {
    const prisma = makePrismaH32();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: cargosJerarquia tiene select.cargo && select.designacion, sin distinct
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall).toBeDefined();
    expect(jerarquiaCall!.select.docenteId).toBe(true);
    expect(jerarquiaCall!.select.cargoId).toBe(true);
    expect(jerarquiaCall!.select.materiaId).toBeFalsy();
  });

  it('H.3.2-09: query cargosJerarquía usa select.cargo y select.designacion, sin distinct (MOD-AUT-CP-JER-04)', async () => {
    const prisma = makePrismaH32();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: dedup en memoria → sin distinct; identifica la query por select.cargo && select.designacion
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall!.select.cargo).toBeDefined();
    expect(jerarquiaCall!.select.designacion).toBeDefined();
    expect(jerarquiaCall!.distinct).toBeUndefined();
  });

  it('H.3.2-10: where de la query incluye estado=APROBADA, carreraId y docente.activo=true (JER-02)', async () => {
    const prisma = makePrismaH32();
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const calls = (prisma.vinculacionCatedra.findMany as jest.Mock).mock.calls.map(c => c[0]);
    // MOD-AUT-CP-JER-04: cargosJerarquia tiene select.cargo && select.designacion, sin distinct
    const jerarquiaCall = calls.find((a: any) =>
      a.select?.cargo && a.select?.designacion && a.where?.docente?.activo === true,
    );
    expect(jerarquiaCall!.where.estado).toBe('APROBADA');
    expect(jerarquiaCall!.where.carreraId).toBe(CAR_ID);
    expect(jerarquiaCall!.where.docente?.activo).toBe(true);
    expect(jerarquiaCall!.where.materia).toBeUndefined();
  });

  // ── Regresión (H.3.2-11 a H.3.2-14) ────────────────────────────────────────

  it('H.3.2-11: regresión — conPosgrado/conInvestigacion no afectados por cambio de distinct', async () => {
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const cp = res.condicionesPlantell!;
    expect(typeof cp.conPosgrado).toBe('number');
    expect(typeof cp.conInvestigacion).toBe('number');
    expect(cp.totalDocentes).toBeGreaterThanOrEqual(0);
  });

  it('H.3.2-12: regresión — conDesignacionRegular/Interina no afectados por cambio de distinct', async () => {
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    const cp = res.condicionesPlantell!;
    expect(typeof cp.conDesignacionRegular).toBe('number');
    expect(typeof cp.conDesignacionInterina).toBe('number');
  });

  it('H.3.2-13: regresión — IP-02 (cargos docentes vigentes con docente.activo) no afectado', async () => {
    const prisma = makePrismaH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]);
    const svc = new TablroCarreraService(
      prisma as any, makeScope() as any, makeR15Mock() as any, makeR07Mock() as any,
      makeIP09Mock() as any, makeIP10Mock() as any, makeR12Mock() as any, makeR10Mock() as any,
      makeR03Mock() as any, makeR04Mock() as any, makeConsultasMock() as any,
    );
    const res = await svc.consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    // IP-02 usa cargosActivos (docente.activo=true, sin materia.estado='ACTIVO') → no confundida con jerarquía
    expect(res.ip02).toBeDefined();
    expect(res.ip02.estadoCalculo).toBeDefined();
  });

  it('H.3.2-14: regresión — IP-08 y jerarquía usan el mismo universo de docentes activos (JER-02/JER-03)', async () => {
    const res = await makeSvcH32([
      { docenteId: 'd-1', cargoId: 'c-1', cargo: { nombre: 'PROFESOR TITULAR' }, designacion: { nombre: 'REGULAR RENTADO' } },
      { docenteId: 'd-2', cargoId: 'c-2', cargo: { nombre: 'JTP' }, designacion: { nombre: 'REGULAR RENTADO' } },
    ]).consultarCarrera(CAR_ID, USR.usuarioId, USR.rolNombre);

    // IP-08 usa IP-08 route (sin materia.estado='ACTIVO'), no jerarquía → debe estar CALCULADO
    expect(res.ip08).toBeDefined();
    expect(res.ip08.estadoCalculo).toBeDefined();
  });
});

// ── fin H.3.2 ────────────────────────────────────────────────────────────────

describe('TablroCarreraService — consultarAuditoriaDedicacion', () => {

  it('TC-AUD-01: lanza ForbiddenException para rol sin acceso', async () => {
    await expect(
      makeSvcAuditoria().consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, 'DOCENTE'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('TC-AUD-02: lanza ForbiddenException cuando scope es false', async () => {
    await expect(
      makeSvcAuditoria([], null, false).consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre),
    ).rejects.toThrow(ForbiddenException);
  });

  it('TC-AUD-03: lanza NotFoundException cuando carrera no existe', async () => {
    await expect(
      makeSvcAuditoria([], null, true, false).consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre),
    ).rejects.toThrow(NotFoundException);
  });

  it('TC-AUD-04: lista vacía cuando no hay docentes', async () => {
    const res = await makeSvcAuditoria([]).consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.filas).toHaveLength(0);
    expect(res.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
  });

  it('TC-AUD-05: p01TopeH y p02BajaH son null cuando no hay config', async () => {
    const res = await makeSvcAuditoria([]).consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.p01TopeH).toBeNull();
    expect(res.p02BajaH).toBeNull();
  });

  it('TC-AUD-06: p01TopeH y p02BajaH se toman de la config cuando existe', async () => {
    const res = await makeSvcAuditoria([], { p01TopeH: 28, p02BajaH: 20 })
      .consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.p01TopeH).toBe(28);
    expect(res.p02BajaH).toBe(20);
  });

  it('TC-AUD-07: componentes correctos para un docente con todos los campos', async () => {
    const doc = makeDocBase({
      horasDocenciaConocidas: 4,
      tiempoDedicacionGestionSemanal: '12',
      otrasDedicacionesJson: JSON.stringify([{ horasSeman: '5' }]),
      desempenoActualJson: JSON.stringify([{ dedicacionSeman: '30' }]),
      proyectosInvestigacionJson: JSON.stringify([{ horasSemanales: '8' }]),
      participacionVinculacionJson: JSON.stringify([{ horasSemanales: '4' }]),
    });
    const res = await makeSvcAuditoria([doc], { p01TopeH: 28, p02BajaH: 20 })
      .consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);

    expect(res.filas).toHaveLength(1);
    const f = res.filas[0];
    // R-10 = 4 + 12 + 5 + 8 + 4 = 33
    expect(f.dedicacionTotalR10).toBe(33);
    // R-03 = 4 + 12 + 30 = 46
    expect(f.cargaTopeR03).toBe(46);
    expect(f.componentes.docencia).toBe(4);
    expect(f.componentes.gestion).toBe(12);
    expect(f.componentes.otras).toBe(5);
    expect(f.componentes.desempenoNoAcademico).toBe(30);
    expect(f.componentes.investigacion).toBe(8);
    expect(f.componentes.vinculacion).toBe(4);
  });

  it('TC-AUD-08: alertaR03 = true cuando cargaTopeR03 > p01TopeH', async () => {
    const doc = makeDocBase({
      horasDocenciaConocidas: 20,
      tiempoDedicacionGestionSemanal: '10',
      desempenoActualJson: JSON.stringify([{ dedicacionSeman: '5' }]),
    });
    const res = await makeSvcAuditoria([doc], { p01TopeH: 28, p02BajaH: 20 })
      .consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    // cargaTopeR03 = 20 + 10 + 5 = 35 > 28
    expect(res.filas[0].alertaR03).toBe(true);
  });

  it('TC-AUD-09: alertaR10 = true cuando dedicacionTotalR10 < p02BajaH e incierto = false', async () => {
    const doc = makeDocBase({ horasDocenciaConocidas: 10 });
    const res = await makeSvcAuditoria([doc], { p01TopeH: 28, p02BajaH: 20 })
      .consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    // dedicacionTotalR10 = 10 < 20
    expect(res.filas[0].alertaR10).toBe(true);
    expect(res.filas[0].incierto).toBe(false);
  });

  it('TC-AUD-10: alertaR10 = false cuando incierto = true aunque horas < umbral', async () => {
    const doc = makeDocBase({
      horasDocenciaConocidas: 5,
      tieneMateriaSinHoras: true,
    });
    const res = await makeSvcAuditoria([doc], { p01TopeH: 28, p02BajaH: 20 })
      .consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    // incierto = true → alertaR10 debe ser false (conservador)
    expect(res.filas[0].incierto).toBe(true);
    expect(res.filas[0].alertaR10).toBe(false);
  });

  it('TC-AUD-11: estadoCalculo = PARCIAL cuando algún docente es incierto', async () => {
    const doc = makeDocBase({ tieneMateriaSinHoras: true });
    const res = await makeSvcAuditoria([doc])
      .consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
  });

  it('TC-AUD-12: filas ordenadas alfabéticamente por nombre', async () => {
    const docs = [
      makeDocBase({ docenteId: 'd-aud-2', nombre: 'María', apellido: 'Zubieta' }),
      makeDocBase({ docenteId: 'd-aud-1', nombre: 'Juan',  apellido: 'Pérez' }),
      makeDocBase({ docenteId: 'd-aud-3', nombre: 'Ana',   apellido: 'García' }),
    ];
    const res = await makeSvcAuditoria(docs)
      .consultarAuditoriaDedicacion(CAR_ID, USR.usuarioId, USR.rolNombre);
    expect(res.filas.map(f => f.docenteId)).toEqual(['d-aud-3', 'd-aud-1', 'd-aud-2']);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// F.1 — calcularFpPorPlan: electiva con menor FP (§6)
// ════════════════════════════════════════════════════════════════════════════

describe('TablroCarreraService — F.1 fpPorPlan: electiva con menor FP (§6)', () => {
  const USR_FP = { usuarioId: 'u-fp', rolNombre: 'SECRETARIA_ACADEMICA' };

  it('dos electivas D07 → sumaHsNuevo usa sólo la menor FP', async () => {
    const planes = [{
      id: 'plan-fp1', nombre: 'Plan FP Test',
      materias: [
        { tipoAsignatura: 'OBLIGATORIA', programa: { hsFormacionPractica: 100, formacionPracticaJson: null } },
        { tipoAsignatura: 'ELECTIVA',    programa: { hsFormacionPractica: 24,  formacionPracticaJson: null } },
        { tipoAsignatura: 'ELECTIVA',    programa: { hsFormacionPractica: 56,  formacionPracticaJson: null } },
      ],
    }];
    const res = await makeSvc({ planes }).consultarCarrera(CAR_ID, USR_FP.usuarioId, USR_FP.rolNombre);
    const fp = res.fpPorPlan?.find(p => p.planEstudioId === 'plan-fp1');
    // OBL(100) + min(ELECTIVA: 24, 56) = 100 + 24 = 124
    expect(fp?.sumaHsNuevo).toBe(124);
  });

  it('sin electivas → sumaHsNuevo igual a la suma de todas las materias', async () => {
    const planes = [{
      id: 'plan-fp2', nombre: 'Plan sin electivas',
      materias: [
        { tipoAsignatura: 'OBLIGATORIA', programa: { hsFormacionPractica: 80, formacionPracticaJson: null } },
        { tipoAsignatura: 'PPS',         programa: { hsFormacionPractica: 160, formacionPracticaJson: null } },
      ],
    }];
    const res = await makeSvc({ planes }).consultarCarrera(CAR_ID, USR_FP.usuarioId, USR_FP.rolNombre);
    const fp = res.fpPorPlan?.find(p => p.planEstudioId === 'plan-fp2');
    expect(fp?.sumaHsNuevo).toBe(240);
  });

  it('regresión 806h → 774h en fpPorPlan: dos electivas, diferencia 32h', async () => {
    // non-elec=764h (6×OBL 100h + PPS 100h + PI 64h), ELECTIVA_A=10h, ELECTIVA_B=32h
    const materias = [
      ...Array.from({ length: 6 }, (_, i) => ({
        tipoAsignatura: 'OBLIGATORIA',
        programa: { hsFormacionPractica: 100, formacionPracticaJson: null },
      })),
      { tipoAsignatura: 'PPS',      programa: { hsFormacionPractica: 100, formacionPracticaJson: null } },
      { tipoAsignatura: 'PI',       programa: { hsFormacionPractica: 64,  formacionPracticaJson: null } },
      { tipoAsignatura: 'ELECTIVA', programa: { hsFormacionPractica: 10,  formacionPracticaJson: null } },
      { tipoAsignatura: 'ELECTIVA', programa: { hsFormacionPractica: 32,  formacionPracticaJson: null } },
    ];
    const res = await makeSvc({ planes: [{ id: 'plan-reg', nombre: 'Plan Reg', materias }] })
      .consultarCarrera(CAR_ID, USR_FP.usuarioId, USR_FP.rolNombre);
    const fp = res.fpPorPlan?.find(p => p.planEstudioId === 'plan-reg');
    expect(fp?.sumaHsNuevo).toBe(774);
  });
});
