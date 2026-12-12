import React, { useEffect, useRef, useState } from 'react';
import { useBridgeStore } from '../../../store/useBridgeStore';
import { fetchAdditionalInputsSchema } from '../../../services/api';
import {
  ADDITIONAL_INPUTS_DEFAULTS,
  computeSeismicValues,
  computeWindValues,
  computeTemperatureValues,
  type CustomCombination,
} from '../../../services/additionalInputsDefaults';
import { additionalFieldPrecision, evaluateTypicalSection, type AdditionalTab, type TypicalRows, type TypicalSectionValues } from '../../../services/typicalSection';
import { DialogFrame } from '../DialogFrame';
import { DialogField } from '../DialogField';
import { AdditionalTabs } from './AdditionalTabs';
import { ReadOnlyAdditionalPanel } from './ReadOnlyAdditionalPanel';
import { StaticInputDiagram } from './StaticInputDiagram';
import { SetBoundsModal } from './SetBoundsModal';
import { AddLoadCombinationModal } from './AddLoadCombinationModal';
import { additionalButtonClass } from './additionalInputClasses';

const rowClass = 'grid grid-cols-1 gap-x-6 gap-y-2.5 empty:hidden [--dialog-field-width:200px] [--dialog-column-gap:24px] [&+div:not(:empty)]:mt-2.5 min-[881px]:grid-cols-[repeat(2,minmax(0,calc(var(--dialog-label-width,200px)_+_var(--dialog-column-gap)_+_var(--dialog-field-width))))]';
const typicalFieldClass = 'grid grid-cols-1 items-center gap-1 text-[11px] min-[541px]:grid-cols-[minmax(0,var(--dialog-label-width,200px))_minmax(0,var(--dialog-field-width,200px))] min-[541px]:gap-[var(--dialog-column-gap,24px)]';
const errorClass = 'my-1.5 text-xs text-danger';
const footerButtonClass = `${additionalButtonClass} min-w-20 text-xs min-[541px]:min-w-[120px]`;

function showEditError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  useBridgeStore.getState().showInputErrorDialog(message, () => {});
}

function clearEditError() {
  const { inputErrorDialog, dismissInputErrorDialog } = useBridgeStore.getState();
  if (inputErrorDialog) dismissInputErrorDialog();
}

function seedWeatherAndCompute(base: Record<string, any>, snapshot: Record<string, any>) {
  const next = { ...base };
  const weather = snapshot['project.location']?.weather_data;
  if (weather) {
    if (weather.zone) {
      const z = String(weather.zone);
      next['loading.seismic_load.seismic_zone'] = z.startsWith('Zone') ? z : `Zone ${z}`;
    }
    if (weather.wind_speed != null) {
      next['loading.wind_load.basic_wind_speed'] = String(weather.wind_speed);
    }
    if (weather.max_temp != null) {
      next['loading.temperature_load.highest_max_temp'] = String(weather.max_temp);
    }
    if (weather.min_temp != null) {
      next['loading.temperature_load.lowest_min_temp'] = String(weather.min_temp);
    }
  }
  Object.assign(next, computeSeismicValues(next));
  Object.assign(next, computeWindValues(next));
  Object.assign(next, computeTemperatureValues(next));
  return next;
}

