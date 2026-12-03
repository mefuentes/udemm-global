import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ScopeService } from '../../scopes/scope.service';
import { JERARQUIA_POSGRADO, NOMBRE_POSGRADO } from '../catalogo/tipo-posgrado.service';
import { calcularDesglosePosgrado, normalizarTipoPosgrado } from './desglose-posgrado.utils';

type NombrePosgrado = typeof NOMBRE_POSGRADO[keyof typeof NOMBRE_POSGRADO];

const ROLES_DIAGNOSTICO = new Set([
  'ADMINISTRADOR_SISTEMA',
  'SECRETARIA_ACADEMICA',
  'RECTORADO',
  'DECANO',
  'DIRECTOR_CARRERA',
]);

export type EstadoTitulo =
  | 'RECONOCIDO'
  | 'TIPO_AUSENTE'
  | 'TIPO_VACIO'
  | 'TIPO_NO_RECONOCIDO';

export type EstadoDocente =
  | 'CLASIFICADO_DOCTORADO'
  | 'CLASIFICADO_MAESTRIA'
  | 'CLASIFICADO_ESPECIALIZACION'
  | 'SIN_NIVEL_RECONOCIDO'
  | 'SIN_TITULOPOSGRADO'
  | 'JSON_INVALIDO'
  | 'ESTRUCTURA_INVALIDA'
  | 'ARRAY_VACIO';

export interface TituloAnalizadoDto {
  indice: number;
  tipo: string | null;
  tipoId: string | null;
  tipoNormalizado: string;
  estadoTitulo: EstadoTitulo;
  nivelReconocido: NombrePosgrado | null;
  catalogoNombre: string | null;
  conflicto: boolean;
}

export interface DocenteDiagnosticoDto {
  docenteId: string;
  tipoPosgradoFkId: string | null;
  tipoPosgradoFkNombre: string | null;
  estadoDocente: EstadoDocente;
  maxNivelReconocido: NombrePosgrado | null;
  titulosAnalizados: TituloAnalizadoDto[];
}

export interface ResumenEstadosDto {
  clasificados: number;
  sinNivelReconocido: number;
  sinTituloPosgrado: number;
  jsonInvalido: number;
  arrayVacio: number;
  estructuraInvalida: number;
}

export interface ConsistenciaDto {
  verificada: boolean;
  divergencia: boolean;
}

export interface DiagnosticoPosgradoDto {
  versionBackend: { commit: string | null; fuente: 'RENDER_GIT_COMMIT' | 'NO_DISPONIBLE' };
  carreraId: string;
  totalDocentesElegibles: number;
  resultadoFuncional: {
    doctorado: number;
    maestria: number;
    especializacion: number;
    conPosgrado: number;
  };
  consistencia: ConsistenciaDto;
  docentes: DocenteDiagnosticoDto[];
  resumenEstados: ResumenEstadosDto;
}

// ── Discriminated union para resultado del análisis de títulos ────────────────

type AnalizarTitulosError = {
  ok: false;
  estadoDocente: 'JSON_INVALIDO' | 'ESTRUCTURA_INVALIDA' | 'ARRAY_VACIO';
};

type AnalizarTitulosOk = {
  ok: true;
  titulosAnalizados: TituloAnalizadoDto[];
  maxNivelReconocido: NombrePosgrado | null;
  estadoDocente:
    | 'CLASIFICADO_DOCTORADO'
    | 'CLASIFICADO_MAESTRIA'
    | 'CLASIFICADO_ESPECIALIZACION'
    | 'SIN_NIVEL_RECONOCIDO';
};

