/** Identificadores de ítems de ficha evaluados por R-12. */
export type ItemFichaR12 =
  | 'sexo' | 'fechaNacimiento' | 'cuit'
  | 'formacionGrado'
  | 'tituloGradoDenominacion' | 'tituloGradoAnio' | 'tituloGradoPais' | 'tituloGradoInstitucion'
  | 'areaDisciplinar' | 'subarea'
  | 'personales' | 'areaDesempeno';

/** Etiquetas legibles para cada identificador R-12. Incluye los legacy para compatibilidad con backend anterior. */
export const ITEM_FICHA_LABEL: Record<string, string> = {
  sexo: 'Sexo',
  fechaNacimiento: 'Fecha de nacimiento',
  cuit: 'CUIT',
  formacionGrado: 'Título de grado',
  tituloGradoDenominacion: 'Denominación del título de grado',
  tituloGradoAnio: 'Año del título de grado',
  tituloGradoPais: 'País del título de grado',
  tituloGradoInstitucion: 'Institución del título de grado',
  areaDisciplinar: 'Área disciplinar',
  subarea: 'Subárea',
  personales: 'Datos personales',
  areaDesempeno: 'Área de desempeño',
};