export function AdditionalInputsDialog() {
  const close = useBridgeStore(s => s.setAdditionalInputsOpen);
  const saveTypicalSection = useBridgeStore(s => s.saveTypicalSection);
  const additionalInputs = useBridgeStore(s => s.additionalInputs);
  const updateMultipleAdditionalInputs = useBridgeStore(s => s.updateMultipleAdditionalInputs);
  const constants = useBridgeStore(s => s.constants);
  const hasInputError = useBridgeStore(s => s.inputErrorDialog !== null);
  const [snapshot] = useState(() => ({ ...useBridgeStore.getState().inputs }));
  const [savedEdits] = useState(() => {
    const saved = useBridgeStore.getState().savedTypicalSection;
    return saved?.basicInputs === JSON.stringify(snapshot) ? saved.edits : [];
  });
  const edits = useRef(savedEdits);
  const request = useRef<AbortController | null>(null);
  const pending = useRef<Promise<void>>(Promise.resolve());
  const [groups, setGroups] = useState<AdditionalTab[]>([]);
  const [activeGroup, setActiveGroup] = useState(0);
  const [data, setData] = useState<TypicalSectionValues>();
  const [active, setActive] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [schemaError, setSchemaError] = useState('');
  const [schemaAttempt, setSchemaAttempt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [resetting, setResetting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [saving, setSaving] = useState(false);

  const [isBoundsOpen, setIsBoundsOpen] = useState(false);
  const [isAddComboOpen, setIsAddComboOpen] = useState(false);
  const [workingInputs, setWorkingInputs] = useState<Record<string, any>>(() =>
    seedWeatherAndCompute({ ...ADDITIONAL_INPUTS_DEFAULTS, ...additionalInputs }, snapshot)
  );

  useEffect(() => {
    const controller = new AbortController();
    setSchemaError('');
    void fetchAdditionalInputsSchema(controller.signal).then(tabs => {
      if (!controller.signal.aborted) setGroups(tabs);
    }).catch(error => {
      if (!controller.signal.aborted) setSchemaError(String(error));
    });
    return () => controller.abort();
  }, [schemaAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setLoadError('');
    void evaluateTypicalSection(snapshot, edits.current, controller.signal).then(section => {
      if (!controller.signal.aborted) setData(section);
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error.message);
    });
    return () => controller.abort();
  }, [attempt, snapshot]);

  const group = groups[activeGroup];
  const typical = group?.schema.id === constants?.KEY_TS_TAB ? group?.schema : undefined;
  const isEditableRefTab = activeGroup === 2 || activeGroup === 3 || activeGroup === 4;

  const handleFieldChange = (id: string, value: any) => {
    setWorkingInputs(prev => {
      const next = { ...prev, [id]: value };
      if (id.startsWith('loading.seismic_load.') && !id.includes('computed')) {
        Object.assign(next, computeSeismicValues(next));
      }
      if (id.startsWith('loading.wind_load.') && !id.includes('computed')) {
        Object.assign(next, computeWindValues(next));
      }
      if (id.startsWith('loading.temperature_load.') && !id.includes('computed')) {
        Object.assign(next, computeTemperatureValues(next));
      }
      return next;
    });
  };

  const handleSaveBounds = (lower: string, upper: string) => {
    setWorkingInputs(prev => ({
      ...prev,
      'design_options.deck.rebar_lower_bound': lower,
      'design_options.deck.rebar_upper_bound': upper,
    }));
  };

  const handleSaveCustomCombo = (newCombo: CustomCombination) => {
    setWorkingInputs(prev => {
      const existing: CustomCombination[] = prev['loading.load_combination.combinations'] || [];
      const updated = [...existing.filter(c => c.name !== newCombo.name), newCombo];
      return {
        ...prev,
        'loading.load_combination.combinations': updated,
        [`loading.load_combination.${newCombo.id}`]: true,
      };
    });
  };

  const handleDeleteCustomCombo = (comboId: string) => {
    setWorkingInputs(prev => {
      const existing: CustomCombination[] = prev['loading.load_combination.combinations'] || [];
      const updated = existing.filter(c => c.id !== comboId);
      const copy: Record<string, any> = { ...prev, 'loading.load_combination.combinations': updated };
      delete copy[`loading.load_combination.${comboId}`];
      return copy;
    });
  };

  function applyEdit(key: string, value: string) {
    const signal = request.current?.signal;
    if (!signal || signal.aborted) return;
    // Serialize edits so a second field uses the last accepted layout.
    setValidating(true);
    const next = pending.current.then(async () => {
      if (signal.aborted) return;
      const candidate = [...edits.current, { key, value }];
      try {
        const section = await evaluateTypicalSection(snapshot, candidate, signal);
        if (signal.aborted) return;
        edits.current = candidate;
        setData(section);
        clearEditError();
      } catch (error) {
        if (!signal.aborted) showEditError(error);
      }
    });
    pending.current = next;
    void next.then(() => {
      if (pending.current === next && !signal.aborted) setValidating(false);
    });
  }

  async function reset() {
    if (isEditableRefTab) {
      setWorkingInputs(seedWeatherAndCompute({ ...ADDITIONAL_INPUTS_DEFAULTS }, snapshot));
      return;
    }
    const signal = request.current?.signal;
    if (!signal || signal.aborted) return;
    setResetting(true);
    await pending.current;
    try {
      const section = await evaluateTypicalSection(snapshot, [], signal);
      if (signal.aborted) return;
      setData(section);
      edits.current = [];
      clearEditError();
    } catch (error) {
      if (!signal.aborted) showEditError(error);
    } finally {
      if (!signal.aborted) setResetting(false);
    }
  }

  async function save() {
    updateMultipleAdditionalInputs(workingInputs);
    if (!typical) {
      close(false);
      return;
    }
    setSaving(true);
    try {
      await pending.current;
      if (useBridgeStore.getState().inputErrorDialog || request.current?.signal.aborted) return;
      saveTypicalSection(JSON.stringify(snapshot), edits.current);
      close(false);
    } finally {
      if (!request.current?.signal.aborted) setSaving(false);
    }
  }

  const subtab = typical?.tabs?.[active];
  const blocked = resetting || saving;
  const defaultsDisabled = isEditableRefTab ? false : !typical || blocked || (!data && !loadError);
  const saveDisabled = isEditableRefTab ? false : !typical || blocked || !data || !!loadError || hasInputError;

  const renderRows = (rows: TypicalRows[] = []) => rows.map((row, index) =>
    <div key={index} className={rowClass}>{row.fields.map(field => {
      const key = field.id;
      const state = key && data?.states[key];
      if (!key || !state || state === 'hidden') return null;
      return <DialogField key={key} className={typicalFieldClass} inputMode="decimal"
        field={{ ...field, precision: data?.precision[key] ?? additionalFieldPrecision(key) }}
        value={data?.values[key]} onEdit={state === 'editable' && !blocked ? value => applyEdit(key, value) : undefined} />;
    })}</div>);

  return <>
    <DialogFrame title="Additional Inputs" className="max-w-[1024px]" onClose={() => close(false)}>
      <div className="flex min-h-0 flex-col overflow-auto p-[5px]">
        <AdditionalTabs tabs={groups.map(tab => ({ label: tab.label }))}
          active={activeGroup} onSelect={setActiveGroup} panelId="additional-group-panel"
          label="Additional input groups" groupTabs />
        {schemaError && <div role="alert" className={errorClass}>Could not load inputs. {schemaError}
          <button type="button" className={`${additionalButtonClass} ml-3 text-xs`} onClick={() => setSchemaAttempt(value => value + 1)}>Retry</button>
        </div>}
        {!group ? !schemaError && <p role="status">Loading inputs…</p> : !typical ?
          <ReadOnlyAdditionalPanel
            key={group.main_id}
            schema={group.schema}
            values={{ ...snapshot, ...workingInputs }}
            onChange={handleFieldChange}
            onOpenBounds={() => setIsBoundsOpen(true)}
            onOpenAddCombo={() => setIsAddComboOpen(true)}
            onDeleteCombo={handleDeleteCustomCombo}
            label={group.label}
            labelledBy={`additional-group-panel-tab-${activeGroup}`}
            editable={isEditableRefTab}
          /> :
          <div id="additional-group-panel" role="tabpanel" aria-labelledby={`additional-group-panel-tab-${activeGroup}`}
            className="min-h-0 overflow-auto rounded-b-md border border-border px-1 pb-1.5" aria-busy={validating || resetting}>
            {loadError && <div role="alert" className={errorClass}>{loadError}
              <button type="button" className={`${additionalButtonClass} ml-3 text-xs`} onClick={() => setAttempt(value => value + 1)}>Retry</button>
            </div>}
            {!data ? !loadError && <p role="status">Loading Typical Section defaults…</p> : <>
              <div className="border-b border-border p-2"><StaticInputDiagram diagram="typical" /></div>
              <section className="px-4 pt-4 pb-3.5" aria-labelledby="additional-primary-title">
                <h3 id="additional-primary-title" className="mb-2.5 text-xs font-semibold">Inputs</h3>
                {renderRows(typical.primary_fields?.rows)}
              </section>
              <AdditionalTabs tabs={typical.tabs?.map(tab => ({
                label: tab.label ?? '',
                disabled: tab.disable || (tab.id === constants?.KEY_MD_TAB && snapshot[String(constants?.KEY_INCLUDE_MEDIAN)] !== 'Yes')
                  || (tab.id === constants?.KEY_RL_TAB && !['Single Side', 'Both Sides'].includes(String(snapshot[String(constants?.KEY_FOOTPATH)]))),
              })) ?? []} active={active} onSelect={setActive} panelId="additional-subtab" label="Typical Section subtabs" />
              <div id="additional-subtab" role="tabpanel" aria-labelledby={`additional-subtab-tab-${active}`}
                className="rounded-tr-md rounded-b-md border border-border px-[18px] pt-1.5 pb-3"
                style={{ '--dialog-label-width': `${subtab?.label_width ?? 200}px` } as React.CSSProperties}>
                {renderRows(subtab?.rows)}
              </div>
            </>}
          </div>}
      </div>
      <footer className="mx-[5px] mt-px mb-1.5 flex shrink-0 items-center justify-center gap-3 rounded-md border border-border bg-grouped px-2.5 py-2.5 min-[541px]:px-[22px]">
        <button type="button" className={footerButtonClass} disabled={defaultsDisabled} onClick={() => void reset()}>Defaults</button>
        <button type="button" className={footerButtonClass} disabled={saveDisabled} onClick={() => void save()}>Save</button>
      </footer>
    </DialogFrame>

    <SetBoundsModal
      isOpen={isBoundsOpen}
      onClose={() => setIsBoundsOpen(false)}
      lowerBound={workingInputs['design_options.deck.rebar_lower_bound'] || '12'}
      upperBound={workingInputs['design_options.deck.rebar_upper_bound'] || '25'}
      onSave={handleSaveBounds}
    />

    <AddLoadCombinationModal
      isOpen={isAddComboOpen}
      onClose={() => setIsAddComboOpen(false)}
      onSave={handleSaveCustomCombo}
    />
  </>;
}