function analizarTitulos(
  tituloPosgrado: string,
  catalogoPorId: Map<string, { nombre: string }>,
): AnalizarTitulosOk | AnalizarTitulosError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(tituloPosgrado);
  } catch {
    return { ok: false, estadoDocente: 'JSON_INVALIDO' };
  }

  if (!Array.isArray(parsed)) return { ok: false, estadoDocente: 'ESTRUCTURA_INVALIDA' };
  if (parsed.length === 0) return { ok: false, estadoDocente: 'ARRAY_VACIO' };

  const titulosAnalizados: TituloAnalizadoDto[] = [];

  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i] as unknown;

    if (typeof item !== 'object' || item === null) {
      titulosAnalizados.push({
        indice: i,
        tipo: null,
        tipoId: null,
        tipoNormalizado: '',
        estadoTitulo: 'TIPO_AUSENTE',
        nivelReconocido: null,
        catalogoNombre: null,
        conflicto: false,
      });
      continue;
    }

    const rec = item as Record<string, unknown>;

    const tipoRaw: unknown = 'tipo' in rec ? rec.tipo : undefined;
    const tipoStr: string | null =
      tipoRaw !== undefined && tipoRaw !== null ? String(tipoRaw) : null;
    const tipoNorm = normalizarTipoPosgrado(tipoRaw);

    const tipoIdRaw: unknown = 'tipoId' in rec ? rec.tipoId : undefined;
    const tipoId: string | null =
      tipoIdRaw !== undefined && tipoIdRaw !== null ? String(tipoIdRaw) : null;

    let estadoTitulo: EstadoTitulo;
    let nivelReconocido: NombrePosgrado | null = null;

    if (tipoRaw === undefined || tipoRaw === null) {
      estadoTitulo = 'TIPO_AUSENTE';
    } else if (tipoNorm === '') {
      estadoTitulo = 'TIPO_VACIO';
    } else {
      const matchedNivel = JERARQUIA_POSGRADO.find(n => n === tipoNorm) ?? null;
      if (matchedNivel) {
        estadoTitulo = 'RECONOCIDO';
        nivelReconocido = matchedNivel;
      } else {
        estadoTitulo = 'TIPO_NO_RECONOCIDO';
      }
    }

    const catalogoEntry = tipoId ? (catalogoPorId.get(tipoId) ?? null) : null;
    const catalogoNombre = catalogoEntry?.nombre ?? null;

    let conflicto = false;
    if (nivelReconocido && catalogoNombre) {
      const nivelPorCatalogo =
        JERARQUIA_POSGRADO.find(n => n === normalizarTipoPosgrado(catalogoNombre)) ?? null;
      conflicto = nivelPorCatalogo !== null && nivelPorCatalogo !== nivelReconocido;
    }

    titulosAnalizados.push({
      indice: i,
      tipo: tipoStr,
      tipoId,
      tipoNormalizado: tipoNorm,
      estadoTitulo,
      nivelReconocido,
      catalogoNombre,
      conflicto,
    });
  }

  let maxNivelReconocido: NombrePosgrado | null = null;
  for (const nivel of JERARQUIA_POSGRADO) {
    if (titulosAnalizados.some(t => t.nivelReconocido === nivel)) {
      maxNivelReconocido = nivel;
      break;
    }
  }

  let estadoDocente: AnalizarTitulosOk['estadoDocente'];
  if (maxNivelReconocido === NOMBRE_POSGRADO.DOCTORADO) {
    estadoDocente = 'CLASIFICADO_DOCTORADO';
  } else if (maxNivelReconocido === NOMBRE_POSGRADO.MAESTRIA) {
    estadoDocente = 'CLASIFICADO_MAESTRIA';
  } else if (maxNivelReconocido === NOMBRE_POSGRADO.ESPECIALIZACION) {
    estadoDocente = 'CLASIFICADO_ESPECIALIZACION';
  } else {
    estadoDocente = 'SIN_NIVEL_RECONOCIDO';
  }

  return { ok: true, titulosAnalizados, maxNivelReconocido, estadoDocente };
}

