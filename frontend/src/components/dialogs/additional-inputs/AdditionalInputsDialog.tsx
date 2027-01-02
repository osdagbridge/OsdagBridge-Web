/**
 * Keep a local draft until Save.
 * Tab 1 (Typical Section Details) uses evaluateTypicalSection;
 * Tabs 3 (Loading), 4 (Analysis/Design Options), and 5 (Design Options Cont.)
 * load Core defaults and IRC 6 calculations from backend endpoints.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useBridgeStore } from '../../../store/useBridgeStore';
import { fetchAdditionalInputsSchema } from '../../../services/api';
import {
  computeLoadingValues,
  evaluateTypicalSection,
  fetchAdditionalInputsDefaults,
  loadTypicalDefaults,
  type TypicalDraft,
} from '../../../services/additionalInputs';
import type {
  AdditionalFieldValues,
  AdditionalTab,
  CustomCombination,
  Irc6Combination,
} from '../../../types/additionalInputs';
import { DialogFrame } from '../DialogFrame';
import { dialogButtonClass } from '../dialogFieldClasses';
import { AdditionalTabs } from './AdditionalTabs';
import { AdditionalInputPanel } from './AdditionalInputPanel';
import { AdditionalReferencePanel } from './AdditionalReferencePanel';
import { SetBoundsModal } from './SetBoundsModal';
import { AddLoadCombinationModal } from './AddLoadCombinationModal';

const errorClass = 'my-1.5 text-xs text-danger';
const footerButtonClass = `${dialogButtonClass} min-w-20 text-xs min-[541px]:min-w-[120px]`;

export function AdditionalInputsDialog() {
  const close = useBridgeStore(s => s.setAdditionalInputsOpen);
  const saveTypicalSection = useBridgeStore(s => s.saveTypicalSection);
  const additionalInputs = useBridgeStore(s => s.additionalInputs);
  const updateMultipleAdditionalInputs = useBridgeStore(s => s.updateMultipleAdditionalInputs);
  const constants = useBridgeStore(s => s.constants);
  const hasInputError = useBridgeStore(s => s.inputErrorDialog !== null);
  const [snapshot] = useState(() => ({ ...useBridgeStore.getState().inputs }));
  // Only these Basic Inputs change the section defaults. Others, such as a steel grade, must keep saved edits.
  const [basicInputs] = useState(() => JSON.stringify([
    constants?.KEY_SPAN, constants?.KEY_CARRIAGEWAY_WIDTH, constants?.KEY_INCLUDE_MEDIAN,
    constants?.KEY_FOOTPATH, constants?.KEY_DESIGN_MODE,
  ].map(key => snapshot[String(key)])));
  const [draft, setDraft] = useState<TypicalDraft | undefined>(() => {
    const saved = useBridgeStore.getState().savedTypicalSection;
    return saved?.basicInputs === basicInputs ? saved : undefined;
  });
  const [defaults, setDefaults] = useState<AdditionalFieldValues>();
  const [groups, setGroups] = useState<AdditionalTab[]>([]);
  const [activeGroup, setActiveGroup] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [schemaError, setSchemaError] = useState('');
  const [schemaAttempt, setSchemaAttempt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [validating, setValidating] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const request = useRef<AbortController | null>(null);
  const pending = useRef(Promise.resolve(draft));
  const computeAbort = useRef<AbortController | null>(null);

  const [workingInputs, setWorkingInputs] = useState<Record<string, any>>(() => ({
    ...additionalInputs,
  }));
  const [irc6Combinations, setIrc6Combinations] = useState<Irc6Combination[]>([]);
  const [refDefaultsLoaded, setRefDefaultsLoaded] = useState(false);
  const [isBoundsOpen, setIsBoundsOpen] = useState(false);
  const [isAddComboOpen, setIsAddComboOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setSchemaError('');
    void fetchAdditionalInputsSchema().then(tabs => {
      if (active) setGroups(tabs);
    }).catch(error => {
      if (active) setSchemaError(String(error));
    });
    return () => { active = false; };
  }, [schemaAttempt]);

  useEffect(() => {
    // Shared defaults can finish after Close. Cancel only this dialog's edits.
    const controller = new AbortController();
    request.current = controller;
    setLoadError('');
    void loadTypicalDefaults(snapshot).then(section => {
      if (!controller.signal.aborted) setDefaults(section);
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error.message);
    });
    void fetchAdditionalInputsDefaults(snapshot, controller.signal).then(res => {
      if (controller.signal.aborted) return;
      setIrc6Combinations(res.irc6_combinations);
      setWorkingInputs(prev => ({
        ...res.values,
        ...prev,
      }));
      setRefDefaultsLoaded(true);
    }).catch(() => {
      // Errors surface via loadError if Typical Section also fails or can be retried.
    });
    return () => {
      controller.abort();
      computeAbort.current?.abort();
    };
  }, [attempt, snapshot]);

  const typicalIndex = groups.findIndex(tab => tab.schema.id === constants?.KEY_TS_TAB);
  const activeTabIndex = groups.length ? activeGroup : 0;
  const currentTab = groups[activeTabIndex];
  const isTypicalTab = typicalIndex !== -1 && activeTabIndex === typicalIndex;
  const isEditableRefTab = Boolean(
    currentTab && ['loading.main', 'design_options.main', 'design_options_cont.main'].includes(currentTab.main_id ?? '')
  ) || (!isTypicalTab && activeTabIndex >= 2);

  function handleRefFieldChange(id: string, value: any) {
    setWorkingInputs(prev => {
      const next = { ...prev, [id]: value };
      if (
        (id.startsWith('loading.seismic_load.') ||
          id.startsWith('loading.wind_load.') ||
          id.startsWith('loading.temperature_load.')) &&
        !id.includes('computed')
      ) {
        computeAbort.current?.abort();
        const controller = new AbortController();
        computeAbort.current = controller;
        void computeLoadingValues(next, snapshot, controller.signal)
          .then(computed => {
            if (!controller.signal.aborted) {
              setWorkingInputs(curr => ({ ...curr, ...computed }));
            }
          })
          .catch(() => {});
      }
      return next;
    });
  }

  function handleSaveBounds(lower: string, upper: string) {
    setWorkingInputs(prev => ({
      ...prev,
      'design_options.deck.rebar_lower_bound': lower,
      'design_options.deck.rebar_upper_bound': upper,
    }));
  }

  function handleSaveCustomCombo(newCombo: CustomCombination) {
    setWorkingInputs(prev => {
      const existing: CustomCombination[] = prev['loading.load_combination.combinations'] || [];
      const updated = [...existing.filter(c => c.name !== newCombo.name), newCombo];
      return {
        ...prev,
        'loading.load_combination.combinations': updated,
        [`loading.load_combination.${newCombo.id}`]: true,
      };
    });
  }

  function handleDeleteCustomCombo(comboId: string) {
    setWorkingInputs(prev => {
      const existing: CustomCombination[] = prev['loading.load_combination.combinations'] || [];
      const updated = existing.filter(c => c.id !== comboId);
      const copy: Record<string, any> = { ...prev, 'loading.load_combination.combinations': updated };
      delete copy[`loading.load_combination.${comboId}`];
      return copy;
    });
  }

  function applyEdit(key: string, value: string) {
    const signal = request.current?.signal;
    if (!signal || signal.aborted) return;
    // Blur can enqueue an edit just before Save. Always use the last accepted result.
    setValidating(true);
    const next = pending.current.then(async previous => {
      if (signal.aborted) return previous;
      const edits = [...(previous?.edits ?? []), { key, value }];
      try {
        const section = await evaluateTypicalSection(snapshot, edits, signal);
        if (signal.aborted) return previous;
        const accepted = { edits, section };
        setDraft(accepted);
        return accepted;
      } catch (error) {
        if (!signal.aborted) {
          const message = error instanceof Error ? error.message : String(error);
          useBridgeStore.getState().showInputErrorDialog(message, () => {}, { type: 'critical' });
        }
        return previous;
      }
    });
    pending.current = next;
    void next.then(() => {
      if (pending.current === next && !signal.aborted) setValidating(false);
    });
  }

  async function finish(action: 'defaults' | 'save') {
    if (action === 'defaults') {
      if (isEditableRefTab) {
        setBlocked(true);
        try {
          const res = await fetchAdditionalInputsDefaults(snapshot, request.current?.signal);
          if (!request.current?.signal.aborted) {
            setIrc6Combinations(res.irc6_combinations);
            setWorkingInputs(res.values);
          }
        } finally {
          if (!request.current?.signal.aborted) setBlocked(false);
        }
        return;
      }
      setBlocked(true);
      const accepted = await pending.current;
      if (request.current?.signal.aborted) return;
      setBlocked(false);
      if (useBridgeStore.getState().inputErrorDialog || accepted === undefined && !defaults) return;
      pending.current = Promise.resolve(undefined);
      setDraft(undefined);
      return;
    }

    updateMultipleAdditionalInputs(workingInputs);
    if (!isTypicalTab) {
      return;
    }
    setBlocked(true);
    const accepted = await pending.current;
    if (request.current?.signal.aborted) return;
    setBlocked(false);
    if (useBridgeStore.getState().inputErrorDialog) return;
    saveTypicalSection(basicInputs, accepted);
  }

  const typicalDisabled = !groups[typicalIndex] || blocked || !defaults || hasInputError;
  const footerDisabled = isEditableRefTab ? (blocked || !refDefaultsLoaded) : typicalDisabled;

  return (
    <>
      <DialogFrame title="Additional Inputs" className="max-w-[1024px]" onClose={() => close(false)}>
        <div className="flex min-h-0 flex-col overflow-auto p-[5px]">
          <AdditionalTabs
            tabs={groups.map((tab, index) => ({
              label: tab.label,
              disabled: tab.main_id === 'member_properties.main' || index === 1,
            }))}
            active={activeTabIndex}
            onSelect={setActiveGroup}
            panelId="additional-group-panel"
            label="Additional input groups"
            groupTabs
          />
          {schemaError && (
            <div role="alert" className={errorClass}>
              Could not load inputs. {schemaError}
              <button
                type="button"
                className={`${dialogButtonClass} ml-3 text-xs`}
                onClick={() => setSchemaAttempt(value => value + 1)}
              >
                Retry
              </button>
            </div>
          )}
          {!currentTab ? (
            !schemaError && <p role="status">Loading inputs…</p>
          ) : isTypicalTab ? (
            <div
              id="additional-group-panel"
              role="tabpanel"
              aria-labelledby={`additional-group-panel-tab-${activeTabIndex}`}
              className="min-h-0 overflow-auto rounded-b-md border border-border px-1 pb-1.5"
              aria-busy={validating}
            >
              {loadError && (
                <div role="alert" className={errorClass}>
                  {loadError}
                  <button
                    type="button"
                    className={`${dialogButtonClass} ml-3 text-xs`}
                    onClick={() => setAttempt(value => value + 1)}
                  >
                    Retry
                  </button>
                </div>
              )}
              {!defaults ? (
                !loadError && <p role="status">Loading Typical Section defaults…</p>
              ) : (
                <AdditionalInputPanel
                  group={currentTab}
                  data={draft?.section ?? defaults}
                  onEdit={typicalDisabled ? undefined : applyEdit}
                />
              )}
            </div>
          ) : (
            <AdditionalReferencePanel
              key={currentTab.main_id ?? currentTab.schema.id}
              schema={currentTab.schema}
              values={{ ...snapshot, ...workingInputs }}
              irc6Combinations={irc6Combinations}
              onChange={handleRefFieldChange}
              onOpenBounds={() => setIsBoundsOpen(true)}
              onOpenAddCombo={() => setIsAddComboOpen(true)}
              onDeleteCombo={handleDeleteCustomCombo}
              label={currentTab.label}
              labelledBy={`additional-group-panel-tab-${activeTabIndex}`}
              editable={isEditableRefTab}
            />
          )}
        </div>
        <footer className="mx-[5px] mt-px mb-1.5 flex shrink-0 items-center justify-center gap-3 rounded-md border border-border bg-grouped px-2.5 py-2.5 min-[541px]:px-[22px]">
          <button
            type="button"
            className={footerButtonClass}
            disabled={footerDisabled}
            onClick={() => void finish('defaults')}
          >
            Defaults
          </button>
          <button
            type="button"
            className={footerButtonClass}
            disabled={footerDisabled}
            onClick={() => void finish('save')}
          >
            Save
          </button>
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
    </>
  );
}
