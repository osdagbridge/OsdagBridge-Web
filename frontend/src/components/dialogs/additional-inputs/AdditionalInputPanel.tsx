/** Render the primary and nested rows from Core with the same field rules. */
import React, { useId, useState } from 'react';
import type { AdditionalFieldValues, AdditionalRow, AdditionalTab } from '../../../types/additionalInputs';
import { DialogField } from '../DialogField';
import { AdditionalTabs } from './AdditionalTabs';

const rowClass = 'grid grid-cols-1 gap-x-6 gap-y-2.5 empty:hidden [--dialog-field-width:200px] [--dialog-column-gap:24px] [&+div:not(:empty)]:mt-2.5 min-[881px]:grid-cols-[repeat(2,minmax(0,calc(var(--dialog-label-width,200px)_+_var(--dialog-column-gap)_+_var(--dialog-field-width))))]';
const typicalFieldClass = 'grid grid-cols-1 items-center gap-1 text-[11px] min-[541px]:grid-cols-[minmax(0,var(--dialog-label-width,200px))_minmax(0,var(--dialog-field-width,200px))] min-[541px]:gap-[var(--dialog-column-gap,24px)]';

export function AdditionalInputPanel({ group, data, onEdit }: {
  group: AdditionalTab;
  data: AdditionalFieldValues;
  onEdit?: (key: string, value: string) => void;
}) {
  const id = useId();
  const [active, setActive] = useState(0);
  const tabs = group.schema.tabs ?? [];
  const selected = tabs[active];

  function renderRows(rows: AdditionalRow[] = []) {
    return rows.map((row, index) => <div key={index} className={rowClass}>
      {row.fields.map(field => {
        const key = field.id;
        if (!key) return null;
        const state = data.states[key];
        if (!state || state === 'hidden') return null;
        return <DialogField key={key} className={typicalFieldClass} inputMode="decimal"
          field={{ ...field, precision: data.precision[key] }} value={data.values[key]}
          onEdit={state === 'editable' && onEdit ? value => onEdit(key, value) : undefined} />;
      })}
    </div>);
  }

  return <>
    <div className="border-b border-border p-2">
      <figure className="grid justify-items-center gap-1 rounded bg-white p-2">
        <div className="w-full min-w-0 overflow-x-auto">
          <img src="/vectors/additional-input-references.svg" alt="Bridge cross-section with sample dimensions"
            className="mx-auto block w-full min-w-[700px] max-w-[1000px]" />
        </div>
        <figcaption className="text-center text-[10px] text-[#686868]">Illustrative example · fixed geometry</figcaption>
      </figure>
    </div>
    <section className="px-4 pt-4 pb-3.5" aria-labelledby="additional-primary-title">
      <h3 id="additional-primary-title" className="mb-2.5 text-xs font-semibold">Inputs</h3>
      {renderRows(group.schema.primary_fields?.rows)}
    </section>
    <AdditionalTabs tabs={tabs.map(tab => {
      // Median and Railing follow the same visibility rules as their fields.
      const fields = tab.rows?.flatMap(row => row.fields);
      const hidden = !!fields?.length && fields.every(field => data.states[field.id ?? ''] === 'hidden');
      return { label: tab.label, disabled: tab.disable || hidden };
    })} active={active} onSelect={setActive} panelId={id} label={`${group.label} subtabs`} />
    <div id={id} role="tabpanel" aria-labelledby={`${id}-tab-${active}`}
      className="rounded-tr-md rounded-b-md border border-border px-[18px] pt-1.5 pb-3"
      style={{ '--dialog-label-width': `${selected?.label_width ?? 200}px` } as React.CSSProperties}>
      {renderRows(selected?.rows)}
    </div>
  </>;
}
