import { BadRequestException } from '@nestjs/common';
import { EstadoCalculo } from '../types/estado-calculo.types';
import type { DocenteFichaAut } from '../consultas-academicas/consultas-academicas.types';
import type { ContextoEvaluacion } from './indicadores.types';
import { R12EvaluadorService } from './r12.evaluador';
import {
  evaluarDatosPersonales,
  evaluarFormacion,
  evaluarAreaDesempeno,
} from '../../docentes/completitud-ficha';

// ── Constantes ───────────────────────────────────────────────────────────────

const USR    = 'usr-01';
const CAR_ID = 'car-01';
const FAC_ID = 'fac-01';
const FECHA  = new Date('2026-10-14');
const ADMIN  = 'ADMINISTRADOR_SISTEMA';

const TITULO_COMPLETO = JSON.stringify([{
  denominacion: 'Ing. Sistemas',
  anio: '2010',
  pais: 'ARGENTINA',
  institucion: 'UBA',
}]);

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeContexto(overrides: Partial<ContextoEvaluacion> = {}): ContextoEvaluacion {
  return {
    usuarioId: USR,
    rolNombre: ADMIN,
    carreraId: CAR_ID,
    fechaEvaluacion: FECHA,
    ...overrides,
  };
}

/** Docente con ficha 100 % completa tras MOD-AUT-R12-02-B. */
function makeDocente(id: string, overrides: Partial<DocenteFichaAut> = {}): DocenteFichaAut {
  return {
    docenteId: id,
    nombre: `Nombre-${id}`,
    apellido: `Apellido-${id}`,
    activo: true,
    tituloGrado: TITULO_COMPLETO,
    areaDisciplinarId: 'area-01',
    subareaId: 'subarea-01',
    fechaNacimiento: new Date('1985-03-15'),
    sexo: 'M',
    cuit: '20123456789',
    tipoDocumento: 'DNI',
    ...overrides,
  };
}

