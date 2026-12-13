import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ScopeService } from '../../scopes/scope.service';
import { R06EvaluadorService } from '../indicadores/r06.evaluador';
import { parsearHorasGestion, parsearCargosAcademicosJson, parsearHorasNoAcademico } from '../indicadores/r03.evaluador';
import { evaluarC2Faltantes } from '../indicadores/r12.evaluador';
import type { ItemFichaR12 } from '../indicadores/r12.evaluador';
import {
  tieneProyectoInvestigacion,
  tieneVinculacionConHoras,
  parsearOtrasDedicaciones,
  parsearProyectosInvestigacion,
  parsearParticipacionVinculacion,
} from '../indicadores/r10.evaluador';
import { horasSemanalesVigentes } from '../../../common/utils/horas-semanales.utils';
import { EstadoCalculo } from '../types/estado-calculo.types';
import { calcularDesglosePosgradoCompleto } from './desglose-posgrado.utils';
import type {
  BloqueBajaDedicacionDocente,
  BloqueCargaAcademica,
  BloqueComposicion,
  BloqueDatosMinimosDocentes,
  BloqueDedicaciones,
  BloqueDistribucionMaterias,
  BloqueFormacion,
  BloqueInvestigacion,
  BloqueTopeHorario,
  BloqueVinculacionesSinAceptar,
  DocenteConDatosMinimosFaltantes,
  TablroFacultadResponseDto,
} from './tablero-facultad.dto';

// ── Autorización ──────────────────────────────────────────────────────────────

const ROLES_MODAUT_FACULTAD = new Set([
  'ADMINISTRADOR_SISTEMA',
  'SECRETARIA_ACADEMICA',
  'RECTORADO',
  'DECANO',
]);

// ── Clasificación de cargos ───────────────────────────────────────────────────

const CARGOS_PROFESOR = new Set([
  'TITULAR', 'PROFESOR TITULAR', 'ASOCIADO', 'PROFESOR ASOCIADO',
  'ADJUNTO', 'PROFESOR ADJUNTO',
]);

const CARGOS_AUXILIAR = new Set([
  'JTP', 'JEFE DE TRABAJOS PRÁCTICOS', 'JEFE DE TRABAJOS PRACTICOS',
  'AYUDANTE GRADUADO', 'AYUDANTE NO GRADUADO',
]);

function categorizarCargo(nombre: string): 'P' | 'A' | 'O' {
  const n = nombre.trim().toUpperCase();
  if (CARGOS_PROFESOR.has(n)) return 'P';
  if (CARGOS_AUXILIAR.has(n)) return 'A';
  return 'O';
}

// ── Estado más restrictivo ────────────────────────────────────────────────────

const PESO_ESTADO: Record<EstadoCalculo, number> = {
  [EstadoCalculo.CALCULADO]: 1,
  [EstadoCalculo.NO_APLICA]: 2,
  [EstadoCalculo.PARCIAL]: 3,
  [EstadoCalculo.NO_DETERMINABLE]: 4,
};

function estadoMasRestrictivo(...estados: EstadoCalculo[]): EstadoCalculo {
  return estados.reduce((a, b) => (PESO_ESTADO[b] > PESO_ESTADO[a] ? b : a));
}

// ── Servicio ──────────────────────────────────────────────────────────────────

