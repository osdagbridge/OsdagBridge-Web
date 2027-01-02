/** Additional Inputs group labels and schema types. */
export type InputValues = Record<string, unknown>;

export interface AdditionalFieldValues {
  values: InputValues;
  precision: Record<string, number>;
  states: Record<string, 'editable' | 'readonly' | 'hidden'>;
}

export interface Irc6Combination {
  id: string;
  name: string;
  expr: string;
  key?: string;
  included?: boolean;
}

export interface CombinationTableRow {
  sNo: number;
  loadCase: string;
  factor: string;
}

export interface CustomCombination {
  id: string;
  name: string;
  limitState?: string;
  expr: string;
  rows?: CombinationTableRow[];
}

export interface AdditionalDefaultsResponse {
  values: Record<string, any>;
  irc6_combinations: Irc6Combination[];
}

export interface AdditionalField {
  id?: string;
  label?: string;
  label_html?: boolean;
  type?: string;
  choices?: string[];
  read_only?: boolean;
  enabled?: boolean;
  placeholder?: string;
  precision?: number;
  text?: string;
  default?: unknown;
  controller?: string;
  modes?: Record<string, AdditionalField>;
  mode_choices?: string[];
}

export interface AdditionalRow { fields: AdditionalField[] }

export interface AdditionalSection {
  id?: string;
  title?: string;
  type?: string;
  text?: string;
  column?: number;
  col_span?: number;
  rows?: AdditionalRow[];
  checkbox_groups?: { title: string; default_checked?: boolean; items: AdditionalField[] }[];
}

export interface AdditionalSubTab {
  id?: string;
  label: string;
  title?: string;
  disable?: boolean;
  label_width?: number;
  rows?: AdditionalRow[];
  schema?: AdditionalTab['schema'];
  sections?: AdditionalSection[];
  layout?: { type: string; column_widths?: number[] };
}

export interface AdditionalTab {
  label: string;
  main_id?: string;
  schema: {
    id: string;
    primary_fields?: { rows: AdditionalRow[] };
    tabs?: AdditionalSubTab[];
    layout?: { type: string; column_widths?: number[] };
    sections?: AdditionalSection[];
  };
}