function makeSvc(
  docentes: DocenteFichaAut[],
  alcanceFacultad = true,
  multiFacultadDocentes: string[] = [],
) {
  const consultas = {
    obtenerDocentesParaR12: jest.fn().mockResolvedValue({
      docentes,
      facultadId: FAC_ID,
      alcanceFacultad,
      docentesMultiFacultad: new Set(multiFacultadDocentes),
    }),
  };
  return { svc: new R12EvaluadorService(consultas as any), consultas };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('R12EvaluadorService', () => {

  // ── Bloque A — Validación de entrada ─────────────────────────────────────

  it('T01: lanza BadRequestException si falta carreraId', async () => {
    const { svc } = makeSvc([]);
    await expect(
      svc.evaluar(makeContexto({ carreraId: undefined })),
    ).rejects.toThrow(BadRequestException);
  });

  it('T02: NO_APLICA cuando no hay docentes con APROBADAS en el alcance', async () => {
    const { svc } = makeSvc([]);
    const res = await svc.evaluar(makeContexto());

    expect(res.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
    expect(res.valor?.totalDocentes).toBe(0);
    expect(res.datosFaltantes).toHaveLength(0);
  });

  // ── Bloque B — Ficha completa ─────────────────────────────────────────────

  it('T03: CALCULADO y 0 incompletos cuando todos los docentes tienen ficha completa', async () => {
    const { svc } = makeSvc([makeDocente('d01'), makeDocente('d02')]);
    const res = await svc.evaluar(makeContexto());

    expect(res.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
    expect(res.valor?.totalDocentes).toBe(2);
    expect(res.valor?.totalIncompletos).toBe(0);
    expect(res.valor?.incompletos).toHaveLength(0);
  });

  // ── Bloque C — C1: datos personales individuales ──────────────────────────

  it('T04: faltante sexo cuando sexo es null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { sexo: null })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('sexo');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('fechaNacimiento');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('cuit');
  });

  it('T05: faltante sexo cuando sexo es string de espacios', async () => {
    const { svc } = makeSvc([makeDocente('d01', { sexo: '   ' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('sexo');
  });

  it('T06: faltante fechaNacimiento cuando fechaNacimiento es null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { fechaNacimiento: null })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('fechaNacimiento');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('sexo');
  });

  it('T07: faltante cuit cuando cuit es null y tipoDocumento=DNI', async () => {
    const { svc } = makeSvc([makeDocente('d01', { cuit: null, tipoDocumento: 'DNI' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('cuit');
  });

  it('T08: faltante cuit cuando cuit es string vacío y tipoDocumento=DNI', async () => {
    const { svc } = makeSvc([makeDocente('d01', { cuit: '  ', tipoDocumento: 'DNI' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('cuit');
  });

  it('T09: NO faltante cuit cuando tipoDocumento=PASAPORTE aunque cuit sea null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { cuit: null, tipoDocumento: 'PASAPORTE' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(0);
    expect(res.valor?.incompletos).toHaveLength(0);
  });

  // ── Bloque D — C2: formación grado ───────────────────────────────────────

  it('T10: faltante formacionGrado cuando tituloGrado es null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: null })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('formacionGrado');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('tituloGradoDenominacion');
  });

  it('T11: faltante formacionGrado cuando tituloGrado es string vacío', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: '   ' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('formacionGrado');
  });

  it('T12: faltante formacionGrado cuando tituloGrado no es JSON válido (texto plano)', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: 'Licenciado en Sistemas' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('formacionGrado');
  });

  it('T13: faltante formacionGrado cuando tituloGrado es JSON array vacío', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: '[]' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('formacionGrado');
  });

  it('T14: faltante tituloGradoDenominacion cuando denominacion es vacía', async () => {
    const titulo = JSON.stringify([{ denominacion: '', anio: '2010', pais: 'ARGENTINA', institucion: 'UBA' }]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulo })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('tituloGradoDenominacion');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('tituloGradoAnio');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('tituloGradoPais');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('tituloGradoInstitucion');
  });

  it('T15: faltante tituloGradoAnio cuando anio es vacío', async () => {
    const titulo = JSON.stringify([{ denominacion: 'Lic.', anio: '', pais: 'ARGENTINA', institucion: 'UBA' }]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulo })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('tituloGradoAnio');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('tituloGradoDenominacion');
  });

  it('T16: faltante tituloGradoPais cuando pais es vacío', async () => {
    const titulo = JSON.stringify([{ denominacion: 'Lic.', anio: '2010', pais: '', institucion: 'UBA' }]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulo })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('tituloGradoPais');
  });

  it('T17: faltante tituloGradoInstitucion cuando institucion es vacía', async () => {
    const titulo = JSON.stringify([{ denominacion: 'Lic.', anio: '2010', pais: 'ARGENTINA', institucion: '' }]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulo })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('tituloGradoInstitucion');
  });

  it('T18: reporta los cuatro subcampos cuando todos están ausentes en el primer título', async () => {
    const titulo = JSON.stringify([{ denominacion: '', anio: '', pais: '', institucion: '' }]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulo })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('tituloGradoDenominacion');
    expect(faltantes).toContain('tituloGradoAnio');
    expect(faltantes).toContain('tituloGradoPais');
    expect(faltantes).toContain('tituloGradoInstitucion');
    expect(faltantes).not.toContain('formacionGrado');
  });

  it('T19: NO faltante C2 cuando existe al menos un título completo (múltiples títulos)', async () => {
    const titulos = JSON.stringify([
      { denominacion: '', anio: '', pais: '', institucion: '' },
      { denominacion: 'Ing. Sistemas', anio: '2010', pais: 'ARGENTINA', institucion: 'UBA' },
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(0);
  });

  it('T20: empate de faltantes entre títulos → selecciona el de menor índice (D08)', async () => {
    const titulos = JSON.stringify([
      { denominacion: '', anio: '2010', pais: 'ARGENTINA', institucion: 'UBA' },
      { denominacion: 'Lic.', anio: '', pais: 'ARGENTINA', institucion: 'UBA' },
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('tituloGradoDenominacion');
    expect(faltantes).not.toContain('tituloGradoAnio');
  });

  it('T21: faltante formacionGrado cuando el primer elemento del array es null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: '[null]' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('formacionGrado');
  });

  it('T22: faltante formacionGrado cuando el primer elemento no es objeto (es número)', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: '[42]' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('formacionGrado');
  });

  // ── Bloque E — C3: área disciplinar individual ────────────────────────────

  it('T23: faltante areaDisciplinar cuando areaDisciplinarId es null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { areaDisciplinarId: null })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('areaDisciplinar');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('subarea');
  });

  it('T24: faltante subarea cuando subareaId es null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { subareaId: null })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).toContain('subarea');
    expect(res.valor?.incompletos[0].faltantes).not.toContain('areaDisciplinar');
  });

  it('T25: faltantes areaDisciplinar y subarea cuando ambos son null', async () => {
    const { svc } = makeSvc([makeDocente('d01', { areaDisciplinarId: null, subareaId: null })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('areaDisciplinar');
    expect(faltantes).toContain('subarea');
  });

  // ── Bloque F — Comportamiento multicampo ─────────────────────────────────

  it('T26: acumula faltantes de C1, C2 y C3 en el mismo docente', async () => {
    const { svc } = makeSvc([
      makeDocente('d01', {
        sexo: null,
        tituloGrado: null,
        areaDisciplinarId: null,
        subareaId: null,
      }),
    ]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('sexo');
    expect(faltantes).toContain('formacionGrado');
    expect(faltantes).toContain('areaDisciplinar');
    expect(faltantes).toContain('subarea');
  });

  it('T27: "docencia" no incluido en faltantes (delegado a R-04)', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: null })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].faltantes).not.toContain('docencia');
  });

  it('T28: ordena incompletos alfabéticamente por nombre completo', async () => {
    const { svc } = makeSvc([
      makeDocente('d02', { tituloGrado: null, nombre: 'Zara', apellido: 'López' }),
      makeDocente('d01', { tituloGrado: null, nombre: 'Ana', apellido: 'García' }),
    ]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].nombre).toBe('Ana García');
    expect(res.valor?.incompletos[1].nombre).toBe('Zara López');
  });

  // ── Bloque G — Alcance y cross-facultad ───────────────────────────────────

  it('T29: PARCIAL cuando alcanceFacultad = false (DIRECTOR_CARRERA)', async () => {
    const { svc } = makeSvc([makeDocente('d01')], false);
    const res = await svc.evaluar(makeContexto({ rolNombre: 'DIRECTOR_CARRERA' }));

    expect(res.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
    const dp = res.datosFaltantes.find((d) => d.campo === 'vinculacionesOtrasCarreras');
    expect(dp).toBeDefined();
  });

  it('T30: PARCIAL con noDeterminables cuando hay docentes cross-facultad', async () => {
    const { svc } = makeSvc(
      [makeDocente('d01'), makeDocente('d02')],
      true,
      ['d01'],
    );
    const res = await svc.evaluar(makeContexto());

    expect(res.estadoCalculo).toBe(EstadoCalculo.PARCIAL);
    expect(res.valor?.totalNoDeterminables).toBe(1);
    expect(res.valor?.noDeterminables[0].docenteId).toBe('d01');
    expect(res.valor?.noDeterminables[0].causa).toBe('CROSS_FACULTAD');
    const dp = res.datosFaltantes.find((d) => d.campo === 'vinculacionesOtrasFacultades');
    expect(dp).toBeDefined();
  });

  it('T31: excluye docentes cross-facultad del conteo de incompletos', async () => {
    const docenteCross = makeDocente('d-cross', { tituloGrado: null });
    const docenteOk = makeDocente('d-ok');
    const { svc } = makeSvc([docenteCross, docenteOk], true, ['d-cross']);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(0);
    expect(res.valor?.totalNoDeterminables).toBe(1);
  });

  // ── Bloque H — DatosFaltantes y estado ───────────────────────────────────

  it('T32: incluye datosFaltantes estructurales (DP-01, DP-02, DP-cargo) cuando hay docentes', async () => {
    const { svc } = makeSvc([makeDocente('d01')]);
    const res = await svc.evaluar(makeContexto());

    const campos = res.datosFaltantes.map((d) => d.campo);
    expect(campos).toContain('personales');
    expect(campos).toContain('docencia');
    expect(campos).toContain('cargoVigente');
  });

  it('T33: no incluye datosFaltantes estructurales en NO_APLICA', async () => {
    const { svc } = makeSvc([]);
    const res = await svc.evaluar(makeContexto());

    expect(res.datosFaltantes).toHaveLength(0);
  });

  it('T34: delega la llamada a consultas.obtenerDocentesParaR12 con los parámetros correctos', async () => {
    const { svc, consultas } = makeSvc([makeDocente('d01')]);
    await svc.evaluar(makeContexto());

    expect(consultas.obtenerDocentesParaR12).toHaveBeenCalledWith(CAR_ID, USR, ADMIN);
  });

  // ── Bloque I — Casos adicionales ─────────────────────────────────────────

  it('T35: tipoDocumento en minúsculas "pasaporte" exime del CUIT (case-insensitive)', async () => {
    const { svc } = makeSvc([makeDocente('d01', { cuit: null, tipoDocumento: 'pasaporte' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(0);
  });

  it('T36: NO faltante C2 cuando el segundo título es completo aunque el primero sea incompleto', async () => {
    const titulos = JSON.stringify([
      { denominacion: '', anio: '', pais: '', institucion: '' },
      { denominacion: 'Dr.', anio: '2015', pais: 'ARGENTINA', institucion: 'UBA' },
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(0);
  });

  it('T37: totalDocentes incluye los docentes completos además de los incompletos', async () => {
    const { svc } = makeSvc([
      makeDocente('d01', { tituloGrado: null }),
      makeDocente('d02'),
      makeDocente('d03'),
    ]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalDocentes).toBe(3);
    expect(res.valor?.totalIncompletos).toBe(1);
  });

  it('T38: totalNoDeterminables refleja exactamente los docentes cross-facultad', async () => {
    const { svc } = makeSvc(
      [makeDocente('d01'), makeDocente('d02'), makeDocente('d03')],
      true,
      ['d01', 'd02'],
    );
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalNoDeterminables).toBe(2);
    expect(res.valor?.totalDocentes).toBe(3);
  });

  it('T39: nombre del docente en incompletos es "nombre apellido"', async () => {
    const { svc } = makeSvc([
      makeDocente('d01', { nombre: 'Juan', apellido: 'Pérez', tituloGrado: null }),
    ]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.incompletos[0].nombre).toBe('Juan Pérez');
  });

  it('T40: múltiples docentes mezcla incompletos y completos procesados correctamente', async () => {
    const { svc } = makeSvc([
      makeDocente('d01'),
      makeDocente('d02', { sexo: null }),
      makeDocente('d03'),
      makeDocente('d04', { areaDisciplinarId: null }),
    ]);
    const res = await svc.evaluar(makeContexto());

    expect(res.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
    expect(res.valor?.totalDocentes).toBe(4);
    expect(res.valor?.totalIncompletos).toBe(2);
    const ids = res.valor!.incompletos.map((i) => i.docenteId);
    expect(ids).toContain('d02');
    expect(ids).toContain('d04');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// R12-02-D — Bloque 1: selección del título menos incompleto (D06-D13)
// ════════════════════════════════════════════════════════════════════════════

describe('R12EvaluadorService — D06-D13: selección del título menos incompleto', () => {

  it('D06: segundo título con 1 faltante y primero con 3 → se reportan los del segundo', async () => {
    const titulos = JSON.stringify([
      { denominacion: '', anio: '', pais: '', institucion: 'UTN' },        // 3 faltantes
      { denominacion: 'Ing.', anio: '2020', pais: 'ARGENTINA', institucion: '' }, // 1 faltante
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('tituloGradoInstitucion');
    expect(faltantes).not.toContain('tituloGradoDenominacion');
    expect(faltantes).not.toContain('tituloGradoAnio');
    expect(faltantes).not.toContain('tituloGradoPais');
    expect(faltantes).toHaveLength(1);
  });

  it('D07: primer título con 1 faltante y segundo con 3 → se reportan los del primero', async () => {
    const titulos = JSON.stringify([
      { denominacion: 'Lic.', anio: '2015', pais: 'ARGENTINA', institucion: '' }, // 1 faltante
      { denominacion: '', anio: '', pais: '', institucion: 'UBA' },               // 3 faltantes
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('tituloGradoInstitucion');
    expect(faltantes).toHaveLength(1);
  });

  it('D08 (= T20 actualizado): empate en faltantes → se selecciona el de menor índice', async () => {
    // Ambos títulos tienen exactamente 1 faltante distinto; empate → índice 0
    const titulos = JSON.stringify([
      { denominacion: '', anio: '2010', pais: 'ARGENTINA', institucion: 'UBA' }, // falta denominacion
      { denominacion: 'Lic.', anio: '', pais: 'ARGENTINA', institucion: 'UBA' }, // falta anio
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('tituloGradoDenominacion');
    expect(faltantes).not.toContain('tituloGradoAnio');
    expect(faltantes).toHaveLength(1);
  });

  it('D09: primer elemento null y segundo con 1 faltante → se usa el segundo', async () => {
    const titulos = JSON.stringify([
      null,
      { denominacion: 'Dr.', anio: '2018', pais: 'ARGENTINA', institucion: '' },
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('tituloGradoInstitucion');
    expect(faltantes).not.toContain('formacionGrado');
    expect(faltantes).toHaveLength(1);
  });

  it('D10: primer elemento primitivo (número) y segundo válido → se usa el segundo', async () => {
    const titulos = JSON.stringify([
      42,
      { denominacion: 'Prof.', anio: '2019', pais: '', institucion: 'UBA' },
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('tituloGradoPais');
    expect(faltantes).not.toContain('formacionGrado');
    expect(faltantes).toHaveLength(1);
  });

  it('D11: todos los elementos inválidos (null y número) → retorna formacionGrado', async () => {
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: '[null, 42, "texto"]' })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor!.incompletos[0].faltantes).toContain('formacionGrado');
  });

  it('D12: al menos un título completo → sin faltantes C2 (refuerzo D12)', async () => {
    const titulos = JSON.stringify([
      { denominacion: '', anio: '', pais: '', institucion: '' },
      { denominacion: 'Ing.', anio: '2001', pais: 'ARGENTINA', institucion: 'UTN' },
      { denominacion: '', anio: '', pais: '', institucion: '' },
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(0);
  });

  it('D13: faltantes corresponden a un único título; no se combinan de distintos', async () => {
    // Título 0: falta denominacion. Título 1: falta institucion.
    // Ambos tienen 1 faltante. Empate → se usa título 0. Resultado: solo tituloGradoDenominacion.
    const titulos = JSON.stringify([
      { denominacion: '', anio: '2010', pais: 'ARGENTINA', institucion: 'UBA' },
      { denominacion: 'Dr.', anio: '2015', pais: 'ARGENTINA', institucion: '' },
    ]);
    const { svc } = makeSvc([makeDocente('d01', { tituloGrado: titulos })]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    // Solo el campo del título 0, no una mezcla de los dos
    expect(faltantes).toContain('tituloGradoDenominacion');
    expect(faltantes).not.toContain('tituloGradoInstitucion');
    expect(faltantes).toHaveLength(1);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// R12-02-D — Bloque 2: equivalencia directa C1/C2/C3 con completitud-ficha.ts (D14-D16)
// ════════════════════════════════════════════════════════════════════════════

describe('R12EvaluadorService — D14: equivalencia directa C1', () => {

  async function c1FaltantesDeDocente(overrides: Partial<DocenteFichaAut>): Promise<string[]> {
    const docente = makeDocente('d-eq', overrides);
    const { svc } = makeSvc([docente]);
    const res = await svc.evaluar(makeContexto());
    const faltantes = res.valor?.incompletos[0]?.faltantes ?? [];
    return faltantes.filter(f => f === 'sexo' || f === 'fechaNacimiento' || f === 'cuit');
  }

  it('D14a: C1 completo → evaluarDatosPersonales=true ↔ sin faltantes C1', async () => {
    const docente = makeDocente('d-eq');
    const fichaInput = { sexo: docente.sexo, fechaNacimiento: docente.fechaNacimiento, cuit: docente.cuit, tipoDocumento: docente.tipoDocumento };
    expect(evaluarDatosPersonales(fichaInput)).toBe(true);
    expect(await c1FaltantesDeDocente({})).toHaveLength(0);
  });

  it('D14b: sexo null → evaluarDatosPersonales=false ↔ faltantes C1 no vacíos', async () => {
    const fichaInput = { sexo: null, fechaNacimiento: new Date('1985-01-01'), cuit: '20123456789', tipoDocumento: 'DNI' };
    expect(evaluarDatosPersonales(fichaInput)).toBe(false);
    expect(await c1FaltantesDeDocente({ sexo: null })).toContain('sexo');
  });

  it('D14c: sexo solo espacios → evaluarDatosPersonales=false ↔ r12 faltante sexo', async () => {
    const fichaInput = { sexo: '   ', fechaNacimiento: new Date(), cuit: '20123456789', tipoDocumento: 'DNI' };
    expect(evaluarDatosPersonales(fichaInput)).toBe(false);
    expect(await c1FaltantesDeDocente({ sexo: '   ' })).toContain('sexo');
  });

  it('D14d: fechaNacimiento null → evaluarDatosPersonales=false ↔ r12 faltante fechaNacimiento', async () => {
    const fichaInput = { sexo: 'M', fechaNacimiento: null, cuit: '20123456789', tipoDocumento: 'DNI' };
    expect(evaluarDatosPersonales(fichaInput)).toBe(false);
    expect(await c1FaltantesDeDocente({ fechaNacimiento: null })).toContain('fechaNacimiento');
  });

  it('D14e: cuit null con DNI → evaluarDatosPersonales=false ↔ r12 faltante cuit', async () => {
    const fichaInput = { sexo: 'M', fechaNacimiento: new Date(), cuit: null, tipoDocumento: 'DNI' };
    expect(evaluarDatosPersonales(fichaInput)).toBe(false);
    expect(await c1FaltantesDeDocente({ cuit: null, tipoDocumento: 'DNI' })).toContain('cuit');
  });

  it('D14f: cuit null con PASAPORTE → evaluarDatosPersonales=true ↔ r12 sin faltante cuit', async () => {
    const fichaInput = { sexo: 'M', fechaNacimiento: new Date(), cuit: null, tipoDocumento: 'PASAPORTE' };
    expect(evaluarDatosPersonales(fichaInput)).toBe(true);
    const c1 = await c1FaltantesDeDocente({ cuit: null, tipoDocumento: 'PASAPORTE' });
    expect(c1).not.toContain('cuit');
    expect(c1).toHaveLength(0);
  });

  it('D14g: cuit null con pasaporte minúsculas → evaluarDatosPersonales=true ↔ r12 sin faltante cuit', async () => {
    const fichaInput = { sexo: 'M', fechaNacimiento: new Date(), cuit: null, tipoDocumento: 'pasaporte' };
    expect(evaluarDatosPersonales(fichaInput)).toBe(true);
    const c1 = await c1FaltantesDeDocente({ cuit: null, tipoDocumento: 'pasaporte' });
    expect(c1).not.toContain('cuit');
  });

  it('D14h: cuit vacío con DNI → evaluarDatosPersonales=false ↔ r12 faltante cuit', async () => {
    const fichaInput = { sexo: 'M', fechaNacimiento: new Date(), cuit: '', tipoDocumento: 'DNI' };
    expect(evaluarDatosPersonales(fichaInput)).toBe(false);
    expect(await c1FaltantesDeDocente({ cuit: '', tipoDocumento: 'DNI' })).toContain('cuit');
  });
});

describe('R12EvaluadorService — D15: equivalencia directa C2', () => {

  async function c2FaltantesDeDocente(tituloGrado: string | null): Promise<string[]> {
    const { svc } = makeSvc([makeDocente('d-eq', { tituloGrado })]);
    const res = await svc.evaluar(makeContexto());
    const faltantes = res.valor?.incompletos[0]?.faltantes ?? [];
    const c2Keys = new Set(['formacionGrado','tituloGradoDenominacion','tituloGradoAnio','tituloGradoPais','tituloGradoInstitucion']);
    return faltantes.filter(f => c2Keys.has(f));
  }

  it('D15a: título null → evaluarFormacion=false ↔ r12 C2 no vacío', async () => {
    expect(evaluarFormacion(null)).toBe(false);
    expect(await c2FaltantesDeDocente(null)).toContain('formacionGrado');
  });

  it('D15b: título vacío → evaluarFormacion=false ↔ r12 C2 no vacío', async () => {
    expect(evaluarFormacion('')).toBe(false);
    expect(await c2FaltantesDeDocente('')).toContain('formacionGrado');
  });

  it('D15c: JSON inválido → evaluarFormacion=false ↔ r12 C2 no vacío', async () => {
    expect(evaluarFormacion('no-es-json')).toBe(false);
    expect(await c2FaltantesDeDocente('no-es-json')).toContain('formacionGrado');
  });

  it('D15d: array vacío → evaluarFormacion=false ↔ r12 C2 no vacío', async () => {
    expect(evaluarFormacion('[]')).toBe(false);
    expect(await c2FaltantesDeDocente('[]')).toContain('formacionGrado');
  });

  it('D15e: título con un subcampo faltante → evaluarFormacion=false ↔ r12 C2 no vacío', async () => {
    const t = JSON.stringify([{ denominacion: '', anio: '2010', pais: 'ARGENTINA', institucion: 'UBA' }]);
    expect(evaluarFormacion(t)).toBe(false);
    const c2 = await c2FaltantesDeDocente(t);
    expect(c2.length).toBeGreaterThan(0);
    expect(c2).not.toContain('formacionGrado');
  });

  it('D15f: título completo → evaluarFormacion=true ↔ r12 C2 vacío', async () => {
    expect(evaluarFormacion(TITULO_COMPLETO)).toBe(true);
    expect(await c2FaltantesDeDocente(TITULO_COMPLETO)).toHaveLength(0);
  });

  it('D15g: múltiples títulos con al menos uno completo → evaluarFormacion=true ↔ r12 C2 vacío', async () => {
    const titulos = JSON.stringify([
      { denominacion: '', anio: '', pais: '', institucion: '' },
      { denominacion: 'Ing.', anio: '2001', pais: 'ARGENTINA', institucion: 'UTN' },
    ]);
    expect(evaluarFormacion(titulos)).toBe(true);
    expect(await c2FaltantesDeDocente(titulos)).toHaveLength(0);
  });

  it('D15h: múltiples títulos todos incompletos → evaluarFormacion=false ↔ r12 C2 no vacío', async () => {
    const titulos = JSON.stringify([
      { denominacion: '', anio: '2010', pais: 'ARGENTINA', institucion: 'UBA' },
      { denominacion: 'Lic.', anio: '', pais: 'ARGENTINA', institucion: 'UBA' },
    ]);
    expect(evaluarFormacion(titulos)).toBe(false);
    expect(await c2FaltantesDeDocente(titulos)).not.toHaveLength(0);
  });

  it('D15i: elemento null en array → evaluarFormacion=false ↔ r12 C2 no vacío', async () => {
    expect(evaluarFormacion('[null]')).toBe(false);
    expect(await c2FaltantesDeDocente('[null]')).not.toHaveLength(0);
  });
});

describe('R12EvaluadorService — D16: equivalencia directa C3', () => {

  async function c3FaltantesDeDocente(areaDisciplinarId: string | null, subareaId: string | null): Promise<string[]> {
    const { svc } = makeSvc([makeDocente('d-eq', { areaDisciplinarId, subareaId })]);
    const res = await svc.evaluar(makeContexto());
    const faltantes = res.valor?.incompletos[0]?.faltantes ?? [];
    return faltantes.filter(f => f === 'areaDisciplinar' || f === 'subarea');
  }

  it('D16a: área y subárea presentes → evaluarAreaDesempeno=true ↔ sin faltantes C3', async () => {
    expect(evaluarAreaDesempeno('area-01', 'sub-01')).toBe(true);
    expect(await c3FaltantesDeDocente('area-01', 'sub-01')).toHaveLength(0);
  });

  it('D16b: área null → evaluarAreaDesempeno=false ↔ r12 faltante areaDisciplinar', async () => {
    expect(evaluarAreaDesempeno(null, 'sub-01')).toBe(false);
    const c3 = await c3FaltantesDeDocente(null, 'sub-01');
    expect(c3).toContain('areaDisciplinar');
    expect(c3).not.toContain('subarea');
  });

  it('D16c: subárea null → evaluarAreaDesempeno=false ↔ r12 faltante subarea', async () => {
    expect(evaluarAreaDesempeno('area-01', null)).toBe(false);
    const c3 = await c3FaltantesDeDocente('area-01', null);
    expect(c3).toContain('subarea');
    expect(c3).not.toContain('areaDisciplinar');
  });

  it('D16d: ambos null → evaluarAreaDesempeno=false ↔ r12 faltantes areaDisciplinar y subarea', async () => {
    expect(evaluarAreaDesempeno(null, null)).toBe(false);
    const c3 = await c3FaltantesDeDocente(null, null);
    expect(c3).toContain('areaDisciplinar');
    expect(c3).toContain('subarea');
    expect(c3).toHaveLength(2);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// R12-02-D — Bloque 3: casos concretos y verificación de serialización (D22-D26)
// ════════════════════════════════════════════════════════════════════════════

describe('R12EvaluadorService — D22-D26: serialización, compatibilidad y casos reales', () => {

  it('D23: faltantes se serializan como strings JSON válidos', async () => {
    const { svc } = makeSvc([
      makeDocente('d01', { sexo: null, tituloGrado: null, areaDisciplinarId: null, subareaId: null }),
    ]);
    const res = await svc.evaluar(makeContexto());

    const faltantes = res.valor!.incompletos[0].faltantes;
    const serializado = JSON.stringify(faltantes);
    const deserializado = JSON.parse(serializado);
    expect(Array.isArray(deserializado)).toBe(true);
    expect(deserializado).toEqual(expect.arrayContaining(['sexo', 'formacionGrado', 'areaDisciplinar', 'subarea']));
  });

  it('D24: PROFE INDUSTRIAL (cuit=ok, título=null, área=ok, subárea=null) → faltantes [formacionGrado, subarea]', async () => {
    const { svc } = makeSvc([makeDocente('profe-industrial', {
      nombre: 'PROFE', apellido: 'INDUSTRIAL',
      tipoDocumento: 'DNI',
      cuit: '20300000001',
      sexo: 'M',
      fechaNacimiento: new Date('1975-05-10'),
      tituloGrado: null,
      areaDisciplinarId: 'area-ing',
      subareaId: null,
    })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(1);
    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('formacionGrado');
    expect(faltantes).toContain('subarea');
    expect(faltantes).not.toContain('sexo');
    expect(faltantes).not.toContain('fechaNacimiento');
    expect(faltantes).not.toContain('cuit');
    expect(faltantes).not.toContain('areaDisciplinar');
    expect(faltantes).toHaveLength(2);
  });

  it('D25: NUEVO PROFE (título=null, área=null, subárea=null) → faltantes [formacionGrado, areaDisciplinar, subarea]', async () => {
    const { svc } = makeSvc([makeDocente('nuevo-profe', {
      nombre: 'NUEVO', apellido: 'PROFE',
      tipoDocumento: 'DNI',
      cuit: '20200000002',
      sexo: 'M',
      fechaNacimiento: new Date('1990-03-20'),
      tituloGrado: null,
      areaDisciplinarId: null,
      subareaId: null,
    })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(1);
    const faltantes = res.valor!.incompletos[0].faltantes;
    expect(faltantes).toContain('formacionGrado');
    expect(faltantes).toContain('areaDisciplinar');
    expect(faltantes).toContain('subarea');
    expect(faltantes).not.toContain('sexo');
    expect(faltantes).not.toContain('cuit');
    expect(faltantes).toHaveLength(3);
  });

  it('D26: PABLO AVELLANEDA (PASAPORTE, 2 títulos completos, área+subárea ok) → ficha 100% completa', async () => {
    const titulosPablo = JSON.stringify([
      { denominacion: 'ING INDUSTRIAL', anio: '2001', pais: 'ARGENTINA', institucion: 'UTN' },
      { denominacion: 'TITULO DE GRADO', anio: '2024', pais: 'ARGENTINA', institucion: 'UNIVERSIDAD NACIONAL DE CORDOBA' },
    ]);
    const { svc } = makeSvc([makeDocente('pablo', {
      nombre: 'PABLO', apellido: 'AVELLANEDA',
      tipoDocumento: 'PASAPORTE',
      cuit: null,
      sexo: 'M',
      fechaNacimiento: new Date('1980-06-15'),
      tituloGrado: titulosPablo,
      areaDisciplinarId: 'area-ing',
      subareaId: 'subarea-mec',
    })]);
    const res = await svc.evaluar(makeContexto());

    expect(res.valor?.totalIncompletos).toBe(0);
    expect(res.valor?.incompletos).toHaveLength(0);
    expect(res.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
  });
});
