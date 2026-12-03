import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TablroCarreraDiagnosticoService } from './tablero-carrera-diagnostico.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

const CAR_ID = '00000000-0000-0000-0000-000000000001';
const USR_ID = '00000000-0000-0000-0000-000000000099';
const ROL    = 'DIRECTOR_CARRERA';

const CAT_D_ID = 'cat-doctorado-00000000-0000-0000-00000001';
const CAT_M_ID = 'cat-maestria-000000000-0000-0000-00000002';
const CAT_E_ID = 'cat-especializacion-000000000-00000000003';

const CATALOGO_LOCAL = [
  { id: CAT_D_ID, nombre: 'DOCTORADO' },
  { id: CAT_M_ID, nombre: 'MAESTRIA' },
  { id: CAT_E_ID, nombre: 'ESPECIALIZACION' },
];

const CATALOGO_RENDER = [
  { id: CAT_D_ID, nombre: 'DOCTORADO' },
  { id: CAT_M_ID, nombre: 'MAESTRÍA' },
  { id: CAT_E_ID, nombre: 'ESPECIALIZACIÓN' },
];

function tituloJson(items: unknown[]): string {
  return JSON.stringify(items);
}

function tituloSimple(tipo: string, tipoId?: string): string {
  return tituloJson([{ id: 'p1', denominacion: `${tipo} UBA`, tipo, tipoId: tipoId ?? CAT_D_ID, anio: '2020', institucion: 'UBA' }]);
}

type DocenteRaw = {
  id: string;
  tituloPosgrado: string | null;
  tipoPosgradoId: string | null;
};

function makeDocente(id: string, tituloPosgrado: string | null, tipoPosgradoId: string | null = null): DocenteRaw {
  return { id, tituloPosgrado, tipoPosgradoId };
}

function makePrisma(opts: {
  catalogo?: { id: string; nombre: string }[];
  docenteIds?: string[];
  docentes?: DocenteRaw[];
  carreraExiste?: boolean;
}) {
  const {
    catalogo = CATALOGO_LOCAL,
    docenteIds = [],
    docentes = [],
    carreraExiste = true,
  } = opts;

  return {
    carrera: {
      findUnique: jest.fn().mockResolvedValue(carreraExiste ? { id: CAR_ID } : null),
    },
    tipoPosgrado: {
      findMany: jest.fn().mockResolvedValue(catalogo),
    },
    vinculacionCatedra: {
      findMany: jest.fn().mockResolvedValue(docenteIds.map(id => ({ docenteId: id }))),
    },
    docente: {
      findMany: jest.fn().mockResolvedValue(docentes),
    },
  } as any;
}

function makeScope(tieneScope = true) {
  return {
    tieneScopeCarrera: jest.fn().mockResolvedValue(tieneScope),
  } as any;
}

function buildService(prisma: any, scope?: any): TablroCarreraDiagnosticoService {
  return new TablroCarreraDiagnosticoService(prisma, scope ?? makeScope(true));
}

// ── T01-T02: carreraId sin docentes / sin posgrado ────────────────────────────

