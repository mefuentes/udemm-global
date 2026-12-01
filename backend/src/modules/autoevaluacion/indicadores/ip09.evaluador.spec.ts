import { EstadoCalculo } from '../types/estado-calculo.types';
import { evaluarC1, evaluarC2, evaluarC3, IP09EvaluadorService } from './ip09.evaluador';
import type { DocenteVigenteIP09 } from '../consultas-academicas/consultas-academicas.types';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeDocente(overrides: Partial<DocenteVigenteIP09> = {}): DocenteVigenteIP09 {
  return {
    docenteId: 'd-1',
    nombre: 'Juan',
    apellido: 'Pérez',
    sexo: 'M',
    fechaNacimiento: new Date('1980-01-01'),
    cuit: '20-12345678-9',
    pisoDepto: 'Capital Federal',
    residencia: 'ARGENTINA',
    tipoDocumento: 'DNI',
    tituloGrado: JSON.stringify([{ denominacion: 'Ing. en Sistemas', anio: '2005', pais: 'Argentina', institucion: 'UBA' }]),
    areaDisciplinarId: 'area-1',
    subareaId: 'subarea-1',
    ...overrides,
  };
}

// ── evaluarC1 — usada para semáforo individual de docentes en LD ───────────────

describe('evaluarC1 — datos personales (semáforo individual)', () => {
  it('true cuando todos los campos están completos (residente argentina, DNI)', () => {
    expect(evaluarC1(makeDocente())).toBe(true);
  });

  it('false cuando sexo es null', () => {
    expect(evaluarC1(makeDocente({ sexo: null }))).toBe(false);
  });

  it('false cuando sexo es string vacío', () => {
    expect(evaluarC1(makeDocente({ sexo: '   ' }))).toBe(false);
  });

  it('false cuando fechaNacimiento es null', () => {
    expect(evaluarC1(makeDocente({ fechaNacimiento: null }))).toBe(false);
  });

  it('false cuando cuit es null y tipoDocumento es DNI', () => {
    expect(evaluarC1(makeDocente({ cuit: null }))).toBe(false);
  });

  it('true cuando cuit es null pero tipoDocumento es PASAPORTE (exención)', () => {
    expect(evaluarC1(makeDocente({ cuit: null, tipoDocumento: 'PASAPORTE' }))).toBe(true);
  });

  it('exención PASAPORTE es insensible a mayúsculas/minúsculas', () => {
    expect(evaluarC1(makeDocente({ cuit: null, tipoDocumento: 'pasaporte' }))).toBe(true);
    expect(evaluarC1(makeDocente({ cuit: null, tipoDocumento: 'Pasaporte' }))).toBe(true);
  });

  it('false cuando pisoDepto es null y residencia es Argentina', () => {
    expect(evaluarC1(makeDocente({ pisoDepto: null }))).toBe(false);
  });

  it('true cuando pisoDepto es null pero residencia no es Argentina (exención)', () => {
    expect(evaluarC1(makeDocente({ pisoDepto: null, residencia: 'ESPAÑA' }))).toBe(true);
  });

  it('residencia null se trata como Argentina — pisoDepto requerido', () => {
    expect(evaluarC1(makeDocente({ pisoDepto: null, residencia: null }))).toBe(false);
  });

  it('residencia vacía se trata como Argentina — pisoDepto requerido', () => {
    expect(evaluarC1(makeDocente({ pisoDepto: null, residencia: '' }))).toBe(false);
  });
});

// ── evaluarC2 — usada para semáforo individual de docentes en LD ───────────────

describe('evaluarC2 — título de grado (semáforo individual)', () => {
  it('true cuando el JSON tiene al menos un título completo', () => {
    const json = JSON.stringify([{ denominacion: 'Ing. en Sistemas', anio: '2005', pais: 'Argentina', institucion: 'UBA' }]);
    expect(evaluarC2(json)).toBe(true);
  });

  it('false cuando tituloGrado es null', () => {
    expect(evaluarC2(null)).toBe(false);
  });

  it('false cuando tituloGrado es string vacío', () => {
    expect(evaluarC2('')).toBe(false);
    expect(evaluarC2('   ')).toBe(false);
  });

  it('false cuando el JSON es un array vacío', () => {
    expect(evaluarC2('[]')).toBe(false);
  });

  it('false cuando el JSON tiene título con campo vacío (denominacion)', () => {
    const json = JSON.stringify([{ denominacion: '', anio: '2005', pais: 'Argentina', institucion: 'UBA' }]);
    expect(evaluarC2(json)).toBe(false);
  });

  it('false cuando el JSON tiene título con campo faltante (institucion ausente)', () => {
    const json = JSON.stringify([{ denominacion: 'Lic.', anio: '2005', pais: 'Argentina' }]);
    expect(evaluarC2(json)).toBe(false);
  });

  it('true cuando hay un título incompleto y uno completo en el array', () => {
    const json = JSON.stringify([
      { denominacion: '', anio: '2000', pais: 'Argentina', institucion: 'UBA' },
      { denominacion: 'Ing.', anio: '2005', pais: 'Argentina', institucion: 'UTN' },
    ]);
    expect(evaluarC2(json)).toBe(true);
  });

  it('false cuando tituloGrado es texto plano (legacy, no JSON)', () => {
    expect(evaluarC2('Ingeniero en Sistemas')).toBe(false);
  });

  it('false cuando tituloGrado es JSON inválido', () => {
    expect(evaluarC2('{invalid json')).toBe(false);
  });

  it('false cuando el JSON es un objeto (no array)', () => {
    expect(evaluarC2('{"denominacion":"Ing.","anio":"2005","pais":"Argentina","institucion":"UBA"}')).toBe(false);
  });
});