@Injectable()
export class TablroFacultadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly r06: R06EvaluadorService,
    private readonly scope: ScopeService,
  ) {}

  async consultarFacultad(
    facultadId: string,
    usuarioId: string,
    rolNombre: string,
  ): Promise<TablroFacultadResponseDto> {
    if (!ROLES_MODAUT_FACULTAD.has(rolNombre)) {
      throw new ForbiddenException('Rol sin acceso al tablero de facultad');
    }

    // Scope check antes de existence check para evitar enumeración de IDs por roles territoriales
    const tieneScope = await this.scope.tieneScopeFacultad(usuarioId, rolNombre, facultadId);
    if (!tieneScope) throw new ForbiddenException('Acceso fuera del scope autorizado');

    const facultad = await this.prisma.facultad.findUnique({
      where: { id: facultadId },
      select: { id: true },
    });
    if (!facultad) throw new NotFoundException(`Facultad ${facultadId} no encontrada`);

    const fechaEvaluacion = new Date();

    const [composicion, formacion, investigacion, dedicaciones, cargaAcademica, distribucionMaterias, topeHorario, vinculacionesSinAceptar, datosMinimosDocentes] =
      await Promise.all([
        this.calcularComposicion(facultadId),
        this.calcularFormacion(facultadId),
        this.calcularInvestigacion(facultadId),
        this.calcularDedicaciones(facultadId, fechaEvaluacion),
        this.calcularCargaAcademica(facultadId),
        this.calcularDistribucionMaterias(facultadId, fechaEvaluacion),
        this.calcularTopeHorario(facultadId, fechaEvaluacion),
        this.calcularVinculacionesSinAceptar(facultadId),
        this.calcularDatosMinimosDocentes(facultadId),
      ]);

    // B-10 se deriva síncronamente de B-04: sin nueva consulta a BD
    const bajaDedicacionDocente = this.derivarBajaDedicacionDocente(dedicaciones);

    // totalSuperanTopeSemanal se deriva de R-03 (BloqueTopeHorario): sin nueva consulta ni cálculo
    const totalSuperanTopeSemanal: number | null =
      topeHorario.estadoCalculo === EstadoCalculo.NO_DETERMINABLE
        ? null
        : topeHorario.totalEnAlerta;
    const dedicacionesFinal: BloqueDedicaciones = { ...dedicaciones, totalSuperanTopeSemanal };

    return {
      facultadId,
      fechaEvaluacion: fechaEvaluacion.toISOString(),
      composicion,
      formacion,
      investigacion,
      dedicaciones: dedicacionesFinal,
      cargaAcademica,
      distribucionMaterias,
      topeHorario,
      vinculacionesSinAceptar,
      datosMinimosDocentes,
      bajaDedicacionDocente,
      estadoGeneralCalculo: estadoMasRestrictivo(
        composicion.estadoCalculo,
        formacion.estadoCalculo,
        investigacion.estadoCalculo,
        dedicaciones.estadoCalculo,
        cargaAcademica.estadoCalculo,
        distribucionMaterias.estadoCalculo,
        topeHorario.estadoCalculo,
        vinculacionesSinAceptar.estadoCalculo,
        datosMinimosDocentes.estadoCalculo,
        // bajaDedicacionDocente.estadoCalculo idéntico a dedicaciones.estadoCalculo — no se duplica
      ),
    };
  }

  /**
   * Bloque 6 — Distribución de materias por docente (R-06).
   * Delega en R06EvaluadorService.evaluarPorFacultad; mapea el resultado al bloque DTO.
   */
  private async calcularDistribucionMaterias(
    facultadId: string,
    fechaEvaluacion: Date,
  ): Promise<BloqueDistribucionMaterias> {
    const resultado = await this.r06.evaluarPorFacultad(facultadId, fechaEvaluacion);
    // R-06 siempre es IMPLEMENTADO → estadoCalculo y valor nunca son null (ver invariante ResultadoIndicador)
    const v = resultado.valor!;
    return {
      totalDocentes: v.totalDocentes,
      promedio: v.promedio,
      mediana: v.mediana,
      maximo: v.maximo,
      distribucion: v.distribucion,
      estadoCalculo: resultado.estadoCalculo!,
    };
  }

  /**
   * Bloque 1 — Composición del plantel.
   * Docentes activos con al menos una vinculación APROBADA en la facultad.
   * Cargos desglosados por categoría P/A/Otros y por carrera.
   */
  private async calcularComposicion(facultadId: string): Promise<BloqueComposicion> {
    const vinculaciones = await this.prisma.vinculacionCatedra.findMany({
      where: { facultadId, estado: 'APROBADA', docente: { activo: true } },
      select: {
        docenteId: true,
        carreraId: true,
        cargoId: true,
        carrera: { select: { nombre: true } },
        cargo: { select: { nombre: true } },
        designacion: { select: { nombre: true } },
      },
    });

    if (vinculaciones.length === 0) {
      return {
        totalDocentes: 0,
        totalCargosP: 0,
        totalCargosA: 0,
        totalCargosOtros: 0,
        totalCargos: 0,
        relacionProfesoresAuxiliares: null,
        docentesConDesignacionRegular: 0,
        porcentajeDesignacionRegular: null,
        cargosRegulares: 0,
        cargosInterinos: 0,
        cargosContratados: 0,
        porCarrera: [],
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    const DESIGNACIONES_REGULAR = new Set(['REGULAR RENTADO', 'REGULAR AD HONOREM']);
    const DESIGNACIONES_INTERINO = new Set(['INTERINO RENTADO', 'INTERINO AD HONOREM']);
    const DESIGNACIONES_CONTRATADO = new Set(['CONTRATADO']);

    // Deduplicación global: clave (carreraId, docenteId, cargoId)
    const docentesUnicos = new Set(vinculaciones.map((v) => v.docenteId));
    const cargosGlobalVistos = new Set<string>();
    let totalCargosP = 0, totalCargosA = 0, totalCargosOtros = 0;
    let cargosRegulares = 0, cargosInterinos = 0, cargosContratados = 0;
    const docentesRegularesSet = new Set<string>();

    for (const v of vinculaciones) {
      const claveGlobal = `${v.carreraId}:${v.docenteId}:${v.cargoId}`;
      if (cargosGlobalVistos.has(claveGlobal)) continue;
      cargosGlobalVistos.add(claveGlobal);

      const cat = categorizarCargo(v.cargo.nombre);
      if (cat === 'P') totalCargosP++;
      else if (cat === 'A') totalCargosA++;
      else totalCargosOtros++;

      const desNombre = v.designacion?.nombre?.trim().toUpperCase() ?? '';
      if (DESIGNACIONES_REGULAR.has(desNombre)) {
        cargosRegulares++;
        docentesRegularesSet.add(v.docenteId);
      } else if (DESIGNACIONES_INTERINO.has(desNombre)) {
        cargosInterinos++;
      } else if (DESIGNACIONES_CONTRATADO.has(desNombre)) {
        cargosContratados++;
      }
    }

    // Agrupación por carrera con deduplicación (docenteId, cargoId) dentro de cada carrera
    const porCarreraMap = new Map<string, { nombre: string; docentes: Set<string>; cargos: Set<string> }>();
    for (const v of vinculaciones) {
      if (!porCarreraMap.has(v.carreraId)) {
        porCarreraMap.set(v.carreraId, { nombre: v.carrera.nombre, docentes: new Set(), cargos: new Set() });
      }
      const entry = porCarreraMap.get(v.carreraId)!;
      entry.docentes.add(v.docenteId);
      entry.cargos.add(`${v.docenteId}:${v.cargoId}`);
    }

    const porCarrera = Array.from(porCarreraMap.entries()).map(([carreraId, e]) => ({
      carreraId,
      nombreCarrera: e.nombre,
      totalDocentes: e.docentes.size,
      totalCargos: e.cargos.size,
    }));

    const N = docentesUnicos.size;
    const DR = docentesRegularesSet.size;

    return {
      totalDocentes: N,
      totalCargosP,
      totalCargosA,
      totalCargosOtros,
      totalCargos: totalCargosP + totalCargosA + totalCargosOtros,
      relacionProfesoresAuxiliares: totalCargosA === 0 ? null : totalCargosP / totalCargosA,
      docentesConDesignacionRegular: DR,
      porcentajeDesignacionRegular: N === 0 ? null : (DR / N) * 100,
      cargosRegulares,
      cargosInterinos,
      cargosContratados,
      porCarrera,
      estadoCalculo: EstadoCalculo.CALCULADO,
    };
  }

  /**
   * Bloque 2 — Formación docente.
   * Titulación de grado y posgrado del plantel activo.
   * completitudPromedio: porcentaje de docentes con tituloGrado (campo mínimo requerido).
   */
  private async calcularFormacion(facultadId: string): Promise<BloqueFormacion> {
    const docenteIds = await this.prisma.vinculacionCatedra.findMany({
      where: { facultadId, estado: 'APROBADA', docente: { activo: true } },
      select: { docenteId: true },
      distinct: ['docenteId'],
    });

    if (docenteIds.length === 0) {
      return {
        totalDocentes: 0,
        conTituloGrado: 0,
        conTituloPosgrado: 0,
        sinTituloGrado: 0,
        sinTituloPosgrado: 0,
        completitudPromedio: null,
        docentesDoctorado: 0,
        docentesMaestria: 0,
        docentesEspecializacion: 0,
        docentesSinPosgrado: 0,
        docentesPosgradoIndeterminado: 0,
        porcentajeConPosgrado: null,
        porcentajeDoctorado: null,
        porcentajeMaestria: null,
        porcentajeEspecializacion: null,
        porcentajeSinPosgrado: null,
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    const ids = docenteIds.map((d) => d.docenteId);
    const docentes = await this.prisma.docente.findMany({
      where: { id: { in: ids } },
      select: { id: true, tituloGrado: true, tituloPosgrado: true },
    });

    const N = docentes.length;
    const conTituloGrado = docentes.filter((d) => !!d.tituloGrado).length;

    const { doctorado, maestria, especializacion, sinPosgrado, indeterminado } =
      calcularDesglosePosgradoCompleto(docentes);

    // Fuente única: conTituloPosgrado deriva del mismo desglose que las barras (DP = D+M+E).
    // SP = N − DP para garantizar consistencia entre tarjetas y barras.
    const dp = doctorado + maestria + especializacion;
    const pct = (n: number): number => (n / N) * 100;

    const estadoCalculo = indeterminado > 0 ? EstadoCalculo.PARCIAL : EstadoCalculo.CALCULADO;

    return {
      totalDocentes: N,
      conTituloGrado,
      conTituloPosgrado: dp,
      sinTituloGrado: N - conTituloGrado,
      sinTituloPosgrado: N - dp,
      completitudPromedio: Math.round((conTituloGrado / N) * 100),
      docentesDoctorado: doctorado,
      docentesMaestria: maestria,
      docentesEspecializacion: especializacion,
      docentesSinPosgrado: sinPosgrado,
      docentesPosgradoIndeterminado: indeterminado,
      porcentajeConPosgrado: pct(dp),
      porcentajeDoctorado: pct(doctorado),
      porcentajeMaestria: pct(maestria),
      porcentajeEspecializacion: pct(especializacion),
      porcentajeSinPosgrado: pct(sinPosgrado),
      estadoCalculo,
    };
  }

  /**
   * Bloque 3 — Investigación y vinculación.
   * Docentes con proyecto de investigación y/o actividad de extensión declarados.
   */
  private async calcularInvestigacion(facultadId: string): Promise<BloqueInvestigacion> {
    const docenteIds = await this.prisma.vinculacionCatedra.findMany({
      where: { facultadId, estado: 'APROBADA', docente: { activo: true } },
      select: { docenteId: true },
      distinct: ['docenteId'],
    });

    if (docenteIds.length === 0) {
      return {
        totalDocentes: 0,
        conProyectoInvestigacion: 0,
        conActividadExtension: 0,
        conAmbasActividades: 0,
        sinNinguna: 0,
        porcentajeConInvestigacion: null,
        porcentajeConVinculacion: null,
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    const ids = docenteIds.map((d) => d.docenteId);
    const docentes = await this.prisma.docente.findMany({
      where: { id: { in: ids } },
      select: { id: true, proyectosInvestigacionJson: true, participacionVinculacionJson: true },
    });

    const N = docentes.length;
    let conPI = 0, conExt = 0, conAmbas = 0;
    for (const d of docentes) {
      const tienePI = tieneProyectoInvestigacion(d.proyectosInvestigacionJson);
      const tieneExt = tieneVinculacionConHoras(d.participacionVinculacionJson);
      if (tienePI) conPI++;
      if (tieneExt) conExt++;
      if (tienePI && tieneExt) conAmbas++;
    }

    return {
      totalDocentes: N,
      conProyectoInvestigacion: conPI,
      conActividadExtension: conExt,
      conAmbasActividades: conAmbas,
      sinNinguna: N - (conPI + conExt - conAmbas),
      porcentajeConInvestigacion: (conPI / N) * 100,
      porcentajeConVinculacion: (conExt / N) * 100,
      estadoCalculo: EstadoCalculo.CALCULADO,
    };
  }

  /**
   * Bloque 4 — Dedicaciones.
   * Docentes con Dedicación Total < p02BajaH (umbral de baja dedicación).
   * Dedicación Total = docencia(4.1) + gestión(5.1) + otras(5.2) + investigación(7.2) + vinculación(7.3).
   * Misma fórmula que R-10 (FSD §6). Si no existe config, usa 20h como umbral por defecto.
   */
  private async calcularDedicaciones(
    facultadId: string,
    fechaEvaluacion: Date,
  ): Promise<BloqueDedicaciones> {
    const [docenteIds, config] = await Promise.all([
      this.prisma.vinculacionCatedra.findMany({
        where: { facultadId, estado: 'APROBADA', docente: { activo: true } },
        select: { docenteId: true },
        distinct: ['docenteId'],
      }),
      this.prisma.autoevaluacionConfigFacultad.findUnique({
        where: { facultadId },
        select: { p02BajaH: true },
      }),
    ]);

    const umbral = config?.p02BajaH ?? 20;

    if (docenteIds.length === 0) {
      return {
        totalDocentes: 0,
        umbral,
        totalBajaDedicacion: 0,
        totalSinDatos: 0,
        enAlerta: [],
        dedicacionTotalPromedio: null,
        totalSuperanTopeSemanal: null,
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    const ids = docenteIds.map((d) => d.docenteId);

    const [vinculaciones, docentes] = await Promise.all([
      this.prisma.vinculacionCatedra.findMany({
        where: { facultadId, estado: 'APROBADA', docente: { activo: true } },
        select: {
          docenteId: true,
          materia: { select: { cargaHorariaSemanal: true } },
        },
      }),
      this.prisma.docente.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          nombre: true,
          apellido: true,
          tiempoDedicacionGestionSemanal: true,
          fechaFinGestion: true,
          funcionGestion: true,
          cargosAcademicosJson: true,
          otrasDedicacionesJson: true,
          proyectosInvestigacionJson: true,
          participacionVinculacionJson: true,
        },
      }),
    ]);

    const horasMap = new Map<string, { horas: number; tieneNull: boolean }>();
    for (const v of vinculaciones) {
      const e = horasMap.get(v.docenteId) ?? { horas: 0, tieneNull: false };
      const horas = horasSemanalesVigentes({ cargaHorariaSemanal: v.materia?.cargaHorariaSemanal });
      if (horas === null) {
        e.tieneNull = true;
      } else {
        e.horas += horas;
      }
      horasMap.set(v.docenteId, e);
    }

    const enAlerta: BloqueDedicaciones['enAlerta'] = [];
    let totalSinDatos = 0;
    let hayIndeterminados = false;
    let sumaDedicaciones = 0;

    for (const d of docentes) {
      const entry = horasMap.get(d.id);
      if (!entry || (entry.tieneNull && entry.horas === 0)) {
        totalSinDatos++;
        continue;
      }

      if (entry.tieneNull) hayIndeterminados = true;

      const horasDocencia = entry.horas;

      const g = d.cargosAcademicosJson?.trim()
        ? parsearCargosAcademicosJson(d.cargosAcademicosJson, fechaEvaluacion)
        : parsearHorasGestion(d.tiempoDedicacionGestionSemanal, d.fechaFinGestion, fechaEvaluacion, !!(d.funcionGestion?.trim()));
      const otras = parsearOtrasDedicaciones(d.otrasDedicacionesJson);
      const inv   = parsearProyectosInvestigacion(d.proyectosInvestigacionJson);
      const vin   = parsearParticipacionVinculacion(d.participacionVinculacionJson);

      if (g.indeterminado || otras.indeterminado || inv.indeterminado || vin.indeterminado) {
        hayIndeterminados = true;
      }

      const dedicacionTotal = horasDocencia + g.horas + otras.horas + inv.horas + vin.horas;
      sumaDedicaciones += dedicacionTotal;

      if (dedicacionTotal < umbral) {
        enAlerta.push({
          docenteId: d.id,
          nombre: `${d.apellido}, ${d.nombre}`,
          dedicacionTotal,
        });
      }
    }

    const N = docentes.length;
    const ec =
      totalSinDatos > 0 || hayIndeterminados
        ? EstadoCalculo.PARCIAL
        : EstadoCalculo.CALCULADO;

    // Criterio conservador: si algún docente tiene DT no determinable, el promedio es null.
    // Se divide por N (universo total), no solo por los procesados.
    const dedicacionTotalPromedio: number | null =
      N === 0 || totalSinDatos > 0 || hayIndeterminados
        ? null
        : sumaDedicaciones / N;

    return {
      totalDocentes: N,
      umbral,
      totalBajaDedicacion: enAlerta.length,
      totalSinDatos,
      enAlerta,
      dedicacionTotalPromedio,
      totalSuperanTopeSemanal: null, // derivado en consultarFacultad desde BloqueTopeHorario
      estadoCalculo: ec,
    };
  }

  /**
   * Bloque 5 — Carga académica.
   * Docentes sobreasignados a nivel facultad (nMaterias > p03MaxMat).
   * Universo: docentes activos con vinculaciones APROBADAS en la facultad.
   * Unidad de conteo: (planEstudioId, materiaId, catedraId) distintos por docenteId.
   */
  private async calcularCargaAcademica(facultadId: string): Promise<BloqueCargaAcademica> {
    // Ambas queries en paralelo: totalDocentesResponsablesCatedra es independiente de P-03
    const [config, vinculaciones] = await Promise.all([
      this.prisma.autoevaluacionConfigFacultad.findUnique({
        where: { facultadId },
        select: { p03MaxMat: true },
      }),
      this.prisma.vinculacionCatedra.findMany({
        where: { facultadId, estado: 'APROBADA', docente: { activo: true } },
        select: {
          docenteId: true,
          planEstudioId: true,
          materiaId: true,
          catedraId: true,
          esResponsableCatedra: true,
          docente: { select: { nombre: true, apellido: true } },
        },
      }),
    ]);

    // Conteo de combinaciones (planEstudioId, materiaId, catedraId) distintas por docente
    // y deduplicación de responsables: ambos independientes de P-03
    type Key = string;
    const asignacionesPorDocente = new Map<string, { nombre: string; claves: Set<Key> }>();
    const responsablesCatedraIds = new Set<string>();

    for (const v of vinculaciones) {
      if (!asignacionesPorDocente.has(v.docenteId)) {
        asignacionesPorDocente.set(v.docenteId, {
          nombre: `${v.docente.apellido}, ${v.docente.nombre}`,
          claves: new Set(),
        });
      }
      const entry = asignacionesPorDocente.get(v.docenteId)!;
      entry.claves.add(`${v.planEstudioId}:${v.materiaId}:${v.catedraId}`);
      if (v.esResponsableCatedra === true) {
        responsablesCatedraIds.add(v.docenteId);
      }
    }

    const totalDocentesResponsablesCatedra = responsablesCatedraIds.size;

    if (!config) {
      return {
        totalDocentes: 0,
        limiteMaxMat: null,
        totalSobreasignados: 0,
        sobreasignados: [],
        totalDocentesResponsablesCatedra,
        estadoCalculo: EstadoCalculo.NO_DETERMINABLE,
      };
    }

    const limite = config.p03MaxMat;

    if (vinculaciones.length === 0) {
      return {
        totalDocentes: 0,
        limiteMaxMat: limite,
        totalSobreasignados: 0,
        sobreasignados: [],
        totalDocentesResponsablesCatedra: 0,
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    const sobreasignados: BloqueCargaAcademica['sobreasignados'] = [];

    for (const [docenteId, entry] of asignacionesPorDocente) {
      const n = entry.claves.size;
      if (n > limite) {
        sobreasignados.push({
          docenteId,
          nombre: entry.nombre,
          nMaterias: n,
          exceso: n - limite,
        });
      }
    }

    return {
      totalDocentes: asignacionesPorDocente.size,
      limiteMaxMat: limite,
      totalSobreasignados: sobreasignados.length,
      sobreasignados,
      totalDocentesResponsablesCatedra,
      estadoCalculo: EstadoCalculo.CALCULADO,
    };
  }

  /**
   * Bloque 7 — Tope horario semanal (R-03).
   * Alerta si horasDocencia + horasGestion(5.1+5.2) + horasNoAcademico(6.1) > P-01.
   * Condición estricta: igualdad no genera alerta.
   * Universo: docentes activos con vinculaciones APROBADAS en la facultad.
   * Deduplicación de docencia: (planEstudioId, materiaId, catedraId) distintas por docente (DP-08).
   */
  private async calcularTopeHorario(facultadId: string, fechaEvaluacion: Date): Promise<BloqueTopeHorario> {
    const config = await this.prisma.autoevaluacionConfigFacultad.findUnique({
      where: { facultadId },
      select: { p01TopeH: true },
    });

    if (!config || typeof config.p01TopeH !== 'number') {
      return {
        totalDocentes: 0,
        limite: null,
        totalEnAlerta: 0,
        enAlerta: [],
        totalNoDeterminables: 0,
        estadoCalculo: EstadoCalculo.NO_DETERMINABLE,
      };
    }

    const limite = config.p01TopeH;

    const vinculaciones = await this.prisma.vinculacionCatedra.findMany({
      where: { facultadId, estado: 'APROBADA', docente: { activo: true } },
      select: {
        docenteId: true,
        planEstudioId: true,
        materiaId: true,
        catedraId: true,
        materia: { select: { cargaHorariaSemanal: true } },
        docente: {
          select: {
            nombre: true,
            apellido: true,
            tiempoDedicacionGestionSemanal: true,
            fechaFinGestion: true,
            funcionGestion: true,
            desempenoActualJson: true,
            cargosAcademicosJson: true,
            otrasDedicacionesJson: true,
          },
        },
      },
    });

    if (vinculaciones.length === 0) {
      return {
        totalDocentes: 0,
        limite,
        totalEnAlerta: 0,
        enAlerta: [],
        totalNoDeterminables: 0,
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    // Acumular por docente; deduplicar docencia por (planEstudioId, materiaId, catedraId)
    type EntradaDocente = {
      nombre: string;
      clavesDocencia: Set<string>;
      horasDocenciaConocidas: number;
      tieneMateriaSinHoras: boolean;
      docente: (typeof vinculaciones)[0]['docente'];
    };

    const porDocente = new Map<string, EntradaDocente>();

    for (const v of vinculaciones) {
      if (!porDocente.has(v.docenteId)) {
        porDocente.set(v.docenteId, {
          nombre: `${v.docente.apellido}, ${v.docente.nombre}`,
          clavesDocencia: new Set(),
          horasDocenciaConocidas: 0,
          tieneMateriaSinHoras: false,
          docente: v.docente,
        });
      }
      const entry = porDocente.get(v.docenteId)!;
      const clave = `${v.planEstudioId}:${v.materiaId}:${v.catedraId}`;
      if (!entry.clavesDocencia.has(clave)) {
        entry.clavesDocencia.add(clave);
        const hs = horasSemanalesVigentes(v.materia);
        if (hs === null) {
          entry.tieneMateriaSinHoras = true;
        } else {
          entry.horasDocenciaConocidas += hs;
        }
      }
    }

    const enAlerta: BloqueTopeHorario['enAlerta'] = [];
    let noDeterminables = 0;
    let hayIndeterminados = false;

    for (const [docenteId, entry] of porDocente) {
      const d = entry.docente;

      const gestionDeclarada = (d.funcionGestion?.trim() ?? '') !== '';
      const g = d.cargosAcademicosJson?.trim()
        ? parsearCargosAcademicosJson(d.cargosAcademicosJson, fechaEvaluacion)
        : parsearHorasGestion(d.tiempoDedicacionGestionSemanal, d.fechaFinGestion, fechaEvaluacion, gestionDeclarada);
      const otras = parsearOtrasDedicaciones(d.otrasDedicacionesJson);
      const na = parsearHorasNoAcademico(d.desempenoActualJson);

      const tieneIndeterminado =
        entry.tieneMateriaSinHoras ||
        g.indeterminado ||
        otras.indeterminado ||
        na.tieneIndeterminados;

      if (tieneIndeterminado) {
        hayIndeterminados = true;
        noDeterminables++;
        continue;
      }

      const horasDocencia = entry.horasDocenciaConocidas;
      const horasGestion = g.horas + otras.horas;
      const horasNoAcademico = na.horas;
      const usoTope = horasDocencia + horasGestion + horasNoAcademico;

      if (usoTope > limite) {
        enAlerta.push({
          docenteId,
          nombre: entry.nombre,
          horasDocencia,
          horasGestion,
          horasNoAcademico,
          usoTope,
          exceso: usoTope - limite,
        });
      }
    }

    return {
      totalDocentes: porDocente.size,
      limite,
      totalEnAlerta: enAlerta.length,
      enAlerta,
      totalNoDeterminables: noDeterminables,
      estadoCalculo: hayIndeterminados ? EstadoCalculo.PARCIAL : EstadoCalculo.CALCULADO,
    };
  }

  /**
   * Bloque 8 — Vinculaciones sin aceptar.
   * Universo: docentes activos con al menos una vinculación APROBADA en la facultad.
   * Alerta: vinculaciones PENDIENTE_DE_APROBACION o RECHAZADA del mismo docente en la misma facultad.
   * Unidad de conteo: docentes únicos; se conserva el detalle de cada vinculación observada.
   */
  private async calcularVinculacionesSinAceptar(facultadId: string): Promise<BloqueVinculacionesSinAceptar> {
    const ACCION_SUGERIDA =
      'Revisar y regularizar las vinculaciones pendientes de aprobación o rechazadas para los docentes del plantel.';

    const vinculaciones = await this.prisma.vinculacionCatedra.findMany({
      where: {
        facultadId,
        estado: { in: ['APROBADA', 'PENDIENTE_DE_APROBACION', 'RECHAZADA'] },
        docente: { activo: true },
      },
      select: {
        id: true,
        docenteId: true,
        estado: true,
        planEstudioId: true,
        materia: { select: { nombre: true } },
        carrera: { select: { nombre: true } },
        docente: { select: { nombre: true, apellido: true } },
      },
      orderBy: [{ docenteId: 'asc' }, { estado: 'asc' }, { id: 'asc' }],
    });

    // Identificar docentes elegibles (con al menos una APROBADA en la facultad)
    const docentesElegibles = new Set<string>();
    for (const v of vinculaciones) {
      if (v.estado === 'APROBADA') docentesElegibles.add(v.docenteId);
    }

    if (docentesElegibles.size === 0) {
      return {
        totalDocentes: 0,
        totalDocentesConAlerta: 0,
        docentesConAlerta: [],
        prioridad: 'MEDIA',
        accionSugerida: ACCION_SUGERIDA,
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    // Acumular vinculaciones PENDIENTE/RECHAZADA por docente elegible
    const porDocente = new Map<string, {
      nombre: string;
      vinculaciones: BloqueVinculacionesSinAceptar['docentesConAlerta'][0]['vinculaciones'];
    }>();

    for (const v of vinculaciones) {
      if (!docentesElegibles.has(v.docenteId)) continue;
      if (v.estado !== 'PENDIENTE_DE_APROBACION' && v.estado !== 'RECHAZADA') continue;

      if (!porDocente.has(v.docenteId)) {
        porDocente.set(v.docenteId, {
          nombre: `${v.docente.apellido}, ${v.docente.nombre}`,
          vinculaciones: [],
        });
      }
      porDocente.get(v.docenteId)!.vinculaciones.push({
        vinculacionId: v.id,
        estado: v.estado as 'PENDIENTE_DE_APROBACION' | 'RECHAZADA',
        materiaNombre: v.materia?.nombre ?? null,
        carreraNombre: v.carrera?.nombre ?? null,
        planEstudioId: v.planEstudioId,
      });
    }

    const docentesConAlerta = Array.from(porDocente.entries()).map(([docenteId, entry]) => ({
      docenteId,
      nombre: entry.nombre,
      totalVinculaciones: entry.vinculaciones.length,
      vinculaciones: entry.vinculaciones,
    }));

    docentesConAlerta.sort((a, b) => a.nombre.localeCompare(b.nombre));

    return {
      totalDocentes: docentesElegibles.size,
      totalDocentesConAlerta: docentesConAlerta.length,
      docentesConAlerta,
      prioridad: 'MEDIA',
      accionSugerida: ACCION_SUGERIDA,
      estadoCalculo: EstadoCalculo.CALCULADO,
    };
  }

  /**
   * Bloque 10 — Baja dedicación docente (alerta operacional R-10).
   *
   * Derivado síncronamente del resultado de B-04 (calcularDedicaciones), sin consulta adicional a BD.
   * Universo, umbral y condición de baja dedicación son los mismos que B-04.
   * No se agrega estadoCalculo a estadoMasRestrictivo: es idéntico al de dedicaciones (evita redundancia).
   */
  private derivarBajaDedicacionDocente(
    dedicaciones: BloqueDedicaciones,
  ): BloqueBajaDedicacionDocente {
    const ACCION_SUGERIDA =
      'Revisar la dedicación de los docentes identificados y verificar la completitud de la información registrada.';

    const docentesConBajaDedicacion = [...dedicaciones.enAlerta].sort((a, b) => {
      const c = a.nombre.localeCompare(b.nombre, 'es');
      return c !== 0 ? c : a.docenteId.localeCompare(b.docenteId);
    });

    return {
      totalDocentes: dedicaciones.totalDocentes,
      totalConBajaDedicacion: dedicaciones.totalBajaDedicacion,
      totalSinDatos: dedicaciones.totalSinDatos,
      umbral: dedicaciones.umbral,
      docentesConBajaDedicacion,
      prioridad: 'INFORMATIVA',
      accionSugerida: ACCION_SUGERIDA,
      estadoCalculo: dedicaciones.estadoCalculo,
    };
  }

  /**
   * Bloque 9 — Datos mínimos docentes (R-12 en contexto Facultad).
   *
   * Universo: docentes activos con al menos una VinculacionCatedra APROBADA en la facultad evaluada.
   * Criterios: misma lógica que R-12 (C1 personales, C2 formación grado, C3 área disciplinar).
   * Estado: NO_APLICA (sin docentes elegibles) o CALCULADO.
   *
   * DT-B3-10 — Inclusión de docentes cross-facultad (intencional):
   * Los docentes que también tienen vinculaciones APROBADAS en otras facultades son incluidos.
   * Los criterios de completitud (sexo, fechaNacimiento, cuit, tituloGrado, areaDisciplinar, subarea)
   * son atributos globales del docente, no específicos a una carrera. El DECANO es responsable
   * del plantel de su facultad. La exclusión cross-facultad del indicador R-12 (r12.evaluador.ts)
   * aplica solo al cómputo del indicador CONEAU; no aplica a este bloque operacional del tablero.
   */
  private async calcularDatosMinimosDocentes(facultadId: string): Promise<BloqueDatosMinimosDocentes> {
    const ACCION_SUGERIDA =
      'Revisar y completar los datos mínimos requeridos en las fichas de los docentes observados.';

    const rows = await this.prisma.vinculacionCatedra.findMany({
      where: {
        facultadId,
        estado: 'APROBADA',
        docente: { activo: true },
      },
      select: {
        docenteId: true,
        docente: {
          select: {
            nombre: true,
            apellido: true,
            tituloGrado: true,
            areaDisciplinarId: true,
            subareaId: true,
            fechaNacimiento: true,
            sexo: true,
            cuit: true,
            tipoDocumento: true,
          },
        },
      },
      orderBy: [{ docenteId: 'asc' }],
    });

    // Deduplicate by docenteId — keep first occurrence
    const seen = new Set<string>();
    const docentes: typeof rows = [];
    for (const r of rows) {
      if (!seen.has(r.docenteId)) {
        seen.add(r.docenteId);
        docentes.push(r);
      }
    }

    if (docentes.length === 0) {
      return {
        totalDocentes: 0,
        totalConObservaciones: 0,
        docentesConObservaciones: [],
        prioridad: 'MEDIA',
        accionSugerida: ACCION_SUGERIDA,
        estadoCalculo: EstadoCalculo.NO_APLICA,
      };
    }

    const docentesConObservaciones: DocenteConDatosMinimosFaltantes[] = [];

    for (const r of docentes) {
      const d = r.docente;
      const nombre = `${d.apellido}, ${d.nombre}`.trim();
      const faltantes: ItemFichaR12[] = [];

      // C1: datos personales (R12-DP-01)
      if (!d.sexo?.trim()) faltantes.push('sexo');
      if (!d.fechaNacimiento) faltantes.push('fechaNacimiento');
      const esPassport = (d.tipoDocumento ?? 'DNI').toUpperCase() === 'PASAPORTE';
      if (!esPassport && !d.cuit?.trim()) faltantes.push('cuit');

      // C2: formación de grado con detalle de subcampos
      faltantes.push(...evaluarC2Faltantes(d.tituloGrado ?? null));

      // C3: área y subárea disciplinar
      if (!d.areaDisciplinarId) faltantes.push('areaDisciplinar');
      if (!d.subareaId) faltantes.push('subarea');

      if (faltantes.length > 0) {
        docentesConObservaciones.push({ docenteId: r.docenteId, nombre, faltantes });
      }
    }

    docentesConObservaciones.sort((a, b) => {
      const c = a.nombre.localeCompare(b.nombre, 'es');
      return c !== 0 ? c : a.docenteId.localeCompare(b.docenteId);
    });

    return {
      totalDocentes: docentes.length,
      totalConObservaciones: docentesConObservaciones.length,
      docentesConObservaciones,
      prioridad: 'MEDIA',
      accionSugerida: ACCION_SUGERIDA,
      estadoCalculo: EstadoCalculo.CALCULADO,
    };
  }
}
