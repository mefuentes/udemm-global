'use client';

import Link from 'next/link';
import type {
  TablroFacultadResponse,
  EstadoCalculo,
  PrioridadAlerta,
  BloqueTopeHorario,
  BloqueVinculacionesSinAceptar,
  BloqueCargaAcademica,
  BloqueDatosMinimosDocentes,
  BloqueBajaDedicacionDocente,
} from '../types';
import { ITEM_FICHA_LABEL } from '../../../../r12-labels';

// ── Helpers ───────────────────────────────────────────────────────────────────

function estadoCls(ec: EstadoCalculo): string {
  if (ec === 'CALCULADO')       return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (ec === 'PARCIAL')         return 'bg-amber-50 text-amber-700 border-amber-200';
  if (ec === 'NO_DETERMINABLE') return 'bg-slate-100 text-slate-600 border-slate-200';
  return 'bg-sky-50 text-sky-700 border-sky-200';
}

function estadoLabel(ec: EstadoCalculo): string {
  return ec.replace(/_/g, ' ');
}

function prioridadCls(p: PrioridadAlerta): string {
  if (p === 'ALTA')  return 'bg-red-50 text-red-700 border-red-200';
  if (p === 'MEDIA') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-sky-50 text-sky-700 border-sky-200';
}

// ── Componentes compartidos ───────────────────────────────────────────────────

function EstadoBadge({ ec }: { ec: EstadoCalculo }) {
  return (
    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${estadoCls(ec)}`}>
      {estadoLabel(ec)}
    </span>
  );
}

function PrioridadBadge({ prioridad }: { prioridad: PrioridadAlerta }) {
  return (
    <span className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border whitespace-nowrap flex-shrink-0 ${prioridadCls(prioridad)}`}>
      {prioridad}
    </span>
  );
}

function CabeceraAlerta({ id, titulo, prioridad }: { id: string; titulo: string; prioridad: PrioridadAlerta }) {
  return (
    <div className="flex items-center gap-2 mb-3 flex-wrap">
      <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/10 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/15 flex-shrink-0">
        {id}
      </span>
      <span className="text-xs font-semibold text-slate-700 flex-1 min-w-0 leading-tight">{titulo}</span>
      <PrioridadBadge prioridad={prioridad} />
    </div>
  );
}

