/** Additional Inputs group labels and the rows used by Typical Section Details. */
export type InputValues = Record<string, unknown>;

export interface AdditionalFieldValues {
  values: InputValues;
  precision: Record<string, number>;
  states: Record<string, 'editable' | 'readonly' | 'hidden'>;
}

export interface AdditionalField {
  id?: string;
  label?: string;
  type?: string;
  choices?: string[];
}

export interface AdditionalRow { fields: AdditionalField[] }
export interface AdditionalTab {
  label: string;
  schema: {
    id: string;
    primary_fields?: { rows: AdditionalRow[] };
    tabs?: { label: string; disable?: boolean; label_width?: number; rows?: AdditionalRow[] }[];
  };
}
