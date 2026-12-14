'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { apiFetch, mensajeErrorHttp } from '@/lib/api';
import type {
  EvaluacionBloqueIPL05,
  EstadoCalculo,
  FpResumenPlan,
  MateriaAlertaR14,
  ResultadoR11,
  ResultadoR13,
  ResultadoR14,
  TablroPlanResponse,
} from './types';

// ── Tipos para indicadores del plan (MOD-PDE-IND-01) ────────────────────────

type EstadoSemaforo = 'EN_ORDEN' | 'A_REVISAR' | 'REQUIERE_ACCION' | 'NO_DETERMINABLE';

interface IndicesPlanResponse {
  planEstudioId: string;
  completitud: {
    valor: number | null; estadoCalculo: EstadoCalculo;
    ap: number | null; rc: number | null;
    totalMaterias: number; materiasSinPrograma: number; materiasConResponsable: number;
  };
  consistencia: {
    valor: number | null; estadoCalculo: EstadoCalculo;
    aa: number | null; am: number | null;
  };
  semaforo: { estado: EstadoSemaforo; valorMinimo: number | null };
}
import type { HistorialAnalisis, ItemHistorial, MetadataEjecucion } from '../../analisis/analisis.types';

// ── Constantes ──────────────────────────────────────────────────────────────

const BLOQUE_NOMBRE: Record<string, string> = {
  CB:    'Ciencias Básicas (CB)',
  TB:    'Tecnologías Básicas (TB)',
  TA:    'Tecnologías Aplicadas (TA)',
  CTC:   'Cs. y Tec. Complementarias (CTC)',
  TOTAL: 'Total del plan',
};

// ── Helpers visuales ────────────────────────────────────────────────────────

function estadoCls(ec: EstadoCalculo): string {
  if (ec === 'CALCULADO')       return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (ec === 'PARCIAL')         return 'bg-amber-50 text-amber-700 border-amber-200';
  if (ec === 'NO_DETERMINABLE') return 'bg-slate-100 text-slate-600 border-slate-200';
  return 'bg-sky-50 text-sky-700 border-sky-200'; // NO_APLICA
}

function estadoLabel(ec: EstadoCalculo): string {
  return ec.replace(/_/g, ' ');
}

function formatFecha(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-AR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
}

// ── Iconos ──────────────────────────────────────────────────────────────────

const IcSpinner = ({ sm }: { sm?: boolean }) => (
  <span className={`inline-block rounded-full border-2 border-slate-300 border-t-[#0f4c81] animate-spin flex-shrink-0 ${sm ? 'w-3.5 h-3.5' : 'w-5 h-5'}`} />
);

