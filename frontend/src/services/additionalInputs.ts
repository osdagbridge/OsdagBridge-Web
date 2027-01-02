import type {
  AdditionalDefaultsResponse,
  AdditionalFieldValues,
  InputValues,
} from '../types/additionalInputs';
import { apiClient } from './api';

export interface TypicalEdit { key: string; value: string }
export interface TypicalDraft {
  edits: TypicalEdit[];
  section: AdditionalFieldValues;
}

// Keep only the latest Basic Inputs. A rejected request must be retryable.
let defaults: { key: string; request: Promise<AdditionalFieldValues> } | undefined;

export function loadTypicalDefaults(inputs: InputValues) {
  const key = JSON.stringify(inputs);
  if (defaults?.key === key) return defaults.request;
  const request = evaluateTypicalSection(inputs, []).catch(error => {
    if (defaults?.request === request) defaults = undefined;
    throw error;
  });
  defaults = { key, request };
  return request;
}

export async function evaluateTypicalSection(inputs: InputValues, edits: TypicalEdit[], signal?: AbortSignal) {
  try {
    const { data } = await apiClient.post<AdditionalFieldValues>('/additional-inputs/typical-section', { inputs, edits }, { signal });
    return data;
  } catch (error) {
    const detail = (error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail;
    if (typeof detail === 'string') throw new Error(detail);
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      throw new Error(Object.values(detail).join(' '));
    }
    throw error;
  }
}

// Placeholders for the other Additional Inputs tabs.

export async function evaluateMemberProperties() {}

export async function evaluateLoading() {}

export async function evaluateDesignOptions() {}

export async function evaluateDesignOptionsCont() {}

export async function fetchAdditionalInputsDefaults(inputs: InputValues, signal?: AbortSignal) {
  const { data } = await apiClient.post<AdditionalDefaultsResponse>('/additional-inputs/defaults', { inputs }, { signal });
  return data;
}

export async function computeLoadingValues(
  values: Record<string, any>,
  inputs: InputValues,
  signal?: AbortSignal,
) {
  const { data } = await apiClient.post<{ computed: Record<string, string> }>(
    '/additional-inputs/compute-loading',
    { values, inputs },
    { signal },
  );
  return data.computed;
}
