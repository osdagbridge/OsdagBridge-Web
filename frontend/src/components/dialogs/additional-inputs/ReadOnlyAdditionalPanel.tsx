/**
 * Renders Core schema groups for Additional Inputs.
 * Tabs 3 (Loading), 4 (Analysis/Design Options), and 5 (Design Options Cont.)
 * are interactive when `editable` is true; Member Properties remains read-only.
 */
import React, { useId, useState } from 'react';
import { additionalFieldPrecision, type AdditionalSection, type InputValues, type TypicalField, type TypicalPanel } from '../../../services/typicalSection';
import { IRC6_STANDARD_COMBINATIONS, type CustomCombination } from '../../../services/additionalInputsDefaults';
import { DialogField } from '../DialogField';
import { dialogControlClass, dialogSelectClass } from '../dialogFieldClasses';
import { AdditionalTabs } from './AdditionalTabs';
import { StaticInputDiagram, staticDiagramFields } from './StaticInputDiagram';
import { additionalButtonClass } from './additionalInputClasses';

const referenceFieldClass = 'grid grid-cols-1 items-center gap-1 text-[11px] min-[541px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] min-[541px]:gap-[18px]';
const checkboxClass = 'flex items-center justify-between gap-2 text-[11px]';

function ReferenceTable({ label, columns }: { label: string; columns: string[] }) {
  return <div className="overflow-x-auto">
    <table aria-label={label} className="w-full border-collapse text-[11px] text-muted">
      <thead><tr>{columns.map(column => <th key={column} scope="col" className="border border-border bg-grouped p-2 text-left font-semibold">{column}</th>)}</tr></thead>
      <tbody><tr><td colSpan={columns.length} className="h-12 border border-border p-2 text-center">—</td></tr></tbody>
    </table>
  </div>;
}

