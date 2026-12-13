import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ScopeService } from '../../scopes/scope.service';
import { ActualizarConfigPlanDto } from '../dto/actualizar-config-plan.dto';

@Injectable()
export class ConfigPlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  /**
   * Devuelve los umbrales horarios y la configuración de formación práctica de un Plan de Estudio.
   * Verifica scope sobre la carrera del plan.
   */
  async obtenerUmbrales(planEstudioId: string, usuarioId: string, rolNombre: string) {
    const plan = await this.cargarPlanConScope(planEstudioId, usuarioId, rolNombre);

    return {
      planEstudioId: plan.id,
      horasMinTotales: plan.horasMinTotales,
      horasMinCB: plan.horasMinCB,
      horasMinTB: plan.horasMinTB,
      horasMinTA: plan.horasMinTA,
      horasMinCTX: plan.horasMinCTX,
      requierePPS: plan.requierePPS,
      requierePI: plan.requierePI,
      porcentajeMinFormacion: plan.porcentajeMinFormacion,
      horasMinFormacionPractica: plan.horasMinFormacionPractica,
    };
  }

  /**
   * Actualiza los umbrales horarios y la configuración de formación práctica.
   * ADMIN, SECRETARIA y RECTORADO tienen acceso global.
   * DIRECTOR_CARRERA solo puede modificar planes de las carreras que tiene asignadas (verificado aquí).
   */
  async actualizarUmbrales(
    planEstudioId: string,
    dto: ActualizarConfigPlanDto,
    usuarioId: string,
    rolNombre: string,
  ) {
    const plan = await this.prisma.planEstudio.findUnique({
      where: { id: planEstudioId },
      select: { id: true, carreraId: true },
    });
    if (!plan) {
      // Anti-enumeración para roles territoriales
      if (rolNombre === 'DIRECTOR_CARRERA' || rolNombre === 'DECANO') throw new ForbiddenException();
      throw new NotFoundException(`Plan de estudio ${planEstudioId} no encontrado`);
    }

    await this.verificarScopeEscritura(plan.carreraId, usuarioId, rolNombre);

    // Solo actualiza los campos presentes en el DTO; undefined = sin cambio
    const data: Record<string, number | boolean | null | undefined> = {};
    if ('horasMinTotales' in dto) data['horasMinTotales'] = dto.horasMinTotales ?? null;
    if ('horasMinCB' in dto) data['horasMinCB'] = dto.horasMinCB ?? null;
    if ('horasMinTB' in dto) data['horasMinTB'] = dto.horasMinTB ?? null;
    if ('horasMinTA' in dto) data['horasMinTA'] = dto.horasMinTA ?? null;
    if ('horasMinCTX' in dto) data['horasMinCTX'] = dto.horasMinCTX ?? null;
    if ('requierePPS' in dto) data['requierePPS'] = dto.requierePPS ?? null;
    if ('requierePI' in dto) data['requierePI'] = dto.requierePI ?? null;
    if ('porcentajeMinFormacion' in dto) data['porcentajeMinFormacion'] = dto.porcentajeMinFormacion ?? null;
    if ('horasMinFormacionPractica' in dto) data['horasMinFormacionPractica'] = dto.horasMinFormacionPractica ?? null;

    if (Object.keys(data).length === 0) {
      return this.obtenerUmbralesSinScope(planEstudioId);
    }

    return this.prisma.planEstudio.update({
      where: { id: planEstudioId },
      data,
      select: {
        id: true,
        horasMinTotales: true,
        horasMinCB: true,
        horasMinTB: true,
        horasMinTA: true,
        horasMinCTX: true,
        requierePPS: true,
        requierePI: true,
        porcentajeMinFormacion: true,
        horasMinFormacionPractica: true,
      },
    });
  }

  /** Carga el plan y verifica scope del usuario. Lanza 404/403 según corresponda. */
  private async cargarPlanConScope(
    planEstudioId: string,
    usuarioId: string,
    rolNombre: string,
  ) {
    const plan = await this.prisma.planEstudio.findUnique({
      where: { id: planEstudioId },
      select: {
        id: true,
        carreraId: true,
        horasMinTotales: true,
        horasMinCB: true,
        horasMinTB: true,
        horasMinTA: true,
        horasMinCTX: true,
        requierePPS: true,
        requierePI: true,
        porcentajeMinFormacion: true,
        horasMinFormacionPractica: true,
      },
    });
    if (!plan) {
      // Roles territoriales no deben saber si el plan existe (anti-enumeración)
      if (rolNombre === 'DIRECTOR_CARRERA' || rolNombre === 'DECANO') throw new ForbiddenException();
      throw new NotFoundException(`Plan de estudio ${planEstudioId} no encontrado`);
    }

    const tieneScope = await this.scope.tieneScopeCarrera(usuarioId, rolNombre, plan.carreraId);
    if (!tieneScope) throw new ForbiddenException();

    return plan;
  }

  /**
   * Verifica scope de escritura para planes.
   * Globales (ADMIN/SECRETARIA/RECTORADO) pasan directamente.
   * DIRECTOR_CARRERA y DECANO necesitan scope sobre la carrera del plan.
   * Cualquier otro rol (defensivo) → 403.
   */
  private async verificarScopeEscritura(
    carreraId: string,
    usuarioId: string,
    rolNombre: string,
  ): Promise<void> {
    const GLOBALES = new Set(['ADMINISTRADOR_SISTEMA', 'SECRETARIA_ACADEMICA', 'RECTORADO']);
    if (GLOBALES.has(rolNombre)) return;

    if (rolNombre === 'DIRECTOR_CARRERA' || rolNombre === 'DECANO') {
      const tieneScope = await this.scope.tieneScopeCarrera(usuarioId, rolNombre, carreraId);
      if (!tieneScope) throw new ForbiddenException();
      return;
    }

    throw new ForbiddenException();
  }

  private async obtenerUmbralesSinScope(planEstudioId: string) {
    return this.prisma.planEstudio.findUniqueOrThrow({
      where: { id: planEstudioId },
      select: {
        id: true,
        horasMinTotales: true,
        horasMinCB: true,
        horasMinTB: true,
        horasMinTA: true,
        horasMinCTX: true,
        requierePPS: true,
        requierePI: true,
        porcentajeMinFormacion: true,
        horasMinFormacionPractica: true,
      },
    });
  }
}
