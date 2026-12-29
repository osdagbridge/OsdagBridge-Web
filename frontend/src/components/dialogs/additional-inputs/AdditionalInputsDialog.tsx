/** Keep a local draft until Save. Only Typical Section accepts edits. */
import React, { useEffect, useRef, useState } from 'react';
import { useBridgeStore } from '../../../store/useBridgeStore';
import { fetchAdditionalInputsSchema } from '../../../services/api';
import { evaluateTypicalSection, loadTypicalDefaults, type TypicalDraft } from '../../../services/typicalSection';
import type { AdditionalFieldValues, AdditionalTab } from '../../../types/additionalInputs';
import { DialogFrame } from '../DialogFrame';
import { dialogButtonClass } from '../dialogFieldClasses';
import { AdditionalTabs } from './AdditionalTabs';
import { AdditionalInputPanel } from './AdditionalInputPanel';

const errorClass = 'my-1.5 text-xs text-danger';
const footerButtonClass = `${dialogButtonClass} min-w-20 text-xs min-[541px]:min-w-[120px]`;

export function AdditionalInputsDialog() {
  const close = useBridgeStore(s => s.setAdditionalInputsOpen);
  const saveTypicalSection = useBridgeStore(s => s.saveTypicalSection);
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
  const [loadError, setLoadError] = useState('');
  const [schemaError, setSchemaError] = useState('');
  const [schemaAttempt, setSchemaAttempt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [validating, setValidating] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const request = useRef<AbortController | null>(null);
  const pending = useRef(Promise.resolve(draft));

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
    return () => controller.abort();
  }, [attempt, snapshot]);

  const activeGroup = groups.findIndex(tab => tab.schema.id === constants?.KEY_TS_TAB);
  const typical = groups[activeGroup];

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
    setBlocked(true);
    const accepted = await pending.current;
    if (request.current?.signal.aborted) return;
    setBlocked(false);
    if (useBridgeStore.getState().inputErrorDialog) return;
    if (action === 'defaults') {
      pending.current = Promise.resolve(undefined);
      setDraft(undefined);
    } else {
      saveTypicalSection(basicInputs, accepted);
      close(false);
    }
  }

  const disabled = !typical || blocked || !defaults || hasInputError;
  return <DialogFrame title="Additional Inputs" className="max-w-[1024px]" onClose={() => close(false)}>
    <div className="flex min-h-0 flex-col overflow-auto p-[5px]">
      <AdditionalTabs tabs={groups.map((tab, index) => ({ label: tab.label, disabled: index !== activeGroup }))}
        active={activeGroup} panelId="additional-group-panel"
        label="Additional input groups" groupTabs />
      {schemaError && <div role="alert" className={errorClass}>Could not load inputs. {schemaError}
        <button type="button" className={`${dialogButtonClass} ml-3 text-xs`} onClick={() => setSchemaAttempt(value => value + 1)}>Retry</button>
      </div>}
      {!typical ? !schemaError && <p role="status">Loading inputs…</p> :
        <div id="additional-group-panel" role="tabpanel" aria-labelledby={`additional-group-panel-tab-${activeGroup}`}
          className="min-h-0 overflow-auto rounded-b-md border border-border px-1 pb-1.5"
          aria-busy={validating}>
          {loadError && <div role="alert" className={errorClass}>{loadError}
            <button type="button" className={`${dialogButtonClass} ml-3 text-xs`} onClick={() => setAttempt(value => value + 1)}>Retry</button>
          </div>}
          {!defaults ? !loadError && <p role="status">Loading Typical Section defaults…</p> :
            <AdditionalInputPanel group={typical} data={draft?.section ?? defaults}
              onEdit={disabled ? undefined : applyEdit} />}
        </div>}
    </div>
    <footer className="mx-[5px] mt-px mb-1.5 flex shrink-0 items-center justify-center gap-3 rounded-md border border-border bg-grouped px-2.5 py-2.5 min-[541px]:px-[22px]">
      <button type="button" className={footerButtonClass} disabled={disabled} onClick={() => void finish('defaults')}>Defaults</button>
      <button type="button" className={footerButtonClass} disabled={disabled} onClick={() => void finish('save')}>Save</button>
    </footer>
  </DialogFrame>;
}
