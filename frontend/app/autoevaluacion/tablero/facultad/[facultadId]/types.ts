import type { ItemFichaR12 } from '../../../r12-labels';

export type EstadoCalculo = 'CALCULADO' | 'PARCIAL' | 'NO_DETERMINABLE' | 'NO_APLICA';
export type PrioridadAlerta = 'ALTA' | 'MEDIA' | 'INFORMATIVA';

// ── Bloque 1 — Composición ────────────────────────────────────────────────────

export interface DistribucionCarreraFacultad {
  carreraId: string;
  nombreCarrera: string;
  totalDocentes: number;
  totalCargos: number;
}

export interface BloqueComposicion {
  totalDocentes: number;
  totalCargosP: number;
  totalCargosA: number;
  totalCargosOtros: number;
  totalCargos: number;
  relacionProfesoresAuxiliares: number | null;
  docentesConDesignacionRegular: number;
  porcentajeDesignacionRegular: number | null;
  cargosRegulares: number;
  cargosInterinos: number;
  cargosContratados: number;
  porCarrera: DistribucionCarreraFacultad[];
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 2 — Formación ──────────────────────────────────────────────────────

export interface BloqueFormacion {
  totalDocentes: number;
  conTituloGrado: number;
  conTituloPosgrado: number;
  sinTituloGrado: number;
  sinTituloPosgrado: number;
  completitudPromedio: number | null;
  docentesDoctorado: number;
  docentesMaestria: number;
  docentesEspecializacion: number;
  docentesSinPosgrado: number;
  docentesPosgradoIndeterminado: number;
  porcentajeConPosgrado: number | null;
  porcentajeDoctorado: number | null;
  porcentajeMaestria: number | null;
  porcentajeEspecializacion: number | null;
  porcentajeSinPosgrado: number | null;
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 3 — Investigación y vinculación ────────────────────────────────────

export interface BloqueInvestigacion {
  totalDocentes: number;
  conProyectoInvestigacion: number;
  conActividadExtension: number;
  conAmbasActividades: number;
  sinNinguna: number;
  porcentajeConInvestigacion: number | null;
  porcentajeConVinculacion: number | null;
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 4 — Dedicaciones ───────────────────────────────────────────────────

export interface DocenteBajaDedicacion {
  docenteId: string;
  nombre: string;
  dedicacionTotal: number;
}

export interface BloqueDedicaciones {
  totalDocentes: number;
  umbral: number;
  totalBajaDedicacion: number;
  totalSinDatos: number;
  enAlerta: DocenteBajaDedicacion[];
  dedicacionTotalPromedio: number | null;
  totalSuperanTopeSemanal: number | null;
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 5 — Carga académica ────────────────────────────────────────────────

export interface DocenteSobreasignadoFacultad {
  docenteId: string;
  nombre: string;
  nMaterias: number;
  exceso: number;
}

export interface BloqueCargaAcademica {
  totalDocentes: number;
  limiteMaxMat: number | null;
  totalSobreasignados: number;
  sobreasignados: DocenteSobreasignadoFacultad[];
  totalDocentesResponsablesCatedra: number;
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 6 — Distribución de materias por docente (R-06) ───────────────────

export interface BloqueDistribucionMaterias {
  totalDocentes: number;
  promedio: number | null;
  mediana: number | null;
  maximo: number | null;
  distribucion: { docenteId: string; nombre: string; nMaterias: number }[];
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 7 — Tope horario semanal (R-03) ───────────────────────────────────

export interface DocenteAlertaR03Facultad {
  docenteId: string;
  nombre: string;
  horasDocencia: number;
  horasGestion: number;
  horasNoAcademico: number;
  usoTope: number;
  exceso: number;
}

export interface BloqueTopeHorario {
  totalDocentes: number;
  limite: number | null;
  totalEnAlerta: number;
  enAlerta: DocenteAlertaR03Facultad[];
  totalNoDeterminables: number;
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 8 — Vinculaciones sin aceptar ─────────────────────────────────────

export type EstadoVinculacionSinAceptar = 'PENDIENTE_DE_APROBACION' | 'RECHAZADA';

export interface VinculacionSinAceptarDetalle {
  vinculacionId: string;
  estado: EstadoVinculacionSinAceptar;
  materiaNombre: string | null;
  carreraNombre: string | null;
  planEstudioId: string;
}

export interface DocenteConVinculacionesSinAceptar {
  docenteId: string;
  nombre: string;
  totalVinculaciones: number;
  vinculaciones: VinculacionSinAceptarDetalle[];
}

export interface BloqueVinculacionesSinAceptar {
  totalDocentes: number;
  totalDocentesConAlerta: number;
  docentesConAlerta: DocenteConVinculacionesSinAceptar[];
  prioridad: PrioridadAlerta;
  accionSugerida: string;
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 9 — Datos mínimos docentes (R-12) ─────────────────────────────────

export interface DocenteConDatosMinimosFaltantes {
  docenteId: string;
  nombre: string;
  faltantes: ItemFichaR12[];
}

export interface BloqueDatosMinimosDocentes {
  totalDocentes: number;
  totalConObservaciones: number;
  docentesConObservaciones: DocenteConDatosMinimosFaltantes[];
  prioridad: PrioridadAlerta;
  accionSugerida: string;
  estadoCalculo: EstadoCalculo;
}

// ── Bloque 10 — Baja dedicación docente (R-10) ───────────────────────────────

export interface BloqueBajaDedicacionDocente {
  totalDocentes: number;
  totalConBajaDedicacion: number;
  totalSinDatos: number;
  umbral: number;
  docentesConBajaDedicacion: DocenteBajaDedicacion[];
  prioridad: PrioridadAlerta;
  accionSugerida: string;
  estadoCalculo: EstadoCalculo;
}

// ── Respuesta del endpoint ────────────────────────────────────────────────────

export interface TablroFacultadResponse {
  facultadId: string;
  fechaEvaluacion: string;
  composicion: BloqueComposicion;
  formacion: BloqueFormacion;
  investigacion: BloqueInvestigacion;
  dedicaciones: BloqueDedicaciones;
  cargaAcademica: BloqueCargaAcademica;
  distribucionMaterias: BloqueDistribucionMaterias;
  topeHorario: BloqueTopeHorario;
  vinculacionesSinAceptar: BloqueVinculacionesSinAceptar;
  datosMinimosDocentes: BloqueDatosMinimosDocentes;
  bajaDedicacionDocente: BloqueBajaDedicacionDocente;
  estadoGeneralCalculo: EstadoCalculo;
}
