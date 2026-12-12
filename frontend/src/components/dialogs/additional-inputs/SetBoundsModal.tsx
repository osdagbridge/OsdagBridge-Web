import React, { useState, useEffect } from 'react';
import { dialogControlClass } from '../dialogFieldClasses';
import { additionalButtonClass } from './additionalInputClasses';

interface SetBoundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lowerBound: string;
  upperBound: string;
  onSave: (lower: string, upper: string) => void;
}

export const SetBoundsModal: React.FC<SetBoundsModalProps> = ({
  isOpen,
  onClose,
  lowerBound,
  upperBound,
  onSave,
}) => {
  const [lower, setLower] = useState(lowerBound || '12');
  const [upper, setUpper] = useState(upperBound || '25');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLower(lowerBound || '12');
      setUpper(upperBound || '25');
      setError(null);
    }
  }, [isOpen, lowerBound, upperBound]);

  if (!isOpen) return null;

  const handleOK = () => {
    const l = parseFloat(lower);
    const u = parseFloat(upper);
    if (isNaN(l) || isNaN(u)) {
      setError('Please enter valid numeric values for bounds.');
      return;
    }
    if (l < 8.0 || l > 40.0) {
      setError('Lower bound must be between 8 and 40 mm.');
      return;
    }
    if (u < 8.0 || u > 40.0) {
      setError('Upper bound must be between 8 and 40 mm.');
      return;
    }
    if (l > u) {
      setError('Lower bound cannot be greater than upper bound.');
      return;
    }
    onSave(lower.trim(), upper.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[10010] flex items-center justify-center bg-black/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-[min(370px,92vw)] flex-col overflow-hidden rounded border border-accent-border bg-surface text-main shadow-lg">
        <div className="flex h-8 select-none items-center justify-between border-b border-accent-border bg-header px-2.5">
          <div className="flex items-center gap-2">
            <img src="/vectors/Osdag_logo.svg" alt="Osdag" width={18} height={18} className="block pointer-events-none" />
            <span className="text-[12.5px] font-bold text-main">Set Bounds</span>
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

        <div className="flex flex-col gap-3.5 p-4 text-xs">
          {error && (
            <div className="rounded border border-danger/40 bg-danger-bg px-2 py-1.5 text-[11px] text-danger">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <label className="text-[11.5px] font-semibold">Lower Bound (mm):</label>
            <input
              type="text"
              value={lower}
              placeholder="Min: 8.00"
              onChange={(e) => {
                setLower(e.target.value);
                if (error) setError(null);
              }}
              className={`${dialogControlClass} w-[140px]!`}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="text-[11.5px] font-semibold">Upper Bound (mm):</label>
            <input
              type="text"
              value={upper}
              placeholder="Max: 40.00"
              onChange={(e) => {
                setUpper(e.target.value);
                if (error) setError(null);
              }}
              className={`${dialogControlClass} w-[140px]!`}
            />
          </div>

          <div className="mt-1 flex justify-end gap-2.5 border-t border-border pt-2.5">
            <button type="button" onClick={onClose} className={`${additionalButtonClass} text-xs`}>
              Cancel
            </button>
            <button type="button" onClick={handleOK} className={`${additionalButtonClass} text-xs`}>
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