function ContadorDocentes({ observados, total, destaca }: { observados: number; total: number; destaca: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 border text-center ${destaca ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Observados</p>
      <p className={`text-sm font-bold tabular-nums leading-none ${destaca ? 'text-red-700' : 'text-slate-700'}`}>
        {observados} <span className="font-normal text-slate-400 text-xs">/ {total}</span>
      </p>
    </div>
  );
}

function MsgSinCasos() {
  return (
    <p className="mt-2 text-xs text-emerald-700 flex items-center gap-1.5">
      <span>✓</span> Sin observaciones detectadas.
    </p>
  );
}

function MsgNoDeterminable({ texto }: { texto: string }) {
  return <p className="mt-2 text-[11px] text-slate-500 italic">{texto}</p>;
}

function MsgNoAplica({ texto }: { texto: string }) {
  return (
    <p className="mt-2 text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded-lg p-2">{texto}</p>
  );
}

function PieAlerta({ accion, ec }: { accion: string; ec: EstadoCalculo }) {
  return (
    <div className="flex items-start justify-between mt-3 pt-2 border-t border-slate-100 gap-2 flex-wrap">
      <p className="text-[10px] text-slate-500 flex-1 leading-snug">
        <span className="font-semibold">Acción sugerida:</span> {accion}
      </p>
      <EstadoBadge ec={ec} />
    </div>
  );
}

function SummaryToggle({ label }: { label: string }) {
  return (
    <summary className="cursor-pointer text-[11px] font-semibold text-[#0f4c81] hover:text-[#0f4c81]/70 select-none list-none flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f4c81]/40 rounded">
      <span className="inline-block transition-transform group-open:rotate-90" aria-hidden>▶</span>
      {label}
    </summary>
  );
}

function TarjetaNoDisponible({ id, titulo }: { id: string; titulo: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/10 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/15">{id}</span>
        <span className="text-xs font-semibold text-slate-700">{titulo}</span>
      </div>
      <p className="text-[11px] text-slate-400 italic">Información no disponible.</p>
    </div>
  );
}

// ── R-03 — Tope horario semanal ───────────────────────────────────────────────

const ACCION_R03 = 'Revisar la distribución de la carga horaria de los docentes que superan el tope semanal establecido.';

function TarjetaR03({ tope }: { tope: BloqueTopeHorario }) {
  const ec = tope.estadoCalculo;
  const PRIORIDAD: PrioridadAlerta = 'ALTA';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col min-h-[180px]">
      <CabeceraAlerta id="R-03" titulo="Tope horario semanal" prioridad={PRIORIDAD} />

      {ec === 'NO_APLICA' ? (
        <MsgNoAplica texto="Sin plantel activo para evaluar el tope horario." />
      ) : ec === 'NO_DETERMINABLE' ? (
        <MsgNoDeterminable texto="No fue posible determinar el tope. Verificar la configuración del parámetro P-01." />
      ) : (
        <div className="flex-1">
          <div className="grid grid-cols-2 gap-2 mb-2">
            <ContadorDocentes
              observados={tope.totalEnAlerta}
              total={tope.totalDocentes}
              destaca={tope.totalEnAlerta > 0}
            />
            <div className="rounded-lg px-3 py-2 border border-slate-200 bg-slate-50 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Límite P-01</p>
              <p className="text-sm font-bold text-slate-700">{tope.limite !== null ? `${tope.limite} h` : '—'}</p>
            </div>
          </div>
          {tope.totalNoDeterminables > 0 && (
            <p className="text-[11px] text-slate-500 italic mb-1">
              {tope.totalNoDeterminables} docente{tope.totalNoDeterminables !== 1 ? 's' : ''} sin datos suficientes.
            </p>
          )}
          {tope.totalEnAlerta === 0 ? (
            <MsgSinCasos />
          ) : tope.enAlerta.length > 0 && (
            <details className="mt-2 group">
              <SummaryToggle label={`Ver detalle (${tope.enAlerta.length})`} />
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-100">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="text-left px-2 py-1.5 font-semibold text-slate-500">Docente</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-slate-500 whitespace-nowrap">Docen.</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-slate-500 whitespace-nowrap">Gest.</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-slate-500 whitespace-nowrap">No ac.</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-slate-500 whitespace-nowrap">Uso</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-red-500 whitespace-nowrap">Exc.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {tope.enAlerta.map(d => (
                      <tr key={d.docenteId} className="hover:bg-slate-50/60">
                        <td className="px-2 py-1.5">
                          <Link href={`/autoevaluacion/ficha-docente/${d.docenteId}`} className="hover:underline text-[#0f4c81] text-xs">
                            {d.nombre}
                          </Link>
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{d.horasDocencia}h</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{d.horasGestion}h</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{d.horasNoAcademico}h</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{d.usoTope}h</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-red-600 font-semibold">+{d.exceso}h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}

      <div className="mt-auto">
        <PieAlerta accion={ACCION_R03} ec={ec} />
      </div>
    </div>
  );
}

// ── B-08 — Vinculaciones sin aceptar ─────────────────────────────────────────

const ESTADO_VINC_LABEL: Record<string, string> = {
  PENDIENTE_DE_APROBACION: 'Pendiente',
  RECHAZADA: 'Rechazada',
};

const ESTADO_VINC_CLS: Record<string, string> = {
  PENDIENTE_DE_APROBACION: 'bg-amber-50 text-amber-700 border-amber-200',
  RECHAZADA: 'bg-red-50 text-red-700 border-red-200',
};

function TarjetaVinculaciones({ vinc }: { vinc: BloqueVinculacionesSinAceptar }) {
  const ec = vinc.estadoCalculo;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col min-h-[180px]">
      <CabeceraAlerta id="B-08" titulo="Vinculaciones sin aceptar" prioridad={vinc.prioridad} />

      {ec === 'NO_APLICA' ? (
        <MsgNoAplica texto="Sin vinculaciones pendientes o rechazadas." />
      ) : ec === 'NO_DETERMINABLE' ? (
        <MsgNoDeterminable texto="No fue posible determinar el estado de las vinculaciones." />
      ) : (
        <div className="flex-1">
          <ContadorDocentes
            observados={vinc.totalDocentesConAlerta}
            total={vinc.totalDocentes}
            destaca={vinc.totalDocentesConAlerta > 0}
          />
          {vinc.totalDocentesConAlerta === 0 ? (
            <MsgSinCasos />
          ) : vinc.docentesConAlerta.length > 0 && (
            <details className="mt-3 group">
              <SummaryToggle label={`Ver detalle (${vinc.docentesConAlerta.length} docente${vinc.docentesConAlerta.length !== 1 ? 's' : ''})`} />
              <div className="mt-2 space-y-1.5 max-h-56 overflow-y-auto">
                {vinc.docentesConAlerta.map(d => (
                  <div key={d.docenteId} className="rounded-lg border border-slate-100 overflow-hidden">
                    <div className="flex items-center gap-2 px-2 py-1.5 bg-slate-50 border-b border-slate-100">
                      <Link
                        href={`/autoevaluacion/ficha-docente/${d.docenteId}`}
                        className="text-xs font-semibold text-[#0f4c81] hover:underline flex-1 truncate"
                      >
                        {d.nombre}
                      </Link>
                      <span className="text-[10px] text-slate-400 flex-shrink-0">{d.totalVinculaciones} vinc.</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {d.vinculaciones.map(v => (
                        <div key={v.vinculacionId} className="px-2 py-1 flex items-start gap-2 flex-wrap">
                          <span className={`flex-shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border ${ESTADO_VINC_CLS[v.estado] ?? 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                            {ESTADO_VINC_LABEL[v.estado] ?? v.estado}
                          </span>
                          <span className="text-[11px] text-slate-700 flex-1 min-w-0 leading-snug">
                            {v.materiaNombre ?? <em className="text-slate-400">Sin materia</em>}
                            {v.carreraNombre && (
                              <span className="text-slate-400"> — {v.carreraNombre}</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      <div className="mt-auto">
        <PieAlerta accion={vinc.accionSugerida} ec={ec} />
      </div>
    </div>
  );
}

// ── R-07 — Sobreasignación de materias ───────────────────────────────────────

const ACCION_R07 = 'Redistribuir materias dentro del plantel para equilibrar la carga académica.';

function TarjetaR07({ carga }: { carga: BloqueCargaAcademica }) {
  const ec = carga.estadoCalculo;
  const PRIORIDAD: PrioridadAlerta = 'MEDIA';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col min-h-[180px]">
      <CabeceraAlerta id="R-07" titulo="Sobreasignación de materias" prioridad={PRIORIDAD} />

      {ec === 'NO_APLICA' ? (
        <MsgNoAplica texto="Sin plantel activo." />
      ) : ec === 'NO_DETERMINABLE' ? (
        <MsgNoDeterminable texto="El parámetro P-03 (máximo de materias) no está configurado." />
      ) : (
        <div className="flex-1">
          <div className="grid grid-cols-2 gap-2 mb-2">
            <ContadorDocentes
              observados={carga.totalSobreasignados}
              total={carga.totalDocentes}
              destaca={carga.totalSobreasignados > 0}
            />
            <div className="rounded-lg px-3 py-2 border border-slate-200 bg-slate-50 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Límite P-03</p>
              <p className="text-sm font-bold text-slate-700">{carga.limiteMaxMat ?? '—'}</p>
            </div>
          </div>
          {carga.totalSobreasignados === 0 ? (
            <MsgSinCasos />
          ) : carga.sobreasignados.length > 0 && (
            <details className="mt-2 group">
              <SummaryToggle label={`Ver detalle (${carga.sobreasignados.length})`} />
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-100">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="text-left px-2 py-1.5 font-semibold text-slate-500">Docente</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-slate-500">Mat.</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-red-500">Exc.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {carga.sobreasignados.map(d => (
                      <tr key={d.docenteId} className="hover:bg-slate-50/60">
                        <td className="px-2 py-1.5">
                          <Link href={`/autoevaluacion/ficha-docente/${d.docenteId}`} className="hover:underline text-[#0f4c81] text-xs">
                            {d.nombre}
                          </Link>
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{d.nMaterias}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-red-600 font-semibold">+{d.exceso}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}

      <div className="mt-auto">
        <PieAlerta accion={ACCION_R07} ec={ec} />
      </div>
    </div>
  );
}

// ── R-12 — Datos mínimos docentes ────────────────────────────────────────────

function TarjetaR12({ datos }: { datos: BloqueDatosMinimosDocentes }) {
  const ec = datos.estadoCalculo;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col min-h-[180px]">
      <CabeceraAlerta id="R-12" titulo="Datos mínimos docentes" prioridad={datos.prioridad} />

      {ec === 'NO_APLICA' ? (
        <MsgNoAplica texto="Sin plantel activo." />
      ) : ec === 'NO_DETERMINABLE' ? (
        <MsgNoDeterminable texto="No fue posible evaluar la completitud de las fichas." />
      ) : (
        <div className="flex-1">
          <ContadorDocentes
            observados={datos.totalConObservaciones}
            total={datos.totalDocentes}
            destaca={datos.totalConObservaciones > 0}
          />
          {datos.totalConObservaciones === 0 ? (
            ec === 'PARCIAL' ? (
              <p className="mt-2 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                Sin observaciones determinadas. Puede haber docentes con información incompleta.
              </p>
            ) : (
              <MsgSinCasos />
            )
          ) : datos.docentesConObservaciones.length > 0 && (
            <details className="mt-3 group">
              <SummaryToggle label={`Ver detalle (${datos.docentesConObservaciones.length} docente${datos.docentesConObservaciones.length !== 1 ? 's' : ''})`} />
              <div className="mt-2 space-y-1.5 max-h-56 overflow-y-auto">
                {datos.docentesConObservaciones.map(d => (
                  <div key={d.docenteId} className="rounded-lg border border-slate-100 overflow-hidden">
                    <div className="flex items-center gap-2 px-2 py-1.5 bg-slate-50 border-b border-slate-100">
                      <Link
                        href={`/autoevaluacion/ficha-docente/${d.docenteId}`}
                        className="text-xs font-semibold text-[#0f4c81] hover:underline flex-1 truncate"
                      >
                        {d.nombre}
                      </Link>
                      <span className="text-[10px] text-slate-400 flex-shrink-0">
                        {d.faltantes.length} dato{d.faltantes.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="px-2 py-1.5 flex flex-wrap gap-1">
                      {d.faltantes.map(item => (
                        <span
                          key={item}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200"
                        >
                          {ITEM_FICHA_LABEL[item] ?? item}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      <div className="mt-auto">
        <PieAlerta accion={datos.accionSugerida} ec={ec} />
      </div>
    </div>
  );
}

// ── R-10 — Baja dedicación docente ───────────────────────────────────────────

const ADVERTENCIA_PARCIAL_R10 =
  'Resultados preliminares. La información incompleta puede afectar la clasificación de los docentes identificados.';

function TarjetaR10({ baja }: { baja: BloqueBajaDedicacionDocente }) {
  const ec = baja.estadoCalculo;
  const esParcial = ec === 'PARCIAL';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col min-h-[180px]">
      <CabeceraAlerta id="R-10" titulo="Baja dedicación docente" prioridad={baja.prioridad} />

      {ec === 'NO_APLICA' ? (
        <MsgNoAplica texto="Sin plantel activo." />
      ) : ec === 'NO_DETERMINABLE' ? (
        <MsgNoDeterminable texto="No fue posible determinar la dedicación de los docentes." />
      ) : (
        <div className="flex-1">
          <div className="grid grid-cols-2 gap-2 mb-2">
            <ContadorDocentes
              observados={baja.totalConBajaDedicacion}
              total={baja.totalDocentes}
              destaca={baja.totalConBajaDedicacion > 0 && !esParcial}
            />
            <div className="rounded-lg px-3 py-2 border border-slate-200 bg-slate-50 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Umbral P-02</p>
              <p className="text-sm font-bold text-slate-700">&lt; {baja.umbral} h</p>
            </div>
          </div>
          {baja.totalSinDatos > 0 && (
            <p className="text-[11px] text-slate-500 italic mb-1">
              {baja.totalSinDatos} docente{baja.totalSinDatos !== 1 ? 's' : ''} sin datos suficientes.
            </p>
          )}
          {esParcial && (
            <div className="mb-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-700 leading-snug">
              {ADVERTENCIA_PARCIAL_R10}
            </div>
          )}
          {baja.totalConBajaDedicacion === 0 && !esParcial ? (
            <MsgSinCasos />
          ) : baja.docentesConBajaDedicacion.length > 0 && (
            <details className="mt-1 group">
              <SummaryToggle label={`Ver detalle (${baja.docentesConBajaDedicacion.length})`} />
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-100">
                {esParcial && (
                  <div className="px-2 py-1.5 bg-amber-50 border-b border-amber-100 text-[10px] text-amber-700 leading-snug">
                    {ADVERTENCIA_PARCIAL_R10}
                  </div>
                )}
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="text-left px-2 py-1.5 font-semibold text-slate-500">Docente</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-amber-600 whitespace-nowrap">Hs. semanales</th>
                      <th className="text-right px-2 py-1.5 font-semibold text-slate-500">Umbral</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {baja.docentesConBajaDedicacion.map(d => (
                      <tr key={d.docenteId} className="hover:bg-slate-50/60">
                        <td className="px-2 py-1.5">
                          <Link href={`/autoevaluacion/ficha-docente/${d.docenteId}`} className="hover:underline text-[#0f4c81] text-xs">
                            {d.nombre}
                          </Link>
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-amber-700 font-semibold">{d.dedicacionTotal} h</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-slate-400">&lt; {baja.umbral} h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}

      <div className="mt-auto">
        <PieAlerta accion={baja.accionSugerida} ec={ec} />
      </div>
    </div>
  );
}

// ── Panel principal ───────────────────────────────────────────────────────────

export function PanelAlertasPermanentes({ dato }: { dato: TablroFacultadResponse }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
      <div className="flex items-center gap-2 mb-4">
        <span className="text-[11px] font-bold font-mono bg-amber-50 text-amber-700 px-2 py-0.5 rounded border border-amber-200">
          AR
        </span>
        <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
          Alertas permanentes
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {dato.topeHorario
          ? <TarjetaR03 tope={dato.topeHorario} />
          : <TarjetaNoDisponible id="R-03" titulo="Tope horario semanal" />}

        {dato.vinculacionesSinAceptar
          ? <TarjetaVinculaciones vinc={dato.vinculacionesSinAceptar} />
          : <TarjetaNoDisponible id="B-08" titulo="Vinculaciones sin aceptar" />}

        {dato.cargaAcademica
          ? <TarjetaR07 carga={dato.cargaAcademica} />
          : <TarjetaNoDisponible id="R-07" titulo="Sobreasignación de materias" />}

        {dato.datosMinimosDocentes
          ? <TarjetaR12 datos={dato.datosMinimosDocentes} />
          : <TarjetaNoDisponible id="R-12" titulo="Datos mínimos docentes" />}

        {dato.bajaDedicacionDocente
          ? <TarjetaR10 baja={dato.bajaDedicacionDocente} />
          : <TarjetaNoDisponible id="R-10" titulo="Baja dedicación docente" />}
      </div>
    </div>
  );
}