describe('TablroCarreraDiagnosticoService', () => {

  // T01
  it('T01: carreraId sin docentes elegibles → docentes vacío, todos los conteos en 0', async () => {
    const svc = buildService(makePrisma({ docenteIds: [], docentes: [] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes).toHaveLength(0);
    expect(r.totalDocentesElegibles).toBe(0);
    expect(r.resultadoFuncional).toEqual({ doctorado: 0, maestria: 0, especializacion: 0, conPosgrado: 0 });
    expect(r.resumenEstados.clasificados).toBe(0);
  });

  // T02
  it('T02: docente con tituloPosgrado null → estadoDocente SIN_TITULOPOSGRADO', async () => {
    const d = makeDocente('d1', null);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [d] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].estadoDocente).toBe('SIN_TITULOPOSGRADO');
    expect(r.docentes[0].titulosAnalizados).toHaveLength(0);
    expect(r.resumenEstados.sinTituloPosgrado).toBe(1);
  });

  // ── T03-T05: errores de estructura JSON ───────────────────────────────────────

  // T03
  it('T03: tituloPosgrado "[]" → estadoDocente ARRAY_VACIO', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', '[]')] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].estadoDocente).toBe('ARRAY_VACIO');
    expect(r.resumenEstados.arrayVacio).toBe(1);
  });

  // T04
  it('T04: tituloPosgrado JSON malformado → estadoDocente JSON_INVALIDO', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', 'no-es-json')] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].estadoDocente).toBe('JSON_INVALIDO');
    expect(r.resumenEstados.jsonInvalido).toBe(1);
  });

  // T05
  it('T05: tituloPosgrado "{}" (no-array) → estadoDocente ESTRUCTURA_INVALIDA', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', '{}')] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].estadoDocente).toBe('ESTRUCTURA_INVALIDA');
    expect(r.resumenEstados.estructuraInvalida).toBe(1);
  });

  // ── T06-T08: clasificación por tipo canónico ──────────────────────────────────

  // T06
  it('T06: tipo="DOCTORADO" (canónico) → RECONOCIDO, nivel DOCTORADO, estado CLASIFICADO_DOCTORADO', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple('DOCTORADO', CAT_D_ID))] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_DOCTORADO');
    expect(r.docentes[0].maxNivelReconocido).toBe('DOCTORADO');
    expect(r.docentes[0].titulosAnalizados[0].estadoTitulo).toBe('RECONOCIDO');
    expect(r.docentes[0].titulosAnalizados[0].nivelReconocido).toBe('DOCTORADO');
    expect(r.resultadoFuncional.doctorado).toBe(1);
  });

  // T07
  it('T07: tipo="MAESTRIA" (canónico) → CLASIFICADO_MAESTRIA', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple('MAESTRIA', CAT_M_ID))] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_MAESTRIA');
    expect(r.resultadoFuncional.maestria).toBe(1);
  });

  // T08
  it('T08: tipo="ESPECIALIZACION" (canónico) → CLASIFICADO_ESPECIALIZACION', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple('ESPECIALIZACION', CAT_E_ID))] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_ESPECIALIZACION');
    expect(r.resultadoFuncional.especializacion).toBe(1);
  });

  // ── T09-T10: normalización de tildes (caso producción) ────────────────────────

  // T09
  it('T09: tipo="MAESTRÍA" (con tilde) → normaliza a MAESTRIA → CLASIFICADO_MAESTRIA', async () => {
    const svc = buildService(makePrisma({
      catalogo: CATALOGO_RENDER,
      docenteIds: ['d1'],
      docentes: [makeDocente('d1', tituloSimple('MAESTRÍA', CAT_M_ID))],
    }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    const titulo = r.docentes[0].titulosAnalizados[0];
    expect(titulo.tipo).toBe('MAESTRÍA');
    expect(titulo.tipoNormalizado).toBe('MAESTRIA');
    expect(titulo.estadoTitulo).toBe('RECONOCIDO');
    expect(titulo.nivelReconocido).toBe('MAESTRIA');
    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_MAESTRIA');
  });

  // T10
  it('T10: tipo="ESPECIALIZACIÓN" (con tilde) → normaliza a ESPECIALIZACION → CLASIFICADO_ESPECIALIZACION', async () => {
    const svc = buildService(makePrisma({
      catalogo: CATALOGO_RENDER,
      docenteIds: ['d1'],
      docentes: [makeDocente('d1', tituloSimple('ESPECIALIZACIÓN', CAT_E_ID))],
    }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].tipoNormalizado).toBe('ESPECIALIZACION');
    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_ESPECIALIZACION');
  });

  // ── T11-T13: tipos problemáticos → SIN_NIVEL_RECONOCIDO ──────────────────────

  // T11
  it('T11: tipo="" → estadoTitulo TIPO_VACIO → docente SIN_NIVEL_RECONOCIDO', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple(''))] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].estadoTitulo).toBe('TIPO_VACIO');
    expect(r.docentes[0].estadoDocente).toBe('SIN_NIVEL_RECONOCIDO');
    expect(r.resumenEstados.sinNivelReconocido).toBe(1);
  });

  // T12
  it('T12: item sin campo tipo → estadoTitulo TIPO_AUSENTE → docente SIN_NIVEL_RECONOCIDO', async () => {
    const sinTipo = tituloJson([{ id: 'p1', denominacion: 'Sin tipo', tipoId: CAT_M_ID, anio: '2020', institucion: 'UBA' }]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', sinTipo)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].estadoTitulo).toBe('TIPO_AUSENTE');
    expect(r.docentes[0].estadoDocente).toBe('SIN_NIVEL_RECONOCIDO');
  });

  // T13
  it('T13: tipo="LICENCIATURA" → estadoTitulo TIPO_NO_RECONOCIDO → SIN_NIVEL_RECONOCIDO', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple('LICENCIATURA'))] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].estadoTitulo).toBe('TIPO_NO_RECONOCIDO');
    expect(r.docentes[0].estadoDocente).toBe('SIN_NIVEL_RECONOCIDO');
  });

  // ── T14-T15: máximo nivel con múltiples títulos ───────────────────────────────

  // T14
  it('T14: DOCTORADO + MAESTRIA → maxNivelReconocido = DOCTORADO', async () => {
    const titulosJson = tituloJson([
      { id: 'p1', denominacion: 'Doc UBA', tipo: 'DOCTORADO', tipoId: CAT_D_ID, anio: '2018', institucion: 'UBA' },
      { id: 'p2', denominacion: 'Maes UBA', tipo: 'MAESTRIA', tipoId: CAT_M_ID, anio: '2015', institucion: 'UBA' },
    ]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', titulosJson)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].maxNivelReconocido).toBe('DOCTORADO');
    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_DOCTORADO');
    expect(r.resultadoFuncional.doctorado).toBe(1);
    expect(r.resultadoFuncional.maestria).toBe(0);
  });

  // T15
  it('T15: ESPECIALIZACION + MAESTRIA → maxNivelReconocido = MAESTRIA', async () => {
    const titulosJson = tituloJson([
      { id: 'p1', denominacion: 'Esp UBA', tipo: 'ESPECIALIZACION', tipoId: CAT_E_ID, anio: '2016', institucion: 'UBA' },
      { id: 'p2', denominacion: 'Maes UBA', tipo: 'MAESTRIA', tipoId: CAT_M_ID, anio: '2018', institucion: 'UBA' },
    ]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', titulosJson)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].maxNivelReconocido).toBe('MAESTRIA');
    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_MAESTRIA');
  });

  // ── T16-T17: versionBackend ───────────────────────────────────────────────────

  // T16
  it('T16: RENDER_GIT_COMMIT definido → commit = valor del env, fuente RENDER_GIT_COMMIT', async () => {
    const original = process.env['RENDER_GIT_COMMIT'];
    process.env['RENDER_GIT_COMMIT'] = 'abc123def456';
    try {
      const svc = buildService(makePrisma({}));
      const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);
      expect(r.versionBackend.commit).toBe('abc123def456');
      expect(r.versionBackend.fuente).toBe('RENDER_GIT_COMMIT');
    } finally {
      if (original === undefined) delete process.env['RENDER_GIT_COMMIT'];
      else process.env['RENDER_GIT_COMMIT'] = original;
    }
  });

  // T17
  it('T17: RENDER_GIT_COMMIT ausente → commit null, fuente NO_DISPONIBLE', async () => {
    const original = process.env['RENDER_GIT_COMMIT'];
    delete process.env['RENDER_GIT_COMMIT'];
    try {
      const svc = buildService(makePrisma({}));
      const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);
      expect(r.versionBackend.commit).toBeNull();
      expect(r.versionBackend.fuente).toBe('NO_DISPONIBLE');
    } finally {
      if (original !== undefined) process.env['RENDER_GIT_COMMIT'] = original;
    }
  });

  // ── T18-T19: conteos agregados ────────────────────────────────────────────────

  // T18
  it('T18: resultadoFuncional.conPosgrado = D + M + E', async () => {
    const docentes = [
      makeDocente('d1', tituloSimple('DOCTORADO', CAT_D_ID)),
      makeDocente('d2', tituloSimple('MAESTRIA', CAT_M_ID)),
      makeDocente('d3', tituloSimple('ESPECIALIZACION', CAT_E_ID)),
      makeDocente('d4', null),
    ];
    const svc = buildService(makePrisma({ docenteIds: ['d1', 'd2', 'd3', 'd4'], docentes }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.resultadoFuncional.doctorado).toBe(1);
    expect(r.resultadoFuncional.maestria).toBe(1);
    expect(r.resultadoFuncional.especializacion).toBe(1);
    expect(r.resultadoFuncional.conPosgrado).toBe(3);
  });

  // T19
  it('T19: resumenEstados.clasificados = D+M+E; sinTituloPosgrado correcto', async () => {
    const docentes = [
      makeDocente('d1', tituloSimple('DOCTORADO', CAT_D_ID)),
      makeDocente('d2', null),
      makeDocente('d3', null),
    ];
    const svc = buildService(makePrisma({ docenteIds: ['d1', 'd2', 'd3'], docentes }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.resumenEstados.clasificados).toBe(1);
    expect(r.resumenEstados.sinTituloPosgrado).toBe(2);
  });

  // ── T20-T22: resolución de catálogo por tipoId ────────────────────────────────

  // T20
  it('T20: tipo="MAESTRIA" pero tipoId apunta a DOCTORADO → conflicto=true', async () => {
    // tipo normalizado = MAESTRIA, tipoId → catálogo DOCTORADO → niveles distintos
    const titulosJson = tituloJson([{ id: 'p1', denominacion: 'Maes', tipo: 'MAESTRIA', tipoId: CAT_D_ID, anio: '2020', institucion: 'UBA' }]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', titulosJson)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].conflicto).toBe(true);
    expect(r.docentes[0].titulosAnalizados[0].nivelReconocido).toBe('MAESTRIA');
    expect(r.docentes[0].titulosAnalizados[0].catalogoNombre).toBe('DOCTORADO');
  });

  // T21
  it('T21: tipoId no encontrado en catálogo → catalogoNombre null, conflicto false', async () => {
    const titulosJson = tituloJson([{ id: 'p1', denominacion: 'Doc', tipo: 'DOCTORADO', tipoId: 'uuid-inexistente', anio: '2020', institucion: 'UBA' }]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', titulosJson)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].catalogoNombre).toBeNull();
    expect(r.docentes[0].titulosAnalizados[0].conflicto).toBe(false);
  });

  // T22
  it('T22: tipoId válido en catálogo → catalogoNombre = nombre del catálogo', async () => {
    const titulosJson = tituloJson([{ id: 'p1', denominacion: 'Maes', tipo: 'MAESTRIA', tipoId: CAT_M_ID, anio: '2020', institucion: 'UBA' }]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', titulosJson)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].catalogoNombre).toBe('MAESTRIA');
    expect(r.docentes[0].titulosAnalizados[0].conflicto).toBe(false);
  });

  // ── T23: tipo=null explícito ──────────────────────────────────────────────────

  // T23
  it('T23: tipo=null explícito en item → estadoTitulo TIPO_AUSENTE', async () => {
    const titulosJson = tituloJson([{ id: 'p1', denominacion: 'Sin tipo', tipo: null, tipoId: CAT_M_ID, anio: '2020', institucion: 'UBA' }]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', titulosJson)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].estadoTitulo).toBe('TIPO_AUSENTE');
    expect(r.docentes[0].titulosAnalizados[0].tipo).toBeNull();
  });

  // ── T24: múltiples docentes, conteo resumenEstados ────────────────────────────

  // T24
  it('T24: D=1, M=1, sinTitulo=1, jsonInvalido=1 → resumenEstados correcto', async () => {
    const docentes = [
      makeDocente('d1', tituloSimple('DOCTORADO', CAT_D_ID)),
      makeDocente('d2', tituloSimple('MAESTRIA', CAT_M_ID)),
      makeDocente('d3', null),
      makeDocente('d4', 'json-roto'),
    ];
    const svc = buildService(makePrisma({ docenteIds: ['d1', 'd2', 'd3', 'd4'], docentes }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.resumenEstados.clasificados).toBe(2);
    expect(r.resumenEstados.sinTituloPosgrado).toBe(1);
    expect(r.resumenEstados.jsonInvalido).toBe(1);
    expect(r.resumenEstados.sinNivelReconocido).toBe(0);
    expect(r.totalDocentesElegibles).toBe(4);
  });

  // ── T25: item no-objeto en array ──────────────────────────────────────────────

  // T25
  it('T25: item numérico en array → estadoTitulo TIPO_AUSENTE, no lanza error', async () => {
    const titulosJson = tituloJson([42, { id: 'p2', denominacion: 'Doc', tipo: 'DOCTORADO', tipoId: CAT_D_ID, anio: '2020', institucion: 'UBA' }]);
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', titulosJson)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, ROL);

    expect(r.docentes[0].titulosAnalizados[0].estadoTitulo).toBe('TIPO_AUSENTE');
    expect(r.docentes[0].titulosAnalizados[1].estadoTitulo).toBe('RECONOCIDO');
    expect(r.docentes[0].estadoDocente).toBe('CLASIFICADO_DOCTORADO');
  });

  // ── T26-T29: autorización y scope ─────────────────────────────────────────

  // T26
  it('T26: rol DOCENTE → ForbiddenException (rol sin acceso a MOD-AUT)', async () => {
    const svc = buildService(makePrisma({}));
    await expect(svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'DOCENTE')).rejects.toThrow(ForbiddenException);
  });

  // T27
  it('T27: rol ADMINISTRATIVO → ForbiddenException', async () => {
    const svc = buildService(makePrisma({}));
    await expect(svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRATIVO')).rejects.toThrow(ForbiddenException);
  });

  // T28
  it('T28: rol ADMINISTRADOR_SISTEMA con scope → procede sin error', async () => {
    const svc = buildService(makePrisma({}));
    await expect(svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA')).resolves.toBeDefined();
  });

  // T29
  it('T29: carrera fuera del scope del usuario → ForbiddenException', async () => {
    const svc = buildService(makePrisma({}), makeScope(false));
    await expect(svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'DIRECTOR_CARRERA')).rejects.toThrow(ForbiddenException);
  });

  // ── T30: carreraId inexistente → NotFoundException ────────────────────────

  // T30
  it('T30: carreraId inexistente → NotFoundException', async () => {
    const svc = buildService(makePrisma({ carreraExiste: false }));
    await expect(svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA')).rejects.toThrow(NotFoundException);
  });

  // ── T31-T34: filtros del universo ─────────────────────────────────────────

  // T31
  it('T31: query de vinculaciones incluye docente.activo=true', async () => {
    const prisma = makePrisma({});
    const svc = buildService(prisma);
    await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    const args = prisma.vinculacionCatedra.findMany.mock.calls[0][0];
    expect(args.where.docente.activo).toBe(true);
  });

  // T32
  it('T32: query de vinculaciones incluye estado=APROBADA', async () => {
    const prisma = makePrisma({});
    const svc = buildService(prisma);
    await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    const args = prisma.vinculacionCatedra.findMany.mock.calls[0][0];
    expect(args.where.estado).toBe('APROBADA');
  });

  // T33
  it('T33: query de vinculaciones filtra por carreraId exacto', async () => {
    const prisma = makePrisma({});
    const svc = buildService(prisma);
    await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    const args = prisma.vinculacionCatedra.findMany.mock.calls[0][0];
    expect(args.where.carreraId).toBe(CAR_ID);
  });

  // T34
  it('T34: query de vinculaciones usa distinct docenteId', async () => {
    const prisma = makePrisma({});
    const svc = buildService(prisma);
    await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    const args = prisma.vinculacionCatedra.findMany.mock.calls[0][0];
    expect(args.distinct).toContain('docenteId');
  });

  // ── T35: conciliación individual y agregada ───────────────────────────────

  // T35
  it('T35: resultadoFuncional coincide con suma individual; consistencia.divergencia=false', async () => {
    const docentes = [
      makeDocente('d1', tituloSimple('DOCTORADO', CAT_D_ID)),
      makeDocente('d2', tituloSimple('MAESTRIA', CAT_M_ID)),
      makeDocente('d3', null),
    ];
    const svc = buildService(makePrisma({ docenteIds: ['d1', 'd2', 'd3'], docentes }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');

    const { doctorado, maestria, especializacion, conPosgrado } = r.resultadoFuncional;
    expect(doctorado + maestria + especializacion).toBe(conPosgrado);
    expect(r.resumenEstados.clasificados).toBe(conPosgrado);
    expect(r.consistencia.verificada).toBe(true);
    expect(r.consistencia.divergencia).toBe(false);
  });

  // ── T36: ausencia de información personal innecesaria ─────────────────────

  // T36
  it('T36: respuesta no expone correo, DNI ni contraseña', async () => {
    const d = { ...makeDocente('d1', null), correoElectronico: 'x@y.com', contrasena: 'secret' };
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [d] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    const json = JSON.stringify(r);
    expect(json).not.toContain('x@y.com');
    expect(json).not.toContain('secret');
  });

  // ── T37: consulta única del catálogo ─────────────────────────────────────

  // T37
  it('T37: tipoPosgrado.findMany se invoca exactamente una vez', async () => {
    const prisma = makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple('DOCTORADO'))] });
    const svc = buildService(prisma);
    await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    expect(prisma.tipoPosgrado.findMany).toHaveBeenCalledTimes(1);
  });

  // ── T38: conservación del resultado funcional ─────────────────────────────

  // T38
  it('T38: resultadoFuncional reconoce títulos con tilde (clasificador real)', async () => {
    const docentes = [
      makeDocente('d1', tituloSimple('MAESTRÍA', CAT_M_ID)),
      makeDocente('d2', tituloSimple('ESPECIALIZACIÓN', CAT_E_ID)),
    ];
    const svc = buildService(makePrisma({ catalogo: CATALOGO_RENDER, docenteIds: ['d1', 'd2'], docentes }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');

    expect(r.resultadoFuncional.maestria).toBe(1);
    expect(r.resultadoFuncional.especializacion).toBe(1);
    expect(r.resultadoFuncional.conPosgrado).toBe(2);
    expect(r.consistencia.divergencia).toBe(false);
  });

  // ── T39-T40: propagación de errores DB ───────────────────────────────────

  // T39
  it('T39: error en docente.findMany se propaga; no devuelve resultado ficticio', async () => {
    const prisma = makePrisma({});
    prisma.docente.findMany.mockRejectedValue(new Error('DB timeout'));
    const svc = buildService(prisma);
    await expect(svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA')).rejects.toThrow('DB timeout');
  });

  // T40
  it('T40: error en tipoPosgrado.findMany se propaga antes de clasificar', async () => {
    const prisma = makePrisma({});
    prisma.tipoPosgrado.findMany.mockRejectedValue(new Error('Catalog unavailable'));
    const svc = buildService(prisma);
    await expect(svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA')).rejects.toThrow('Catalog unavailable');
  });

  // ── T41-T43: minimización de datos — ausencia de campos PII ──────────────

  // T41
  it('T41: respuesta no expone nombre ni apellido del docente', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple('DOCTORADO', CAT_D_ID))] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    expect(r.docentes[0]).not.toHaveProperty('nombre');
    expect(r.docentes[0]).not.toHaveProperty('apellido');
  });

  // T42
  it('T42: respuesta no expone denominacion del título', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', tituloSimple('DOCTORADO', CAT_D_ID))] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    expect(r.docentes[0].titulosAnalizados[0]).not.toHaveProperty('denominacion');
  });

  // T43
  it('T43: docente SIN_TITULOPOSGRADO no expone nombre ni apellido', async () => {
    const svc = buildService(makePrisma({ docenteIds: ['d1'], docentes: [makeDocente('d1', null)] }));
    const r = await svc.diagnosticarPosgrado(CAR_ID, USR_ID, 'ADMINISTRADOR_SISTEMA');
    expect(r.docentes[0]).not.toHaveProperty('nombre');
    expect(r.docentes[0]).not.toHaveProperty('apellido');
  });

});