@Injectable()
export class TablroCarreraDiagnosticoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  async diagnosticarPosgrado(
    carreraId: string,
    usuarioId: string,
    rolNombre: string,
  ): Promise<DiagnosticoPosgradoDto> {
    // ── Autorización ─────────────────────────────────────────────────────────
    if (!ROLES_DIAGNOSTICO.has(rolNombre)) {
      throw new ForbiddenException('Rol sin acceso al diagnóstico de posgrados');
    }

    const carrera = await this.prisma.carrera.findUnique({
      where: { id: carreraId },
      select: { id: true },
    });
    if (!carrera) throw new NotFoundException(`Carrera ${carreraId} no encontrada`);

    const tieneScope = await this.scope.tieneScopeCarrera(usuarioId, rolNombre, carreraId);
    if (!tieneScope) throw new ForbiddenException('Acceso fuera del scope autorizado');

    // ── Versión del backend ───────────────────────────────────────────────────
    const commitEnv = process.env['RENDER_GIT_COMMIT'] ?? null;
    const versionBackend = {
      commit: commitEnv,
      fuente: commitEnv ? ('RENDER_GIT_COMMIT' as const) : ('NO_DISPONIBLE' as const),
    };

    // ── Catálogo (consulta única) ─────────────────────────────────────────────
    const tiposPosgrado = await this.prisma.tipoPosgrado.findMany({
      select: { id: true, nombre: true },
    });
    const catalogoPorId = new Map<string, { nombre: string }>(
      tiposPosgrado.map(t => [t.id, { nombre: t.nombre }]),
    );

    // ── Universo idéntico al clasificador funcional ───────────────────────────
    const vincsDistinct = await this.prisma.vinculacionCatedra.findMany({
      where: { carreraId, estado: 'APROBADA', docente: { activo: true } },
      select: { docenteId: true },
      distinct: ['docenteId'],
    });

    const docenteIds = vincsDistinct.map((v: { docenteId: string }) => v.docenteId);

    const docentesRaw = await this.prisma.docente.findMany({
      where: { id: { in: docenteIds } },
      select: {
        id: true,
        tituloPosgrado: true,
        tipoPosgradoId: true,
      },
      orderBy: [{ id: 'asc' }],
    });

    // ── Resultado funcional de referencia (clasificador real) ─────────────────
    const refFuncional = calcularDesglosePosgrado(docentesRaw);
    const conPosgradoRef = refFuncional.doctorado + refFuncional.maestria + refFuncional.especializacion;

    // ── Análisis individual ───────────────────────────────────────────────────
    const docentes: DocenteDiagnosticoDto[] = [];
    let cntDoctorado = 0;
    let cntMaestria = 0;
    let cntEspecializacion = 0;
    let cntSinNivel = 0;
    let cntSinTitulo = 0;
    let cntJsonInvalido = 0;
    let cntArrayVacio = 0;
    let cntEstructuraInvalida = 0;

    for (const d of docentesRaw) {
      const fkNombre = d.tipoPosgradoId
        ? (catalogoPorId.get(d.tipoPosgradoId)?.nombre ?? null)
        : null;

      if (!d.tituloPosgrado) {
        cntSinTitulo++;
        docentes.push({
          docenteId: d.id,
          tipoPosgradoFkId: d.tipoPosgradoId,
          tipoPosgradoFkNombre: fkNombre,
          estadoDocente: 'SIN_TITULOPOSGRADO',
          maxNivelReconocido: null,
          titulosAnalizados: [],
        });
        continue;
      }

      const resultado = analizarTitulos(d.tituloPosgrado, catalogoPorId);

      if (!resultado.ok) {
        if (resultado.estadoDocente === 'JSON_INVALIDO')            cntJsonInvalido++;
        else if (resultado.estadoDocente === 'ESTRUCTURA_INVALIDA') cntEstructuraInvalida++;
        else                                                        cntArrayVacio++;

        docentes.push({
          docenteId: d.id,
          tipoPosgradoFkId: d.tipoPosgradoId,
          tipoPosgradoFkNombre: fkNombre,
          estadoDocente: resultado.estadoDocente,
          maxNivelReconocido: null,
          titulosAnalizados: [],
        });
        continue;
      }

      const { titulosAnalizados, maxNivelReconocido, estadoDocente } = resultado;

      if (estadoDocente === 'CLASIFICADO_DOCTORADO')          cntDoctorado++;
      else if (estadoDocente === 'CLASIFICADO_MAESTRIA')       cntMaestria++;
      else if (estadoDocente === 'CLASIFICADO_ESPECIALIZACION') cntEspecializacion++;
      else                                                     cntSinNivel++;

      docentes.push({
        docenteId: d.id,
        tipoPosgradoFkId: d.tipoPosgradoId,
        tipoPosgradoFkNombre: fkNombre,
        estadoDocente,
        maxNivelReconocido,
        titulosAnalizados,
      });
    }

    // ── Conciliación funcional ────────────────────────────────────────────────
    const divergencia =
      refFuncional.doctorado !== cntDoctorado ||
      refFuncional.maestria  !== cntMaestria  ||
      refFuncional.especializacion !== cntEspecializacion;

    return {
      versionBackend,
      carreraId,
      totalDocentesElegibles: docentesRaw.length,
      resultadoFuncional: {
        doctorado: refFuncional.doctorado,
        maestria: refFuncional.maestria,
        especializacion: refFuncional.especializacion,
        conPosgrado: conPosgradoRef,
      },
      consistencia: { verificada: true, divergencia },
      docentes,
      resumenEstados: {
        clasificados: cntDoctorado + cntMaestria + cntEspecializacion,
        sinNivelReconocido: cntSinNivel,
        sinTituloPosgrado: cntSinTitulo,
        jsonInvalido: cntJsonInvalido,
        arrayVacio: cntArrayVacio,
        estructuraInvalida: cntEstructuraInvalida,
      },
    };
  }
}
