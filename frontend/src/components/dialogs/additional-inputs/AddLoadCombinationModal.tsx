import React, { useState, useEffect } from 'react';
import type { CombinationTableRow, CustomCombination } from '../../../services/additionalInputsDefaults';
import { dialogControlClass, dialogSelectClass } from '../dialogFieldClasses';
import { additionalButtonClass } from './additionalInputClasses';

interface AddLoadCombinationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (combination: CustomCombination) => void;
}

const LOAD_CASES = ['DL', 'DW', 'SIDL', 'LL', 'WL', 'EL', 'TL'];

export const AddLoadCombinationModal: React.FC<AddLoadCombinationModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [comboName, setComboName] = useState('');
  const [limitState, setLimitState] = useState<'ULS' | 'SLS'>('ULS');
  const [currentLoadCase, setCurrentLoadCase] = useState('DL');
  const [currentFactor, setCurrentFactor] = useState('1.00');
  const [rows, setRows] = useState<CombinationTableRow[]>([]);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setComboName('');
      setLimitState('ULS');
      setCurrentLoadCase('DL');
      setCurrentFactor('1.00');
      setRows([]);
      setSelectedRowIndex(null);
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAdd = () => {
    setErrorMsg('');
    const factorTrimmed = currentFactor.trim();
    if (!factorTrimmed || isNaN(Number(factorTrimmed))) {
      setErrorMsg('Please enter a valid numeric factor (e.g. 1.00, 1.35).');
      return;
    }

    const existingIndex = rows.findIndex((r) => r.loadCase === currentLoadCase);
    if (existingIndex !== -1) {
      setRows((prev) =>
        prev.map((r, i) => (i === existingIndex ? { ...r, factor: factorTrimmed } : r))
      );
      setSelectedRowIndex(existingIndex);
    } else {
      const newRow: CombinationTableRow = {
        sNo: rows.length + 1,
        loadCase: currentLoadCase,
        factor: factorTrimmed,
      };
      setRows((prev) => [...prev, newRow]);
      setSelectedRowIndex(rows.length);
    }
  };

  const handleRowClick = (index: number) => {
    setSelectedRowIndex(index);
    const row = rows[index];
    if (row) {
      setCurrentLoadCase(row.loadCase);
      setCurrentFactor(row.factor);
    }
  };

  const handleModify = () => {
    setErrorMsg('');
    if (selectedRowIndex === null || !rows[selectedRowIndex]) {
      setErrorMsg('Please select a row from the table to modify.');
      return;
    }
    const factorTrimmed = currentFactor.trim();
    if (!factorTrimmed || isNaN(Number(factorTrimmed))) {
      setErrorMsg('Please enter a valid numeric factor.');
      return;
    }

    setRows((prev) => {
      const updated = [...prev];
      updated[selectedRowIndex] = {
        ...updated[selectedRowIndex],
        loadCase: currentLoadCase,
        factor: factorTrimmed,
      };
      return updated;
    });
  };

  const handleDelete = () => {
    setErrorMsg('');
    if (selectedRowIndex === null || !rows[selectedRowIndex]) {
      setErrorMsg('Please select a row from the table to delete.');
      return;
    }

    setRows((prev) =>
      prev
        .filter((_, i) => i !== selectedRowIndex)
        .map((r, i) => ({ ...r, sNo: i + 1 }))
    );
    setSelectedRowIndex(null);
  };

  const handleSave = () => {
    setErrorMsg('');
    const trimmedName = comboName.trim();
    if (!trimmedName) {
      setErrorMsg('Combination Name cannot be empty.');
      return;
    }

    if (rows.length === 0) {
      setErrorMsg('Please add at least one load case to the combination table.');
      return;
    }

    const expr = rows.map((r) => `${r.factor}${r.loadCase}`).join(' + ');

    onSave({
      id: trimmedName,
      name: trimmedName,
      limitState,
      expr,
      rows,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[10010] flex items-center justify-center bg-black/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-[min(520px,94vw)] flex-col overflow-hidden rounded border border-accent-border bg-surface text-main shadow-lg">
        <div className="flex h-8 select-none items-center justify-between border-b border-accent-border bg-header px-2.5">
          <div className="flex items-center gap-2">
            <img src="/vectors/Osdag_logo.svg" alt="Osdag" width={18} height={18} className="block pointer-events-none" />
            <span className="text-[12.5px] font-bold text-main">Add Load Combination</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border-0 bg-transparent px-1.5 py-0.5 text-[15px] leading-none font-bold text-main hover:text-danger"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-3 p-4 text-xs">
          {errorMsg && (
            <div className="rounded border border-danger/40 bg-danger-bg px-2 py-1.5 text-[11px] text-danger">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[11.5px] font-semibold">Combination Name:</label>
              <input
                type="text"
                value={comboName}
                placeholder="e.g. Custom_1"
                onChange={(e) => {
                  setComboName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                className={dialogControlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11.5px] font-semibold">Limit State:</label>
              <select
                value={limitState}
                onChange={(e) => setLimitState(e.target.value as 'ULS' | 'SLS')}
                className={dialogSelectClass}
              >
                <option value="ULS">ULS (Ultimate Limit State)</option>
                <option value="SLS">SLS (Serviceability Limit State)</option>
              </select>
            </div>
          </div>

          <div className="flex items-end gap-2 border-t border-border pt-2">
            <div className="flex flex-1 flex-col gap-1">
              <label className="text-[11.5px] font-semibold">Load Case:</label>
              <select
                value={currentLoadCase}
                onChange={(e) => setCurrentLoadCase(e.target.value)}
                className={dialogSelectClass}
              >
                {LOAD_CASES.map((lc) => (
                  <option key={lc} value={lc}>{lc}</option>
                ))}
              </select>
            </div>
            <div className="flex w-[110px] flex-col gap-1">
              <label className="text-[11.5px] font-semibold">Partial Factor:</label>
              <input
                type="text"
                value={currentFactor}
                onChange={(e) => setCurrentFactor(e.target.value)}
                className={`${dialogControlClass} text-right`}
              />
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={handleAdd} className={`${additionalButtonClass} px-2.5! py-1! text-xs`}>
                Add
              </button>
              <button type="button" onClick={handleModify} className={`${additionalButtonClass} px-2.5! py-1! text-xs`}>
                Modify
              </button>
              <button type="button" onClick={handleDelete} className={`${additionalButtonClass} px-2.5! py-1! text-xs`}>
                Delete
              </button>
            </div>
          </div>

          <div className="h-[160px] overflow-y-auto rounded border border-border bg-surface">
            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr className="sticky top-0 border-b border-border bg-grouped">
                  <th className="w-14 border-b border-border p-1.5 text-center font-semibold">S.No</th>
                  <th className="border-b border-border p-1.5 text-center font-semibold">Load Case</th>
                  <th className="border-b border-border p-1.5 text-center font-semibold">Partial Safety Factor</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-4 text-center text-muted">
                      No load cases added yet. Select a load case and click Add.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const isSelected = selectedRowIndex === idx;
                    return (
                      <tr
                        key={idx}
                        onClick={() => handleRowClick(idx)}
                        className={`cursor-pointer border-b border-border transition-colors ${
                          isSelected ? 'bg-accent/20 font-semibold' : 'hover:bg-grouped'
                        }`}
                      >
                        <td className="p-1.5 text-center">{row.sNo}</td>
                        <td className="p-1.5 text-center font-semibold">{row.loadCase}</td>
                        <td className="p-1.5 text-center">{row.factor}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-border pt-2">
            <button type="button" onClick={onClose} className={`${additionalButtonClass} text-xs`}>
              Cancel
            </button>
            <button type="button" onClick={handleSave} className={`${additionalButtonClass} text-xs`}>
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