function ReadOnlyField({
  field,
  values,
  onChange,
  onOpenBounds,
  onOpenAddCombo,
  onDeleteCombo,
  checkedDefault = false,
  editable = false,
}: {
  field: TypicalField;
  values: InputValues;
  onChange?: (id: string, value: any) => void;
  onOpenBounds?: () => void;
  onOpenAddCombo?: () => void;
  onDeleteCombo?: (comboId: string) => void;
  checkedDefault?: boolean;
  editable?: boolean;
}) {
  const mode = field.modes?.[String(values[field.controller ?? ''])] ?? field.modes?.Custom;
  const resolved = mode ? { ...field, ...mode } : field;
  const value = values[resolved.id ?? ''] ?? resolved.default;
  const id = `reference-${resolved.id}`;
  const label = resolved.label ?? '';

  switch (resolved.type) {
    case 'direct_widget_classes':
      if (resolved.id && staticDiagramFields[resolved.id]) {
        return <StaticInputDiagram diagram={staticDiagramFields[resolved.id]}
          memberLabel={resolved.id.startsWith('member_properties.end_diaphragm_details.') ? 'E1M1 / E1M2' : 'B1M1 – B1M8'} />;
      }
      if (resolved.id?.endsWith('.segment_table')) {
        return <ReferenceTable label="Girder segments" columns={['Member ID', 'Start (m)', 'End (m)', 'Length (m)', 'Action']} />;
      }
      return null;

    case 'load_combination': {
      if (resolved.id === 'irc6_default_combinations') {
        return (
          <div className="flex max-h-[360px] flex-col gap-0.5 overflow-y-auto pr-1">
            {IRC6_STANDARD_COMBINATIONS.map((c) => {
              const comboKey = `loading.load_combination.${c.id}`;
              const checked = values[comboKey] != null ? Boolean(values[comboKey]) : true;
              return (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded px-2 py-1.5 text-[11.5px] text-main hover:bg-grouped"
                >
                  <span className="min-w-0 flex-1 leading-snug">
                    <strong>{c.name}</strong> : {c.expr}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!editable}
                    checked={checked}
                    onChange={(e) => onChange?.(comboKey, e.target.checked)}
                    className="h-[15px] w-[15px] shrink-0 cursor-pointer accent-accent"
                  />
                </label>
              );
            })}
          </div>
        );
      }

      if (resolved.id === 'loading.load_combination.combinations') {
        const customCombos: CustomCombination[] = (Array.isArray(values['loading.load_combination.combinations'])
          ? values['loading.load_combination.combinations']
          : []) as CustomCombination[];
        return (
          <div className="flex flex-col gap-2.5">
            <div>
              <button
                type="button"
                disabled={!editable}
                onClick={onOpenAddCombo}
                className={`${additionalButtonClass} text-[11px]`}
              >
                Add Custom Combination
              </button>
            </div>
            {customCombos.length > 0 && (
              <div className="flex max-h-[200px] flex-col gap-1.5 overflow-y-auto">
                {customCombos.map((c) => {
                  const comboKey = `loading.load_combination.${c.id}`;
                  const checked = values[comboKey] != null ? Boolean(values[comboKey]) : true;
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded border border-border bg-grouped px-2 py-1.5 text-[11.5px]"
                    >
                      <label className="flex flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          disabled={!editable}
                          checked={checked}
                          onChange={(e) => onChange?.(comboKey, e.target.checked)}
                          className="h-[15px] w-[15px] shrink-0 cursor-pointer accent-accent"
                        />
                        <span>
                          <strong>{c.name}</strong> ({c.limitState || 'ULS'}): {c.expr}
                        </span>
                      </label>
                      {editable && (
                        <button
                          type="button"
                          onClick={() => onDeleteCombo?.(c.id)}
                          className="cursor-pointer border-0 bg-transparent px-1.5 py-0.5 text-xs font-bold text-danger"
                          title="Delete combination"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      return <ReferenceTable label="Load combinations" columns={['Name', 'Limit State', 'Load Case', 'Factor']} />;
    }

    case 'button':
    case 'bounds_dialog_btn': {
      const lower = values['design_options.deck.rebar_lower_bound'];
      const upper = values['design_options.deck.rebar_upper_bound'];
      const btnText =
        lower && upper ? `${lower} – ${upper} mm` : resolved.text || 'Set Bounds';
      return <div className={referenceFieldClass}>
        <label htmlFor={id} className="wrap-anywhere text-[11px]" dangerouslySetInnerHTML={{ __html: label }} />
        <button
          id={id}
          type="button"
          className={`${additionalButtonClass} whitespace-normal text-[11px]`}
          disabled={!editable}
          onClick={onOpenBounds}
        >
          {btnText}
        </button>
      </div>;
    }

    case 'checkbox': {
      const isChecked = value == null ? checkedDefault : Boolean(value);
      return <label className={`${checkboxClass} ${editable ? 'cursor-pointer select-none' : ''}`}>
        <span dangerouslySetInnerHTML={{ __html: label }} />
        <input
          type="checkbox"
          className="shrink-0 accent-accent"
          disabled={!editable}
          checked={isChecked}
          onChange={(e) => onChange?.(resolved.id ?? '', e.target.checked)}
        />
      </label>;
    }

    case 'mode_line_edit': {
      const modeKey = `${resolved.id}.mode`;
      const valKey = `${resolved.id}.value`;
      const currentMode = String(
        values[modeKey] ?? values[resolved.id ?? ''] ?? resolved.mode_choices?.[0] ?? 'Default'
      );
      const isCustom = currentMode === 'Custom';
      const customVal = values[valKey] ?? '';

      return <div className={referenceFieldClass}>
        <label htmlFor={id} className="wrap-anywhere text-[11px]" dangerouslySetInnerHTML={{ __html: label }} />
        <div className="flex min-w-0 items-center gap-2">
          <select
            className={dialogSelectClass}
            disabled={!editable}
            value={currentMode}
            aria-label={`${label.replace(/<[^>]*>/g, '')} mode`}
            onChange={(e) => {
              const newMode = e.target.value;
              onChange?.(modeKey, newMode);
              onChange?.(resolved.id ?? '', newMode);
            }}
          >
            {resolved.mode_choices?.map(choice => <option key={choice} value={choice}>{choice}</option>)}
          </select>
          {isCustom && (
            <input
              id={id}
              className={dialogControlClass}
              disabled={!editable}
              value={String(customVal)}
              placeholder={resolved.placeholder ?? '0 - 1000'}
              onChange={(e) => onChange?.(valKey, e.target.value)}
            />
          )}
        </div>
      </div>;
    }

    case 'textbox':
    case 'combobox': {
      // Keep saved dynamic selections visible even if the schema has no choice list.
      const choices = resolved.choices ?? [];
      const displayChoices = value != null && !choices.includes(String(value)) ? [String(value), ...choices] : choices;
      const isFieldDisabled = !editable || resolved.read_only === true || resolved.enabled === false;
      return <DialogField
        className={referenceFieldClass}
        field={{ ...resolved, choices: displayChoices, label_html: true, precision: resolved.precision ?? additionalFieldPrecision(resolved.id) }}
        value={value}
        onEdit={!isFieldDisabled ? (val) => onChange?.(resolved.id ?? '', val) : undefined}
      />;
    }

    default:
      return null;
  }
}

function ReadOnlySection({
  section,
  values,
  onChange,
  onOpenBounds,
  onOpenAddCombo,
  onDeleteCombo,
  editable,
}: {
  section: AdditionalSection;
  values: InputValues;
  onChange?: (id: string, value: any) => void;
  onOpenBounds?: () => void;
  onOpenAddCombo?: () => void;
  onDeleteCombo?: (comboId: string) => void;
  editable?: boolean;
}) {
  if (section.type === 'description') {
    return <aside className="min-h-[300px] flex-1 rounded-md border border-border bg-grouped p-4" aria-label={section.title}>
      <h3 className="mb-2.5 text-center text-xs font-bold">{section.title}</h3>
      <p className="whitespace-pre-line text-[11px] text-sub" dangerouslySetInnerHTML={{ __html: section.text ?? '' }} />
    </aside>;
  }
  const fields = section.rows?.flatMap(row => row.fields) ?? [];
  const content = fields.map((field, index) => (
    <ReadOnlyField
      key={field.id ?? index}
      field={field}
      values={values}
      onChange={onChange}
      onOpenBounds={onOpenBounds}
      onOpenAddCombo={onOpenAddCombo}
      onDeleteCombo={onDeleteCombo}
      editable={editable}
    />
  ));
  return <section className="grid gap-2.5 rounded-md border border-border p-4">
    {section.title && <h3 className="text-xs font-bold">{section.title}</h3>}
    {content}
    {section.checkbox_groups && <div className="grid grid-cols-1 gap-4 min-[881px]:grid-cols-2">
      {section.checkbox_groups.map(group => <fieldset key={group.title}
        className="grid gap-2 rounded-md border border-border p-3 [&>label]:flex-row-reverse [&>label]:justify-end">
        <legend className="px-1 text-[11px]">{group.title}</legend>
        {group.items.map(field => (
          <ReadOnlyField
            key={field.id}
            field={field}
            values={values}
            onChange={onChange}
            onOpenBounds={onOpenBounds}
            onOpenAddCombo={onOpenAddCombo}
            onDeleteCombo={onDeleteCombo}
            checkedDefault={group.default_checked}
            editable={editable}
          />
        ))}
      </fieldset>)}
    </div>}
  </section>;
}

function hasReadOnlyContent(section: AdditionalSection) {
  if (section.type === 'description' || section.checkbox_groups?.length) return true;
  return section.rows?.some(row => row.fields.some(field => field.type !== 'direct_widget_classes'
    || staticDiagramFields[field.id ?? ''] || field.id?.endsWith('.segment_table'))) ?? false;
}

export function ReadOnlyAdditionalPanel({
  schema,
  values,
  onChange,
  onOpenBounds,
  onOpenAddCombo,
  onDeleteCombo,
  label,
  labelledBy,
  editable = false,
}: {
  schema: TypicalPanel;
  values: InputValues;
  onChange?: (id: string, value: any) => void;
  onOpenBounds?: () => void;
  onOpenAddCombo?: () => void;
  onDeleteCombo?: (comboId: string) => void;
  label: string;
  labelledBy: string;
  editable?: boolean;
}) {
  const [active, setActive] = useState(0);
  const id = useId();
  const nestedTabs = schema.tabs;
  const selected = nestedTabs?.[active];
  const panel = selected?.schema ?? selected ?? schema;
  const sections = (panel.sections ?? []).filter(hasReadOnlyContent);
  // Desktop places the full-width member overview above the two form columns.
  const overview = sections[0]?.col_span === 2 ? sections[0] : undefined;
  const widths = panel.layout?.column_widths ?? [3, 2];
  const columns = widths.map((width, index) => ({
    width,
    sections: sections.filter(section => (section.column ?? 0) === index && section.col_span !== 2),
  })).filter(column => column.sections.length > 0);

  return <div id="additional-group-panel" role="tabpanel"
    aria-labelledby={labelledBy}
    className="flex min-h-0 flex-col overflow-auto rounded-b-md border border-border px-1 pb-1.5">
    {nestedTabs && <AdditionalTabs
      tabs={nestedTabs.map(tab => ({ label: tab.title ?? tab.label ?? '', disabled: tab.disable }))}
      active={active} onSelect={setActive} panelId={id} label={`${label} subtabs`} />}
    <div id={id} role={nestedTabs ? 'tabpanel' : undefined}
      aria-labelledby={nestedTabs ? `${id}-tab-${active}` : undefined}
      className="min-h-0 overflow-auto p-2.5 min-[541px]:px-[18px] min-[541px]:py-4">
      <div className="grid grid-cols-1 gap-3 min-[881px]:grid-cols-[var(--reference-columns)]"
        style={{ '--reference-columns': columns.map(column => `${column.width}fr`).join(' ') } as React.CSSProperties}>
        {overview && <div className="col-span-full">
          <ReadOnlySection section={overview} values={values} onChange={onChange} onOpenBounds={onOpenBounds} onOpenAddCombo={onOpenAddCombo} onDeleteCombo={onDeleteCombo} editable={editable} />
        </div>}
        {columns.map((column, columnIndex) => <div key={columnIndex} className="flex min-w-0 flex-col gap-2.5">
          {column.sections.map((section, index) => (
            <ReadOnlySection key={section.id ?? index} section={section} values={values} onChange={onChange} onOpenBounds={onOpenBounds} onOpenAddCombo={onOpenAddCombo} onDeleteCombo={onDeleteCombo} editable={editable} />
          ))}
        </div>)}
        {sections.filter(section => section.col_span === 2 && section !== overview).map((section, index) =>
          <div className="col-span-full" key={section.id ?? index}>
            <ReadOnlySection section={section} values={values} onChange={onChange} onOpenBounds={onOpenBounds} onOpenAddCombo={onOpenAddCombo} onDeleteCombo={onDeleteCombo} editable={editable} />
          </div>)}
      </div>
    </div>
  </div>;
}