const IcRefresh = () => (
  <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

// ── Componentes compartidos ─────────────────────────────────────────────────

function EstadoBadge({ ec }: { ec: EstadoCalculo }) {
  return (
    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${estadoCls(ec)}`}>
      {estadoLabel(ec)}
    </span>
  );
}

function Metrica({ label, valor, destaca = false }: {
  label: string; valor: string | number; destaca?: boolean;
}) {
  return (
    <div className={`rounded-lg px-3 py-2 border text-center ${destaca ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5 leading-tight">{label}</p>
      <p className={`text-sm font-bold tabular-nums ${destaca ? 'text-red-700' : 'text-slate-700'}`}>{valor}</p>
    </div>
  );
}

function EtiquetaIndicador({ codigo, titulo }: { codigo: string; titulo: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/8 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/10">
        {codigo}
      </span>
      <span className="text-xs font-semibold text-slate-700">{titulo}</span>
    </div>
  );
}

// ── R-11: inconsistencias en programas ──────────────────────────────────────

function TarjetaR11({ r11 }: { r11: ResultadoR11 }) {
  const ec = r11.estadoCalculo;
  if (ec === 'NO_APLICA') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/8 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/10">R-11</span>
          <span className="text-xs font-semibold text-slate-700">Inconsistencias en programas de asignatura</span>
        </div>
        <p className="text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded-lg p-3">Sin materias con programa. No aplica la evaluación.</p>
      </div>
    );
  }
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/8 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/10">R-11</span>
        <span className="text-xs font-semibold text-slate-700">Inconsistencias en programas de asignatura</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Metrica label="Total materias" valor={r11.totalMaterias} />
        <Metrica label="Con programa" valor={r11.totalConPrograma} />
        <Metrica label="Sin programa" valor={r11.totalSinPrograma} destaca={r11.totalSinPrograma > 0} />
        <Metrica label="Inconsistencias" valor={r11.totalInconsistencias} destaca={r11.totalInconsistencias > 0} />
      </div>
      {r11.totalInconsistencias > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Metrica label="Prioridad ALTA" valor={r11.totalAlta} destaca={r11.totalAlta > 0} />
          <Metrica label="Prioridad MEDIA" valor={r11.totalMedia} />
        </div>
      )}
      {r11.inconsistencias.length > 0 && (
        <details className="mt-3 group">
          <summary className="cursor-pointer text-[11px] font-semibold text-slate-500 hover:text-slate-700 select-none list-none flex items-center gap-1.5">
            <span className="inline-block transition-transform group-open:rotate-90">▶</span>
            Detalle de inconsistencias ({r11.inconsistencias.length})
          </summary>
          <div className="mt-2 overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50">
                  <th className="text-left px-3 py-1.5 font-semibold text-slate-500">Materia</th>
                  <th className="text-right px-3 py-1.5 font-semibold text-slate-500">Completas</th>
                  <th className="text-right px-3 py-1.5 font-semibold text-slate-500">Pendientes</th>
                  <th className="text-center px-3 py-1.5 font-semibold text-slate-500">Prioridad</th>
                </tr>
              </thead>
              <tbody>
                {r11.inconsistencias.map((inc, i) => (
                  <tr key={inc.materiaId} className={i % 2 === 0 ? '' : 'bg-slate-50/60'}>
                    <td className="px-3 py-1.5 text-slate-700">{inc.materiaNombre}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{inc.seccionesCompletas}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{inc.seccionesPendientes}</td>
                    <td className="px-3 py-1.5 text-center">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${inc.prioridad === 'ALTA' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                        {inc.prioridad}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {r11.totalInconsistencias === 0 && r11.totalConPrograma > 0 && ec === 'CALCULADO' && (
        <p className="mt-2 text-xs text-emerald-700 flex items-center gap-1.5">
          <span className="text-emerald-500">✓</span> Sin inconsistencias detectadas en los programas.
        </p>
      )}
      <div className="flex justify-end mt-2">
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
          ec === 'CALCULADO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
          ec === 'PARCIAL' ? 'bg-amber-50 text-amber-700 border-amber-200' :
          ec === 'NO_DETERMINABLE' ? 'bg-slate-100 text-slate-600 border-slate-200' :
          'bg-sky-50 text-sky-700 border-sky-200'
        }`}>{ec.replace(/_/g, ' ')}</span>
      </div>
    </div>
  );
}

// ── FP: Sumatoria de Formación Práctica por plan (D07) ───────────────────────

function TarjetaFpPlan({ fp }: { fp: FpResumenPlan }) {
  const tieneNuevo     = fp.conDatosNuevos > 0;
  const tieneHistorico = fp.conDatosHistoricos > 0;
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Formación Práctica</p>
      <p className="text-sm font-bold text-slate-800 mb-3">Sumatoria por plan de estudios</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Metrica label="Total materias" valor={fp.totalMaterias} />
        {tieneNuevo     && <Metrica label={`Hs FP nuevas (${fp.conDatosNuevos} mat.)`}       valor={`${fp.sumaHsNuevo} h`} />}
        {tieneHistorico && <Metrica label={`Hs FP históricas (${fp.conDatosHistoricos} mat.)`} valor={`${fp.sumaHsHistorico} h`} />}
        {fp.sinDatos > 0 && <Metrica label="Sin datos FP" valor={fp.sinDatos} />}
      </div>
      {!tieneNuevo && !tieneHistorico && fp.totalMaterias === 0 && (
        <p className="mt-2 text-xs text-slate-500">Sin materias activas en el plan.</p>
      )}
    </div>
  );
}

// ── R-13: distribución por tipo de asignatura ────────────────────────────────

function TarjetaR13({ r13 }: { r13: ResultadoR13 }) {
  const ec = r13.estadoCalculo;
  if (ec === 'NO_APLICA') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/8 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/10">R-13</span>
          <span className="text-xs font-semibold text-slate-700">Formación práctica</span>
        </div>
        <p className="text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded-lg p-3">Sin materias en el plan. No aplica la evaluación.</p>
      </div>
    );
  }
  const tipoEntradas = Object.entries(r13.porTipo).filter(([, v]) => v > 0);
  const horasMin = r13.configuracionPlan?.horasMinFormacionPractica ?? null;
  const horasFP  = r13.totalHorasFormacionPractica;
  const veredictoFP = (() => {
    if (ec === 'NO_DETERMINABLE' || horasMin === null) {
      return { texto: 'No determinable', icono: '—', cls: 'text-slate-500' } as const;
    }
    if (horasFP >= horasMin) {
      return { texto: 'Cumple el Mínimo de Horas de Formación Práctica cargadas', icono: '✓', cls: 'text-emerald-700' } as const;
    }
    if (horasFP > 0) {
      return { texto: 'Por debajo del Mínimo de Horas de Formación Práctica cargadas', icono: '!', cls: 'text-amber-700' } as const;
    }
    return { texto: 'Sin Horas de Formación Práctica cargadas', icono: '✗', cls: 'text-red-700' } as const;
  })();
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/8 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/10">R-13</span>
        <span className="text-xs font-semibold text-slate-700">Formación práctica</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Metrica label="Total materias" valor={r13.totalMaterias} />
        {tipoEntradas.map(([tipo, cant]) => (
          <Metrica key={tipo} label={tipo} valor={cant} destaca={tipo === 'PPS' || tipo === 'PI'} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg px-3 py-2 border border-slate-200 bg-slate-50">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Hs. FP totales</p>
          <p className="text-sm font-bold text-slate-700">{horasFP} h</p>
        </div>
        <div className="rounded-lg px-3 py-2 border border-slate-200 bg-slate-50">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Mínimo requerido</p>
          <p className="text-sm font-bold text-slate-700">{horasMin != null ? `${horasMin} h` : '—'}</p>
        </div>
      </div>
      <p className={`mt-2 text-xs flex items-center gap-1.5 ${veredictoFP.cls}`}>
        <span aria-hidden="true">{veredictoFP.icono}</span>
        {veredictoFP.texto}
      </p>
      {r13.sinDatosFP > 0 && (
        <div className="mt-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-[11px] text-slate-600">{r13.sinDatosFP} materia(s) sin datos de formación práctica.</p>
        </div>
      )}
      {!r13.tienePPS && !r13.tienePI && (
        <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200">
          <p className="text-[11px] text-amber-700">El plan no tiene materias de tipo PPS ni PI.</p>
        </div>
      )}
      {r13.violacionesFormacion.length > 0 && (
        <div className="mt-2 p-2 rounded-lg bg-red-50 border border-red-200">
          {r13.violacionesFormacion.map((v, i) => (
            <p key={i} className="text-[11px] text-red-700">{v}</p>
          ))}
        </div>
      )}
      {ec === 'PARCIAL' && (
        <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200">
          <p className="text-[11px] text-amber-700">Hay materias sin datos de formación práctica — la suma total puede estar subestimada.</p>
        </div>
      )}
      <div className="flex justify-end mt-2">
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
          ec === 'CALCULADO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
          ec === 'PARCIAL' ? 'bg-amber-50 text-amber-700 border-amber-200' :
          ec === 'NO_DETERMINABLE' ? 'bg-slate-100 text-slate-600 border-slate-200' :
          'bg-sky-50 text-sky-700 border-sky-200'
        }`}>{ec.replace(/_/g, ' ')}</span>
      </div>
    </div>
  );
}

// ── R-14: horas formación práctica vs carga total ────────────────────────────

function FilaAlertaR14({ a }: { a: MateriaAlertaR14 }) {
  return (
    <tr className="hover:bg-slate-50/60">
      <td className="px-3 py-1.5 text-xs text-slate-700">{a.nombre}</td>
      <td className="px-3 py-1.5 text-right tabular-nums text-xs text-slate-600">{a.horasFormacionPractica} h</td>
      <td className="px-3 py-1.5 text-right tabular-nums text-xs text-slate-600">{a.horasTotal} h</td>
      <td className="px-3 py-1.5 text-right tabular-nums text-xs text-red-600 font-semibold">+{a.exceso} h</td>
    </tr>
  );
}

function TarjetaR14({ r14 }: { r14: ResultadoR14 }) {
  const ec = r14.estadoCalculo;
  if (ec === 'NO_APLICA') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/8 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/10">R-14</span>
          <span className="text-xs font-semibold text-slate-700">Horas formación práctica vs carga total</span>
        </div>
        <p className="text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded-lg p-3">Sin materias en el plan. No aplica la evaluación.</p>
      </div>
    );
  }
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[11px] font-bold font-mono bg-[#0f4c81]/8 text-[#0f4c81] px-2 py-0.5 rounded border border-[#0f4c81]/10">R-14</span>
        <span className="text-xs font-semibold text-slate-700">Horas formación práctica vs carga total</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Metrica label="Total materias" valor={r14.totalMaterias} />
        <Metrica label="Evaluadas" valor={r14.totalEvaluadas} />
        <Metrica label="Con alerta" valor={r14.totalConAlerta} destaca={r14.totalConAlerta > 0} />
        <Metrica label="Sin datos" valor={r14.totalSinDatos} />
      </div>
      {r14.totalConAlerta === 0 && ec === 'CALCULADO' && (
        <p className="mt-2 text-xs text-emerald-700 flex items-center gap-1.5">
          <span className="text-emerald-500">✓</span> Sin materias con horas de formación práctica que superen la carga total.
        </p>
      )}
      {ec === 'NO_DETERMINABLE' && (
        <div className="mt-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-[11px] text-slate-600">Datos de formación práctica no determinables (JSON inválido en alguna materia).</p>
        </div>
      )}
      {r14.enAlerta.length > 0 && (
        <details className="mt-3 group">
          <summary className="cursor-pointer text-[11px] font-semibold text-slate-500 hover:text-slate-700 select-none list-none flex items-center gap-1.5">
            <span className="inline-block transition-transform group-open:rotate-90">▶</span>
            Materias con exceso de horas ({r14.enAlerta.length})
          </summary>
          <div className="mt-2 overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50">
                  <th className="text-left px-3 py-1.5 font-semibold text-slate-500">Materia</th>
                  <th className="text-right px-3 py-1.5 font-semibold text-slate-500">Formación</th>
                  <th className="text-right px-3 py-1.5 font-semibold text-slate-500">Total</th>
                  <th className="text-right px-3 py-1.5 font-semibold text-red-500">Exceso</th>
                </tr>
              </thead>
              <tbody>
                {r14.enAlerta.map(a => <FilaAlertaR14 key={a.materiaId} a={a} />)}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <div className="flex justify-end mt-2">
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
          ec === 'CALCULADO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
          ec === 'PARCIAL' ? 'bg-amber-50 text-amber-700 border-amber-200' :
          ec === 'NO_DETERMINABLE' ? 'bg-slate-100 text-slate-600 border-slate-200' :
          'bg-sky-50 text-sky-700 border-sky-200'
        }`}>{ec.replace(/_/g, ' ')}</span>
      </div>
    </div>
  );
}

// ── IPL-05: fila de bloque ───────────────────────────────────────────────────

function FilaBloque({ b }: { b: EvaluacionBloqueIPL05 }) {
  const { bloque, horasReales, horasMinimas, diferencia, cumple, estadoCalculo } = b;
  const esTotal = bloque === 'TOTAL';

  let evaluacionEl: React.ReactNode;
  if (estadoCalculo === 'NO_APLICA') {
    evaluacionEl = <span className="text-slate-400 text-[11px]">Sin umbral</span>;
  } else if (estadoCalculo === 'NO_DETERMINABLE') {
    evaluacionEl = <span className="text-slate-400 text-[11px]">No determinable</span>;
  } else if (cumple === null) {
    evaluacionEl = <span className="text-slate-400">—</span>;
  } else if (cumple) {
    evaluacionEl = (
      <span className="text-emerald-600 font-semibold text-[11px]">
        ✓ Cumple{diferencia !== null && diferencia > 0 ? ` (+${diferencia} h)` : ''}
      </span>
    );
  } else {
    evaluacionEl = (
      <span className="text-red-600 font-semibold text-[11px]">
        ✗ Faltan {diferencia !== null ? Math.abs(diferencia) : '?'} h
      </span>
    );
  }

  return (
    <tr className={`hover:bg-slate-50/60 ${esTotal ? 'border-t-2 border-slate-200 bg-slate-50/40' : ''}`}>
      <td className={`px-3 py-1.5 text-xs text-slate-700 ${esTotal ? 'font-semibold' : ''}`}>
        {BLOQUE_NOMBRE[bloque] ?? bloque}
      </td>
      <td className={`px-3 py-1.5 text-right tabular-nums text-xs ${esTotal ? 'font-semibold text-slate-800' : 'text-slate-700'}`}>
        {horasReales !== null ? `${horasReales} h` : '—'}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums text-xs text-slate-500">
        {horasMinimas !== null ? `${horasMinimas} h` : '—'}
      </td>
      <td className="px-3 py-1.5 text-right text-xs">{evaluacionEl}</td>
    </tr>
  );
}

// ── Componente interno (necesita Suspense por useSearchParams) ──────────────

function TableroPlanInner() {
  const { usuario } = useAuth();
  const params       = useParams<{ planId: string }>();
  const searchParams = useSearchParams();
  const planId       = params.planId;
  const planLabel    = searchParams.get('plan')    ?? '';
  const carreraLabel = searchParams.get('carrera') ?? '';
  const puedeConfigurarUmbrales = ['ADMINISTRADOR_SISTEMA', 'SECRETARIA_ACADEMICA', 'RECTORADO', 'DECANO', 'DIRECTOR_CARRERA'].includes(usuario?.rol?.nombre ?? '');

  const [cargando,         setCargando]         = useState(true);
  const [error,            setError]            = useState<string | null>(null);
  const [dato,             setDato]             = useState<TablroPlanResponse | null>(null);
  const [cargandoSemaforo, setCargandoSemaforo] = useState(true);
  const [semaforo,         setSemaforo]         = useState<IndicesPlanResponse['semaforo']>({
    estado: 'NO_DETERMINABLE', valorMinimo: null,
  });
  const [indicesPlan,      setIndicesPlan]      = useState<Omit<IndicesPlanResponse, 'semaforo'> | null>(null);

  const [corriendo,      setCorriendo]      = useState(false);
  const [errorAnalisis,  setErrorAnalisis]  = useState<string | null>(null);
  const [ultimaEjecucion, setUltimaEjecucion] = useState<MetadataEjecucion | null>(null);
  const [historial,       setHistorial]       = useState<HistorialAnalisis | null>(null);
  const [cargandoHist,    setCargandoHist]    = useState(false);
  const [paginaHistorial, setPaginaHistorial] = useState(1);
  const [exportando,     setExportando]     = useState<string | null>(null);
  const [errorExport,    setErrorExport]    = useState<string | null>(null);

  async function exportar(formato: 'pdf' | 'xlsx', ejecucionId?: string) {
    const key = ejecucionId ? `${ejecucionId}-${formato}` : formato;
    setExportando(key);
    setErrorExport(null);
    try {
      const url = ejecucionId
        ? `/autoevaluacion/exportar/ejecucion/${ejecucionId}/${formato}`
        : `/autoevaluacion/exportar/plan/${planId}/${formato}`;
      const res = await apiFetch(url);
      if (!res.ok) { setErrorExport('Error al generar la exportación'); return; }
      const blob = await res.blob();
      const cd   = res.headers.get('Content-Disposition') ?? '';
      const name = cd.match(/filename="([^"]+)"/)?.[1] ?? `exportacion.${formato}`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch { setErrorExport('Error de red al exportar'); }
    finally { setExportando(null); }
  }

  async function correrAnalisis() {
    setCorriendo(true);
    setErrorAnalisis(null);
    try {
      const res  = await apiFetch(`/autoevaluacion/analisis/plan/${planId}`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(mensajeErrorHttp(res, data, 'Error al ejecutar análisis'));
      setUltimaEjecucion((data as { metadata: MetadataEjecucion }).metadata);
      // recargar historial tras ejecución exitosa
      cargarHistorial().catch(() => {});
    } catch (e) {
      setErrorAnalisis((e as Error).message);
    } finally {
      setCorriendo(false);
    }
  }

  async function cargarHistorial() {
    setCargandoHist(true);
    try {
      const res  = await apiFetch(`/autoevaluacion/analisis/plan/${planId}/historial?pagina=${paginaHistorial}&porPagina=5`);
      const data = await res.json().catch(() => null);
      if (res.ok) setHistorial(data as HistorialAnalisis);
    } finally {
      setCargandoHist(false);
    }
  }

  useEffect(() => { if (planId) cargarHistorial(); }, [planId, paginaHistorial]); // eslint-disable-line react-hooks/exhaustive-deps

  async function cargar() {
    setCargando(true);
    setCargandoSemaforo(true);
    setError(null);
    try {
      const [resTablero, resIndicadores] = await Promise.all([
        apiFetch(`/autoevaluacion/tablero/plan/${planId}`, { method: 'POST' }),
        apiFetch(`/plan-estudios/${planId}/indicadores`),
      ]);
      const data = await resTablero.json().catch(() => null);
      if (!resTablero.ok) throw new Error(mensajeErrorHttp(resTablero, data, 'Error al cargar el tablero'));
      setDato(data as TablroPlanResponse);

      // Semáforo e indicadores: siempre visibles; NO_DETERMINABLE si el endpoint falla
      if (resIndicadores.ok) {
        const indData: IndicesPlanResponse | null = await resIndicadores.json().catch(() => null);
        setSemaforo(indData?.semaforo ?? { estado: 'NO_DETERMINABLE', valorMinimo: null });
        setIndicesPlan(indData ?? null);
      } else {
        setSemaforo({ estado: 'NO_DETERMINABLE', valorMinimo: null });
        setIndicesPlan(null);
      }
    } catch (e) {
      setError((e as Error).message);
      setSemaforo({ estado: 'NO_DETERMINABLE', valorMinimo: null });
      setIndicesPlan(null);
    } finally {
      setCargando(false);
      setCargandoSemaforo(false);
    }
  }

  useEffect(() => { cargar(); }, [planId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="max-w-4xl mx-auto">

      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs text-slate-400 mb-5">
        <a href="/" className="hover:text-slate-600 transition-colors">Inicio</a>
        <span>/</span>
        <Link href="/autoevaluacion" className="hover:text-slate-600 transition-colors">Autoevaluación</Link>
        <span>/</span>
        <span className="text-slate-600 font-medium">Plan de Estudios</span>
      </nav>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 mb-1">MOD-AUT · Tablero de indicadores</p>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-slate-800">
              {planLabel || 'Plan de estudio'}
            </h1>
            <SemaforoBadge semaforo={semaforo} cargando={cargandoSemaforo} />
          </div>
          {carreraLabel && (
            <p className="mt-0.5 text-sm text-slate-500">{carreraLabel}</p>
          )}
          {dato && (
            <p className="mt-1 text-[11px] text-slate-400">
              Evaluado el {formatFecha(dato.fechaEvaluacion)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {puedeConfigurarUmbrales && (
            <Link
              href={`/autoevaluacion/config/plan/${planId}?plan=${encodeURIComponent(planLabel)}&carrera=${encodeURIComponent(carreraLabel)}`}
              className="flex items-center gap-1 text-xs font-semibold text-[#0f4c81] hover:bg-[#0f4c81]/8 px-3 py-2 rounded-lg border border-[#0f4c81]/15 transition-colors"
            >
              Configurar umbrales →
            </Link>
          )}
          <button
            onClick={cargar}
            disabled={cargando}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#0f4c81] hover:bg-[#0f4c81]/8 active:bg-[#0f4c81]/15 px-3 py-2 rounded-lg border border-[#0f4c81]/15 transition-colors disabled:opacity-50"
          >
            {cargando ? <IcSpinner sm /> : <IcRefresh />}
            Actualizar
          </button>
        </div>
      </div>

      {/* Estado general — dato informativo, no semáforo institucional */}
      {dato && (
        <div className="flex flex-wrap items-center gap-2 mb-5 p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Estado general de cálculo:</span>
          <EstadoBadge ec={dato.estadoGeneralCalculo} />
          <span className="text-[10px] text-slate-400 italic">
            Estado más restrictivo entre los cuatro indicadores — no indica cumplimiento académico.
          </span>
        </div>
      )}

      {/* ── Panel: Correr análisis ─────────────────────────────────────── */}
      <div className="mt-6 bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <p className="text-xs font-bold text-slate-700">Análisis explícito del plan</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Ejecuta y guarda una evaluación completa. Los resultados quedan disponibles en el historial.
            </p>
          </div>
          <button
            onClick={correrAnalisis}
            disabled={corriendo || !dato}
            className="flex-shrink-0 flex items-center gap-1.5 text-xs font-semibold bg-[#0f4c81] text-white hover:bg-[#0f4c81]/90 active:bg-[#0f4c81]/80 px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
          >
            {corriendo ? <IcSpinner sm /> : null}
            {corriendo ? 'Ejecutando...' : 'Correr análisis'}
          </button>
        </div>

        {errorAnalisis && (
          <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 mb-3">
            {errorAnalisis}
          </div>
        )}

        {ultimaEjecucion && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1 mb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-emerald-600 font-bold text-[11px]">✓ Guardado</span>
              <EstadoBadge ec={ultimaEjecucion.estadoCalculo} />
              <span className="text-[10px] font-mono text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                {ultimaEjecucion.ejecucionId.slice(0, 8)}…
              </span>
            </div>
            <p className="text-slate-500">{formatFecha(ultimaEjecucion.fechaEjecucion)}</p>
          </div>
        )}

        {/* Exportar plan */}
        <div className="border-t border-slate-100 pt-3 mb-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">Exportar última ejecución</p>
          {errorExport && <p className="text-[11px] text-red-600 mb-2">{errorExport}</p>}
          <div className="flex gap-2 flex-wrap">
            <button onClick={() => exportar('pdf')} disabled={!!exportando} className="flex items-center gap-1 text-[11px] font-semibold text-white bg-[#0f4c81] hover:bg-[#0f4c81]/90 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50">
              {exportando === 'pdf' ? <IcSpinner sm /> : null} PDF
            </button>
            <button onClick={() => exportar('xlsx')} disabled={!!exportando} className="flex items-center gap-1 text-[11px] font-semibold text-[#0f4c81] bg-white border border-[#0f4c81]/30 hover:bg-[#0f4c81]/5 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50">
              {exportando === 'xlsx' ? <IcSpinner sm /> : null} Excel
            </button>
          </div>
        </div>

      </div>

      {/* Loading inicial */}
      {cargando && !dato && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 flex items-center justify-center gap-3">
          <IcSpinner />
          <span className="text-sm text-slate-500">Calculando indicadores del plan...</span>
        </div>
      )}

      {/* Error */}
      {error && !cargando && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* ── Indicadores del Plan ─────────────────────────────────────────── */}
      {(cargandoSemaforo || indicesPlan) && (
        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-3">
            Indicadores del Plan
          </h2>
          {cargandoSemaforo ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[0, 1].map(i => (
                <div key={i} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                  <div className="h-3 w-24 bg-slate-100 rounded animate-pulse mb-3" />
                  <div className="h-8 w-16 bg-slate-100 rounded animate-pulse mb-2" />
                  <div className="h-2 w-full bg-slate-100 rounded-full animate-pulse" />
                </div>
              ))}
            </div>
          ) : indicesPlan ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TarjetaIndicador
                titulo="Completitud"
                descripcion="Avance de programas y responsables de cátedra"
                valor={indicesPlan.completitud.valor}
                estadoCalculo={indicesPlan.completitud.estadoCalculo}
                color="blue"
                detalles={[
                  { label: 'Avance de Programas (AP)', valor: indicesPlan.completitud.ap },
                  { label: 'Responsables de Cátedra (RC)', valor: indicesPlan.completitud.rc },
                ]}
                meta={[
                  `${indicesPlan.completitud.totalMaterias} asignatura${indicesPlan.completitud.totalMaterias !== 1 ? 's' : ''}`,
                  indicesPlan.completitud.materiasSinPrograma > 0
                    ? `${indicesPlan.completitud.materiasSinPrograma} sin programa`
                    : null,
                  `${indicesPlan.completitud.materiasConResponsable} con responsable`,
                ].filter(Boolean) as string[]}
              />
              <TarjetaIndicador
                titulo="Consistencia"
                descripcion="Ausencia de alertas regulatorias (R-09, R-13, R-14)"
                valor={indicesPlan.consistencia.valor}
                estadoCalculo={indicesPlan.consistencia.estadoCalculo}
                color="emerald"
                detalles={[
                  { label: 'Alertas ALTA (AA)', valor: indicesPlan.consistencia.aa, inverted: true },
                  { label: 'Alertas MEDIA (AM)', valor: indicesPlan.consistencia.am, inverted: true },
                ]}
                meta={
                  indicesPlan.consistencia.estadoCalculo === 'NO_DETERMINABLE'
                    ? ['Sin acceso a indicadores de autoevaluación']
                    : []
                }
              />
            </div>
          ) : null}
        </div>
      )}

      {/* Indicadores */}
      {dato && (
        <div className="space-y-4">

          {/* IPL-01 — Horas totales */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <EtiquetaIndicador codigo="IPL-01" titulo="Horas totales del plan" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Metrica
                label="Horas totales"
                valor={dato.ipl01.horasTotal !== null ? `${dato.ipl01.horasTotal} h` : '—'}
              />
              <Metrica
                label="Mínimo (P-10)"
                valor={dato.ipl01.horasMinimas !== null ? `${dato.ipl01.horasMinimas} h` : 'Sin configurar'}
              />
              <Metrica
                label="Diferencia"
                valor={
                  dato.ipl01.diferencia !== null
                    ? `${dato.ipl01.diferencia >= 0 ? '+' : ''}${dato.ipl01.diferencia} h`
                    : '—'
                }
                destaca={(dato.ipl01.diferencia ?? 0) < 0}
              />
              <div className="rounded-lg px-3 py-2 border border-slate-200 bg-slate-50 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">Estado</p>
                <EstadoBadge ec={dato.ipl01.estadoCalculo} />
              </div>
            </div>
            {dato.ipl01.cumple === true && (
              <p className="mt-2 text-xs text-emerald-700 flex items-center gap-1.5">
                <span className="text-emerald-500">✓</span> Cumple el mínimo de horas totales del plan.
              </p>
            )}
            {dato.ipl01.cumple === false && (
              <p className="mt-2 text-xs text-red-700 flex items-center gap-1.5">
                <span className="text-red-500">✗</span> El plan no alcanza las horas mínimas requeridas (P-10).
              </p>
            )}
            {dato.ipl01.horasMinimas === null && dato.ipl01.estadoCalculo !== 'NO_DETERMINABLE' && (
              <p className="mt-2 text-xs text-sky-600">Sin umbral P-10 configurado — no es posible evaluar el cumplimiento.</p>
            )}
          </div>

          {/* IPL-02 + IPL-03 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* IPL-02 — Bloques que cumplen */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
              <EtiquetaIndicador codigo="IPL-02" titulo="Bloques que cumplen" />
              {dato.ipl02.estadoCalculo === 'NO_APLICA' ? (
                <p className="text-xs text-sky-600">
                  Ningún bloque tiene umbral configurado (P-11 a P-14). No aplica la evaluación.
                </p>
              ) : dato.ipl02.estadoCalculo === 'NO_DETERMINABLE' ? (
                <p className="text-xs text-slate-500">No fue posible determinar los bloques.</p>
              ) : (
                <div className="space-y-2">
                  <div className="text-center py-1">
                    <p className="text-3xl font-bold tabular-nums text-[#0f4c81]">
                      {dato.ipl02.bloquesCumplen}
                      <span className="text-lg font-semibold text-slate-400 mx-1.5">de</span>
                      {dato.ipl02.bloquesConUmbral}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      bloques con umbral configurado cumplen su mínimo
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <EstadoBadge ec={dato.ipl02.estadoCalculo} />
                  </div>
                </div>
              )}
            </div>

            {/* IP-03 — Materias sin responsable */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
              <EtiquetaIndicador codigo="IP-03" titulo="Materias sin responsable" />
              <div className="grid grid-cols-2 gap-2">
                <Metrica
                  label="Sin responsable"
                  valor={dato.ipl03.sinResponsable}
                  destaca={dato.ipl03.sinResponsable > 0}
                />
                <Metrica label="Total materias" valor={dato.ipl03.totalMaterias} />
              </div>
              {dato.ipl03.sinResponsable === 0 && dato.ipl03.inciertas === 0 && dato.ipl03.estadoCalculo === 'CALCULADO' && (
                <p className="mt-2 text-xs text-emerald-700 flex items-center gap-1.5">
                  <span className="text-emerald-500">✓</span> Todas las materias tienen responsable confirmado.
                </p>
              )}
              {dato.ipl03.inciertas > 0 && (
                <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200">
                  <p className="text-[11px] text-amber-700 font-semibold">
                    {dato.ipl03.inciertas} materia{dato.ipl03.inciertas !== 1 ? 's' : ''} con responsabilidad incierta
                  </p>
                  <p className="text-[10px] text-amber-600 mt-0.5">
                    Con vinculación APROBADA pero{' '}
                    <span className="font-mono">esResponsableCatedra</span> sin clasificar.
                  </p>
                </div>
              )}
              <div className="flex justify-end mt-2">
                <EstadoBadge ec={dato.ipl03.estadoCalculo} />
              </div>
            </div>
          </div>

          {/* IPL-05 — Horas por bloque curricular (R-09) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <EtiquetaIndicador codigo="IPL-05" titulo="Horas por bloque curricular (R-09)" />
            {dato.ipl05.estadoCalculo === 'NO_APLICA' ? (
              <p className="text-xs text-sky-600">El plan no tiene materias registradas. No aplica.</p>
            ) : dato.ipl05.bloques.length === 0 ? (
              <p className="text-xs text-slate-500">Sin datos de bloques disponibles.</p>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="text-left px-3 py-2 text-[10px] font-semibold uppercase text-slate-500">Bloque</th>
                        <th className="text-right px-3 py-2 text-[10px] font-semibold uppercase text-slate-500 w-28">Horas</th>
                        <th className="text-right px-3 py-2 text-[10px] font-semibold uppercase text-slate-500 w-28">Mínimo</th>
                        <th className="text-right px-3 py-2 text-[10px] font-semibold uppercase text-slate-500 w-44">Evaluación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dato.ipl05.bloques.map(b => <FilaBloque key={b.bloque} b={b} />)}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between mt-2 gap-4">
                  <p className="text-[10px] text-slate-400">
                    Mínimo «—» indica que el umbral no está configurado (P-11 a P-14).
                  </p>
                  <EstadoBadge ec={dato.ipl05.estadoCalculo} />
                </div>
              </>
            )}
          </div>

          {/* R-11, FP, R-13, R-14 */}
          <TarjetaR11 r11={dato.r11} />
          {dato.fpResumenPlan && <TarjetaFpPlan fp={dato.fpResumenPlan} />}
          <TarjetaR13 r13={dato.r13} />
          <TarjetaR14 r14={dato.r14} />

          {/* Advertencias */}
          {dato.advertencias.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-600 mb-1.5">
                Advertencias ({dato.advertencias.length})
              </p>
              <ul className="space-y-1">
                {dato.advertencias.map((a, i) => (
                  <li key={i} className="text-xs text-amber-700 flex items-start gap-2">
                    <span className="text-amber-500 mt-0.5 flex-shrink-0">•</span>
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Datos faltantes */}
          {dato.datosFaltantes.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                Datos faltantes ({dato.datosFaltantes.length})
              </p>
              <ul className="space-y-1">
                {dato.datosFaltantes.map((df, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-slate-600">
                    <span className="text-amber-500 font-bold mt-0.5 flex-shrink-0">•</span>
                    <span>
                      <span className="font-semibold font-mono text-[11px]">{df.campo}</span>
                      {df.descripcion && <span className="text-slate-400"> — {df.descripcion}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

        </div>
      )}

      {/* ── Historial de ejecuciones ─────────────────────────────────────── */}
      <div className="mt-4 bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Historial de ejecuciones</p>
          {cargandoHist && <IcSpinner sm />}
        </div>
        {historial && historial.items.length === 0 && !cargandoHist && (
          <p className="text-[11px] text-slate-400 italic">Sin ejecuciones registradas para este plan.</p>
        )}
        {historial && historial.items.length > 0 && (
          <div className="space-y-1.5">
            {historial.items.map((item: ItemHistorial) => (
              <div key={item.ejecucionId} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs flex-wrap">
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${item.estadoEjecucion === 'COMPLETADO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                  {item.estadoEjecucion}
                </span>
                {item.estadoCalculo && <EstadoBadge ec={item.estadoCalculo} />}
                <span className="text-slate-500 text-[11px]">{formatFecha(item.fechaInicio)}</span>
                <span className="font-mono text-[10px] text-slate-300">{item.ejecucionId.slice(0, 8)}…</span>
                {item.errores && <span className="text-red-500 text-[10px]">{item.errores}</span>}
                {item.estadoEjecucion === 'COMPLETADO' && (
                  <div className="ml-auto flex gap-1">
                    <button onClick={() => exportar('pdf', item.ejecucionId)} disabled={!!exportando} className="text-[10px] font-semibold text-[#0f4c81] hover:underline disabled:opacity-40">PDF</button>
                    <button onClick={() => exportar('xlsx', item.ejecucionId)} disabled={!!exportando} className="text-[10px] font-semibold text-[#0f4c81] hover:underline disabled:opacity-40">XLS</button>
                  </div>
                )}
              </div>
            ))}
            {historial.total > historial.porPagina && (
              <div className="flex items-center justify-between mt-1">
                <button
                  onClick={() => setPaginaHistorial((p) => Math.max(1, p - 1))}
                  disabled={paginaHistorial <= 1 || cargandoHist}
                  className="text-[10px] font-semibold text-[#0f4c81] hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  ← Anterior
                </button>
                <span className="text-[10px] text-slate-400">
                  Pág.&nbsp;{paginaHistorial}&nbsp;de&nbsp;{Math.ceil(historial.total / historial.porPagina)}
                </span>
                <button
                  onClick={() => setPaginaHistorial((p) => p + 1)}
                  disabled={paginaHistorial * historial.porPagina >= historial.total || cargandoHist}
                  className="text-[10px] font-semibold text-[#0f4c81] hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Siguiente →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
}

// ── TarjetaIndicador ─────────────────────────────────────────────────────────

function TarjetaIndicador({
  titulo, descripcion, valor, estadoCalculo, color, detalles, meta,
}: {
  titulo: string;
  descripcion: string;
  valor: number | null;
  estadoCalculo: string;
  color: 'blue' | 'emerald';
  detalles: { label: string; valor: number | null; inverted?: boolean }[];
  meta: string[];
}) {
  const noDeterminable = estadoCalculo === 'NO_DETERMINABLE';
  const noAplica       = estadoCalculo === 'NO_APLICA';

  const pct        = valor ?? 0;
  const colorBg    = color === 'blue'  ? 'bg-[#0f4c81]'    : 'bg-emerald-600';
  const colorText  = color === 'blue'  ? 'text-[#0f4c81]'  : 'text-emerald-600';
  const colorTrack = color === 'blue'  ? 'bg-[#0f4c81]/10' : 'bg-emerald-50';

  function nivelLabel(v: number) {
    if (v >= 80) return { label: 'Óptimo',       cls: 'text-emerald-600 bg-emerald-50 border-emerald-200' };
    if (v >= 50) return { label: 'En desarrollo', cls: 'text-amber-600  bg-amber-50  border-amber-200'  };
    return        { label: 'Inicial',       cls: 'text-red-600    bg-red-50    border-red-200'    };
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
      <div className="flex items-start justify-between gap-2 mb-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{titulo}</p>
        {!noDeterminable && !noAplica && valor !== null && (
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${nivelLabel(pct).cls}`}>
            {nivelLabel(pct).label}
          </span>
        )}
      </div>
      <p className="text-[11px] text-slate-400 mb-3">{descripcion}</p>

      {noDeterminable ? (
        <p className="text-xs text-slate-400 italic">No determinable para este rol</p>
      ) : noAplica ? (
        <p className="text-xs text-slate-400 italic">No aplica (plan sin asignaturas)</p>
      ) : valor === null ? (
        <p className="text-xs text-slate-400 italic">Sin datos</p>
      ) : (
        <>
          <div className="flex items-end gap-2 mb-2">
            <p className={`text-3xl font-extrabold tabular-nums leading-none ${colorText}`}>{valor}</p>
            <span className="text-lg font-bold text-slate-400 mb-0.5">%</span>
          </div>
          <div className={`w-full rounded-full h-2 ${colorTrack} mb-4`}>
            <div
              className={`h-2 rounded-full transition-all duration-500 ${colorBg}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="space-y-1.5">
            {detalles.map(d => (
              <div key={d.label} className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">{d.label}</span>
                <span className={`text-[11px] font-semibold tabular-nums ${
                  d.valor === null ? 'text-slate-400' :
                  d.inverted
                    ? (d.valor === 0 ? 'text-emerald-600' : d.valor <= 2 ? 'text-amber-600' : 'text-red-600')
                    : colorText
                }`}>
                  {d.valor === null ? '—' : d.inverted ? d.valor : `${d.valor}%`}
                </span>
              </div>
            ))}
          </div>
          {meta.length > 0 && (
            <p className="text-[10px] text-slate-400 mt-3 border-t border-slate-100 pt-2">
              {meta.join(' · ')}
            </p>
          )}
        </>
      )}
    </div>
  );
}

// ── SemaforoBadge ────────────────────────────────────────────────────────────

const SEMAFORO_CONFIG: Record<
  EstadoSemaforo,
  { label: string; dot: string; badge: string }
> = {
  EN_ORDEN:        { label: 'En orden',        dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  A_REVISAR:       { label: 'A revisar',        dot: 'bg-amber-400',   badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  REQUIERE_ACCION: { label: 'Requiere acción',  dot: 'bg-red-500',     badge: 'bg-red-50 text-red-700 border-red-200' },
  NO_DETERMINABLE: { label: 'No determinable',  dot: 'bg-slate-400',   badge: 'bg-slate-100 text-slate-500 border-slate-200' },
};

function SemaforoBadge({
  semaforo,
  cargando = false,
}: {
  semaforo: { estado: EstadoSemaforo; valorMinimo: number | null };
  cargando?: boolean;
}) {
  if (cargando) {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold leading-tight bg-slate-100 text-slate-400 border-slate-200"
        title="Semáforo del Plan — calculando…"
      >
        <span className="w-2 h-2 rounded-full flex-shrink-0 bg-slate-300 animate-pulse" />
        Calculando…
      </span>
    );
  }
  const cfg = SEMAFORO_CONFIG[semaforo.estado];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold leading-tight ${cfg.badge}`}
      title="Semáforo del Plan — min(Completitud, Consistencia)"
    >
      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg.dot}`} />
      {semaforo.valorMinimo !== null ? `${semaforo.valorMinimo}% — ` : ''}{cfg.label}
    </span>
  );
}

// ── Exportación con Suspense (requerido por useSearchParams en Next.js 14) ──

export default function TableroPlanPage() {
  return (
    <Suspense fallback={null}>
      <TableroPlanInner />
    </Suspense>
  );
}