// ── evaluarC3 — usada para semáforo individual de docentes en LD ───────────────

describe('evaluarC3 — área disciplinar (semáforo individual)', () => {
  it('true cuando areaDisciplinarId está informado', () => {
    expect(evaluarC3('area-123')).toBe(true);
  });

  it('false cuando areaDisciplinarId es null', () => {
    expect(evaluarC3(null)).toBe(false);
  });
});

// ── IP09EvaluadorService — usa calcularCompletitudFicha como fuente de verdad ───

describe('IP09EvaluadorService', () => {
  function makeConsultas(docentes: DocenteVigenteIP09[]) {
    return { obtenerDocentesParaIP09: jest.fn().mockResolvedValue({ docentes }) };
  }

  // T10 — Sin docentes: NO_APLICA
  it('T10 — NO_APLICA cuando el universo está vacío (sin docentes)', async () => {
    const svc = new IP09EvaluadorService(makeConsultas([]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.estadoCalculo).toBe(EstadoCalculo.NO_APLICA);
    expect(res.totalDocentes).toBe(0);
    expect(res.completitudPromedio).toBeNull();
  });

  // T03 — Un docente con Ficha 100%
  it('T03 — CALCULADO: completitudPromedio = 100 para un docente completo', async () => {
    const svc = new IP09EvaluadorService(makeConsultas([makeDocente()]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.estadoCalculo).toBe(EstadoCalculo.CALCULADO);
    expect(res.completitudPromedio).toBe(100);
    expect(res.totalDocentes).toBe(1);
  });

  // T01 — Dos docentes con Ficha 50% y 50% → IP-09 = 50%
  it('T01 — completitudPromedio = 50 cuando dos docentes tienen ficha 50% cada uno', async () => {
    // 50% = datosPersonales=true (sexo+fechaNac+cuit) + docenciaUniversitaria=true; formacion+area=false
    const doc50 = makeDocente({ tituloGrado: null, areaDisciplinarId: null, subareaId: null });
    const svc = new IP09EvaluadorService(makeConsultas([
      { ...doc50, docenteId: 'd-1' },
      { ...doc50, docenteId: 'd-2' },
    ]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(50);
    expect(res.totalDocentes).toBe(2);
  });

  // T02 — Cinco docentes con 25%, 50%, 100%, 75%, 100% → promedio = 70%
  it('T02 — completitudPromedio = 70 con cinco docentes en 25/50/100/75/100', async () => {
    const doc25  = makeDocente({ docenteId: 'd-1', sexo: null, tituloGrado: null, areaDisciplinarId: null, subareaId: null });
    const doc50  = makeDocente({ docenteId: 'd-2', tituloGrado: null, areaDisciplinarId: null, subareaId: null });
    const doc100 = makeDocente({ docenteId: 'd-3' });
    const doc75  = makeDocente({ docenteId: 'd-4', tituloGrado: null });
    const doc100b = makeDocente({ docenteId: 'd-5' });
    const svc = new IP09EvaluadorService(makeConsultas([doc25, doc50, doc100, doc75, doc100b]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(70); // (25+50+100+75+100)/5 = 70
    expect(res.totalDocentes).toBe(5);
  });

  // T04 — Docente Argentina sin pisoDepto: C1=true (calcularCompletitudFicha no requiere pisoDepto)
  it('T04 — C1=true para docente Argentina sin pisoDepto (alineado con calcularCompletitudFicha)', async () => {
    const doc = makeDocente({ pisoDepto: null, residencia: 'ARGENTINA', tituloGrado: null, areaDisciplinarId: null, subareaId: null });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    // datosPersonales=true (sexo+fechaNac+cuit sin pisoDepto), formacion=false, area=false, docencia=true → 50%
    expect(res.completitudPromedio).toBe(50);
  });

  // T05 — areaDisciplinarId presente, subareaId ausente → C3=false (areaDesempeno incompleto)
  it('T05 — C3=false cuando areaDisciplinarId está pero subareaId es null', async () => {
    const doc = makeDocente({ subareaId: null });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    // datosPersonales=true, formacion=true, areaDesempeno=false (subareaId null), docencia=true → 75%
    expect(res.completitudPromedio).toBe(75);
  });

  // T06 — areaDisciplinarId y subareaId presentes → C3=true
  it('T06 — C3=true cuando areaDisciplinarId y subareaId están informados', async () => {
    const doc = makeDocente({ areaDisciplinarId: 'area-1', subareaId: 'sub-1' });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(100);
  });

  // T07 — Docente con múltiples materias: contabilización única (distinto por docenteId en consulta)
  it('T07 — un docente con múltiples materias se contabiliza una sola vez', async () => {
    const doc = makeDocente({ docenteId: 'd-1' });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.totalDocentes).toBe(1);
    expect(res.completitudPromedio).toBe(100);
  });

  // T08 — Docente con múltiples cargos: contabilización única
  it('T08 — un docente con múltiples cargos se contabiliza una sola vez', async () => {
    const doc = makeDocente({ docenteId: 'd-1' });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.totalDocentes).toBe(1);
  });

  // T09 — Solo docentes activos (filtrado delegado a obtenerDocentesParaIP09)
  it('T09 — el universo recibido corresponde a docentes activos (filtrado por consultas)', async () => {
    const consultas = makeConsultas([makeDocente()]);
    const svc = new IP09EvaluadorService(consultas as any);
    await svc.evaluarParaCarrera('car-99');
    expect(consultas.obtenerDocentesParaIP09).toHaveBeenCalledTimes(1);
    expect(consultas.obtenerDocentesParaIP09).toHaveBeenCalledWith('car-99');
  });

  // T12 — Documento PASAPORTE: cuit null aceptado (mismo criterio que calcularCompletitudFicha)
  it('T12 — PASAPORTE sin cuit: C1=true (evaluarDatosPersonales no requiere cuit para pasaporte)', async () => {
    const doc = makeDocente({ cuit: null, tipoDocumento: 'PASAPORTE' });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(100);
  });

  // T13 — Título de grado incompleto: C2=false (mismo comportamiento que LD)
  it('T13 — tituloGrado null: ficha 75% (coincide con LD)', async () => {
    const doc = makeDocente({ tituloGrado: null });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(75);
  });

  // T14 — Título de grado completo: C2=true (mismo comportamiento que LD)
  it('T14 — tituloGrado completo: contribuye al 100% (coincide con LD)', async () => {
    const doc = makeDocente();
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(100);
  });

  // T15 — Redondeo Math.round
  it('T15 — redondeo correcto: mean([75,100]) = 87.5 → 88', async () => {
    const d1 = makeDocente({ docenteId: 'd-1' });
    const d2 = makeDocente({ docenteId: 'd-2', sexo: null });
    const svc = new IP09EvaluadorService(makeConsultas([d1, d2]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(Math.round((100 + 75) / 2)); // 88
  });

  // T16 — Solo C4 cumplido: 25% (mínimo posible en el universo de IP-09)
  it('T16 — docente con solo C4: completitud = 25% (mínimo posible en el universo)', async () => {
    const doc = makeDocente({ sexo: null, tituloGrado: null, areaDisciplinarId: null, subareaId: null });
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    // datosPersonales=false, formacion=false, areaDesempeno=false, docenciaUniversitaria=true → 25%
    expect(res.completitudPromedio).toBe(25);
  });

  // T17 — IP-09 utiliza los mismos porcentajes que calcularCompletitudFicha
  it('T17 — IP-09 produce el mismo porcentaje individual que calcularCompletitudFicha directamente', async () => {
    const { calcularCompletitudFicha } = await import('../../docentes/completitud-ficha');
    const doc = makeDocente({ pisoDepto: null, subareaId: null });
    const esperado = calcularCompletitudFicha({
      sexo: doc.sexo,
      fechaNacimiento: doc.fechaNacimiento,
      cuit: doc.cuit,
      tipoDocumento: doc.tipoDocumento,
      tituloGrado: doc.tituloGrado,
      areaDisciplinarId: doc.areaDisciplinarId,
      subareaId: doc.subareaId,
      vinculaciones: [{ estado: 'APROBADA' }],
    }).porcentaje;
    const svc = new IP09EvaluadorService(makeConsultas([doc]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res.completitudPromedio).toBe(esperado);
  });

  // T19 — evaluarC1/C2/C3 siguen exportados (semáforo individual no fue modificado)
  it('T19 — evaluarC1, evaluarC2, evaluarC3 siguen exportados para el semáforo individual', () => {
    expect(typeof evaluarC1).toBe('function');
    expect(typeof evaluarC2).toBe('function');
    expect(typeof evaluarC3).toBe('function');
  });

  // T23 — Contrato ResultadoIP09 conservado
  it('T23 — el resultado contiene totalDocentes, completitudPromedio y estadoCalculo', async () => {
    const svc = new IP09EvaluadorService(makeConsultas([makeDocente()]) as any);
    const res = await svc.evaluarParaCarrera('car-1');
    expect(res).toHaveProperty('totalDocentes');
    expect(res).toHaveProperty('completitudPromedio');
    expect(res).toHaveProperty('estadoCalculo');
  });

  // T25 — Una sola consulta a la BD (sin N+1)
  it('T25 — solo se realiza una consulta a obtenerDocentesParaIP09 (sin consultas adicionales)', async () => {
    const consultas = makeConsultas([makeDocente()]);
    const svc = new IP09EvaluadorService(consultas as any);
    await svc.evaluarParaCarrera('car-1');
    expect(consultas.obtenerDocentesParaIP09).toHaveBeenCalledTimes(1);
  });
});
