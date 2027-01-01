/**
 * useBridgeStore.ts
 *
 * Zustand store for the OsdagBridge frontend.
 * Manages UI state for the input dock, output dock, log dock, and shared layout.
 *
 * Constants loading behaviour:
 *   - On mount, fetchSchema() first calls fetchConstants() to load all KEY_* and
 *     TYPE_* values from GET /api/v1/constants (the single source of truth).
 *   - If constants fail to load, constantsError is set and the app shows a clear
 *     error state — no hardcoded fallback constants are used silently.
 *   - Schema is loaded after constants so normalizeSchemaPayload can use real keys.
 *
 * Schema loading behaviour:
 *   - On mount, fetchSchema() attempts to load the bridge input schema from the backend.
 *   - If the backend is unreachable, schemaError is set and schema stays empty.
 *   - No static fallback schema is used; the input dock shows an error state instead.
 */
import { create } from 'zustand';
import { UIFieldSchema, BridgeConstants } from '../types/schema';
import { OsiLoadResponse } from '../types/osi';
import {
  fetchMaterialCatalogue as apiFetchMaterialCatalogue,
  type MaterialCatalogue,
  type MaterialDialogSelection,
} from '../services/materialInputs';
import {
  fetchConstants as apiFetchConstants,
  fetchBasicSchema,
  fetchSteelMaterials,
  fetchConcreteMaterials,
  saveOSI_inputs,
  loadOSI_inputs,
  extractApiErrorMessage,
  type ConcreteMaterial,
  type SteelMaterial,
} from '../services/api';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface LogEntry {
  id: string;
  timestamp: string;
  message: string;
  level: 'info' | 'error' | 'success' | 'warning' | 'stdout_print';
}
export type MessageBoxType = 'warning' | 'critical';

function formatLogTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function createInitialLogEntry(): LogEntry {
  const timestamp = formatLogTimestamp();
  return {
    id: `init-${Date.now()}`,
    timestamp,
    message: `[${timestamp}] Log initialized`,
    level: 'info',
  };
}

interface BridgeState {
  // ── Backend constants (KEY_* / TYPE_* from GET /api/v1/constants) ──────────
  constants: BridgeConstants | null;
  constantsLoading: boolean;
  constantsError: string | null;

  // ── Input schema ───────────────────────────────────────────────────────────
  inputs: Record<string, any>;
  additionalInputs: Record<string, any>;
  schema: UIFieldSchema[];
  schemaLoading: boolean;
  schemaError: string | null;
  steelMaterials: SteelMaterial[];
  concreteMaterials: ConcreteMaterial[];
  isLocationModalOpen: boolean;
  materialDialog: MaterialDialogSelection | null;
  materialCatalogue: MaterialCatalogue | null;

  // ── UI dock visibility ─────────────────────────────────────────────────────
  isDockCollapsed: boolean;
  isOutputDockCollapsed: boolean;
  isLocked: boolean;
  collapsedContainers: Record<string, boolean>;

  // ── Output dock (display values) ───────────────────────────────────────────
  outputCollapsedSections: Record<string, boolean>;
  analysisMember: string | null;
  analysisLoadCase: string | null;
  analysisForce: string | null;
  analysisDisplayOptions: Record<string, boolean>;
  designMember: string | null;
  designLoadCase: string | null;
  dcrValues: Record<string, number> | null;
  /** Null until a design run has completed and returned results. */
  srcValues: Record<string, number> | null;

  // ── Log dock ───────────────────────────────────────────────────────────────
  isLogDockOpen: boolean;
  isLogDockCollapsed: boolean;
  logWindowTitle: string;
  logProgress: number | null;
  logs: LogEntry[];

  // ── Theme ──────────────────────────────────────────────────────────────────
  darkMode: boolean;

  // ── Input Error Dialog ─────────────────────────────────────────────────────
  /** Mirrors desktop CustomMessageBox; title defaults to "Input Error", type to "warning". */
  inputErrorDialog: { message: string; onOk: () => void; title?: string; type?: MessageBoxType } | null;

  // ── Actions ────────────────────────────────────────────────────────────────
  fetchConstants: () => Promise<void>;
  fetchSchema: () => Promise<void>;
  updateField: (key: string, value: any) => void;
  setMaterialDialog: (selection: MaterialDialogSelection | null) => void;
  fetchMaterialCatalogue: (refresh?: boolean) => Promise<MaterialCatalogue>;
  toggleLock: () => void;
  toggleDock: () => void;
  toggleOutputDock: () => void;
  toggleOutputSection: (section: string) => void;
  setAnalysisMember: (m: string | null) => void;
  setAnalysisLoadCase: (lc: string | null) => void;
  setAnalysisForce: (f: string | null) => void;
  toggleAnalysisDisplayOption: (key: string) => void;
  setDesignMember: (m: string | null) => void;
  setDesignLoadCase: (lc: string | null) => void;
  toggleContainer: (container: string) => void;
  toggleLogDock: (open?: boolean) => void;
  toggleLogDockCollapse: () => void;
  resetLogs: () => void;
  toggleDarkMode: () => void;
  setLocationModalOpen: (open: boolean) => void;
  showInputErrorDialog: (
    message: string,
    onOk: () => void,
    options?: { title?: string; type?: MessageBoxType },
  ) => void;
  dismissInputErrorDialog: () => void;

  // OSI Save/Load (wired to the BFF native-dialog endpoints)
  /** Web analog of CustomWindow.saveOSI_inputs (via the BFF native dialog). */
  saveInputs: () => Promise<void>;
  /** Web analog of CustomWindow.loadOSI_inputs (via the BFF native dialog). */
  loadInputs: () => Promise<void>;
  /** Web analog of InputDock.populate_from_dict: replace form state from an OSI dict. */
  populateFromDict: (data: Record<string, any>) => void;
  appendLog: (level: LogEntry['level'], message: string) => void;
  osiBusy: boolean;

  // UI-only no-ops (kept so existing JSX references compile)
  saveLogs: () => void;
  export3DModel: (format: string) => void;
  exportCadImage: () => void;
  runDesign: () => void;
  resetInputs: () => void;
  setAdditionalInputsOpen: (open: boolean) => void;
  setSteelDesignModalOpen: (open: boolean) => void;
  setTransverseDesignModalOpen: (open: boolean) => void;
  setDeckDesignModalOpen: (open: boolean) => void;
  setGenerateResultsModalOpen: (open: boolean) => void;
  setReportModalOpen: (open: boolean) => void;
  requireDesignCheck: () => boolean;

  // Viewport tab (kept for Header compatibility)
  activeViewportTab: 'plan' | 'cross_section' | 'dual' | '3d' | 'plots';
  setActiveViewportTab: (tab: 'plan' | 'cross_section' | 'dual' | '3d' | 'plots') => void;
  showCrossSection: boolean;
  showTopView: boolean;
  toggleCrossSection: () => void;
  toggleTopView: () => void;
  toggleCad3dView: () => void;
  togglePlotsView: () => void;
}

// ── Store ─────────────────────────────────────────────────────────────────────

let constantsPromise: Promise<BridgeConstants> | null = null;
let materialCataloguePromise: Promise<MaterialCatalogue> | null = null;

export const useBridgeStore = create<BridgeState>((set, get) => ({
  // ── Backend constants ──────────────────────────────────────────────────────
  constants: null,
  constantsLoading: false,
  constantsError: null,

  // ── Input schema ───────────────────────────────────────────────────────────
  inputs: {},
  additionalInputs: {},
  schema: [],
  schemaLoading: false,
  schemaError: null,
  steelMaterials: [],
  concreteMaterials: [],
  isLocationModalOpen: false,
  materialDialog: null,
  materialCatalogue: null,

  // ── Dock state ─────────────────────────────────────────────────────────────
  isDockCollapsed: false,
  isOutputDockCollapsed: false,
  isLocked: false,
  collapsedContainers: {},

  // ── Output dock (defaults to null before design run) ──────────────────────
  outputCollapsedSections: {},
  analysisMember: null,
  analysisLoadCase: null,
  analysisForce: null,
  analysisDisplayOptions: {},
  designMember: null,
  designLoadCase: null,
  dcrValues: null,

  // ── Log dock (static) ─────────────────────────────────────────────────────
  isLogDockOpen: true,
  isLogDockCollapsed: false,
  logWindowTitle: 'Log Window',
  logProgress: null,
  logs: [createInitialLogEntry()],
  srcValues: null,

  // ── Theme ──────────────────────────────────────────────────────────────────
  darkMode: false,

  // ── Input Error Dialog ─────────────────────────────────────────────────────
  inputErrorDialog: null,

  // ── OSI Save/Load ──────────────────────────────────────────────────────────
  osiBusy: false,

  // ── Viewport (display-only, drives Header button state) ───────────────────
  activeViewportTab: 'dual',
  showCrossSection: true,
  showTopView: true,

  // ── Actions ────────────────────────────────────────────────────────────────

  /**
   * Fetch KEY_* / TYPE_* constants from GET /api/v1/constants.
   * Must succeed before the schema or any key-dependent logic runs.
   * Single in-flight request guarantees it only fetches once.
   */
  fetchConstants: async () => {
    if (get().constants) return;
    if (constantsPromise) {
      try {
        await constantsPromise;
      } catch {
        // Handled in original caller
      }
      return;
    }
    set({ constantsLoading: true, constantsError: null });
    try {
      constantsPromise = apiFetchConstants();
      const constants = await constantsPromise;
      set({ constants, constantsLoading: false, constantsError: null });
    } catch (err) {
      constantsPromise = null;
      set({
        constants: null,
        constantsLoading: false,
        constantsError:
          err instanceof Error
            ? err.message
            : 'Unable to load backend constants. Check that the backend server is running.',
      });
    }
  },

  fetchSchema: async () => {
    // Step 1: ensure constants are loaded (single source of truth).
    if (!get().constants) {
      await get().fetchConstants();
    }
    // If constants failed, propagate the error to the schema state as well so
    // the InputDock shows a single coherent error message.
    const constants = get().constants;
    if (!constants) {
      set({
        schema: [],
        schemaLoading: false,
        schemaError:
          get().constantsError ??
          'Backend constants could not be loaded. The input schema cannot be displayed.',
      });
      return;
    }

    // Step 2: load schema using the now-available constants.
    set({ schemaLoading: true, schemaError: null });
    try {
      // Failure here propagates to the catch block and leaves the input dock
      // unloaded (no static fallback). Ancillary endpoints (materials)
      // fall back internally and do not throw.
      const schemaData = await fetchBasicSchema(constants);

      const [steelMaterials, concreteMaterials] = await Promise.all([
        fetchSteelMaterials(),
        fetchConcreteMaterials(),
      ]);

      // Populate inputs from schema-provided defaults only.
      // /api/v1/schema already supplies a 'default' for every field, so no
      // manual per-key fallbacks are needed here.
      const initialInputs: Record<string, any> = { ...get().inputs };
      schemaData.forEach((f) => {
        if (f.default !== undefined && f.default !== null && initialInputs[f.key] === undefined) {
          initialInputs[f.key] = f.default;
        }
      });

      set({
        schema: schemaData,
        inputs: initialInputs,
        schemaLoading: false,
        schemaError: null,
        steelMaterials,
        concreteMaterials,
      });
    } catch (err) {
      set({
        schema: [],
        schemaLoading: false,
        schemaError:
          err instanceof Error
            ? err.message
            : 'Unable to connect to backend server. The input schema could not be loaded.',
      });
    }
  },

  updateField: (key, value) => {
    set((state) => ({
      inputs: { ...state.inputs, [key]: value },
    }));
  },

  setMaterialDialog: (selection) => set({ materialDialog: selection }),
  fetchMaterialCatalogue: (refresh = false) => {
    const catalogue = get().materialCatalogue;
    if (catalogue && !refresh) return Promise.resolve(catalogue);
    // Share the in-flight request across startup, dialogs and Retry.
    if (!materialCataloguePromise) {
      materialCataloguePromise = apiFetchMaterialCatalogue()
        .then((data) => {
          set({ materialCatalogue: data });
          return data;
        })
        .finally(() => { materialCataloguePromise = null; });
    }
    return materialCataloguePromise;
  },

  toggleLock: () => set((state) => ({ isLocked: !state.isLocked })),
  toggleDock: () => set((state) => ({ isDockCollapsed: !state.isDockCollapsed })),
  toggleOutputDock: () => set((state) => ({ isOutputDockCollapsed: !state.isOutputDockCollapsed })),

  toggleOutputSection: (section) =>
    set((state) => ({
      outputCollapsedSections: {
        ...state.outputCollapsedSections,
        [section]: !state.outputCollapsedSections[section],
      },
    })),

  setAnalysisMember: (analysisMember) => set({ analysisMember }),
  setAnalysisLoadCase: (analysisLoadCase) => set({ analysisLoadCase }),
  setAnalysisForce: (analysisForce) => set({ analysisForce }),

  toggleAnalysisDisplayOption: (key) =>
    set((state) => ({
      analysisDisplayOptions: {
        ...state.analysisDisplayOptions,
        [key]: !state.analysisDisplayOptions[key],
      },
    })),

  setDesignMember: (designMember) => set({ designMember }),
  setDesignLoadCase: (designLoadCase) => set({ designLoadCase }),

  toggleContainer: (container) =>
    set((state) => ({
      collapsedContainers: {
        ...state.collapsedContainers,
        [container]: !state.collapsedContainers[container],
      },
    })),

  toggleLogDock: (open) =>
    set((state) => ({
      isLogDockOpen: open !== undefined ? open : !state.isLogDockOpen,
    })),

  toggleLogDockCollapse: () =>
    set((state) => ({ isLogDockCollapsed: !state.isLogDockCollapsed })),

  resetLogs: () =>
    set({
      logWindowTitle: 'Log Window',
      logProgress: null,
      logs: [createInitialLogEntry()],
    }),

  toggleDarkMode: () =>
    set((state) => {
      const next = !state.darkMode;
      document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light');
      return { darkMode: next };
    }),

  setLocationModalOpen: (isLocationModalOpen) => set({ isLocationModalOpen }),

  showInputErrorDialog: (message, onOk, options) => set({ inputErrorDialog: { message, onOk, ...options } }),
  dismissInputErrorDialog: () => set({ inputErrorDialog: null }),

  // Append a log entry to the LogDock, mirroring desktop's log pane.
  // Desktop: template_page.py save_log_messages() writes log pane text to file
  // (L1798-1822); web appends to Zustand store instead (no native log file yet).
  // Capped at 500 entries so repeated saves/actions can't grow the array.
  appendLog: (level, message) =>
    set((state) => ({
      logs: [
        ...state.logs,
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          timestamp: formatLogTimestamp(),
          level,
          message,
        },
      ].slice(-500),
    })),

  // Web counterpart of InputDock.populate_from_dict (desktop
  // input_dock.py L1076-1120). Replaces form state from a loaded .osi dict.
  //
  // DESKTOP (input_dock.py L1076-1120):
  //   populate_from_dict(data) does:
  //     1. self.parent.input_dict.clear(); self.parent.input_dict.update(data)
  //        — mutates the live dict in place, keeping same object reference
  //     2. Walks every QWidget child whose objectName matches a key in data
  //        and sets widget text/combo value (QLineEdit.setText / QComboBox)
  //     3. Signals blocked during widget updates to avoid cascading callbacks
  //     4. Updates Project Location display and design mode
  //   Web equivalent: we merge schema defaults + full loaded dict into the
  //   Zustand store (no QWidget tree exists in the browser).
  //
  // WHY THE MERGE STRATEGY (defaults THEN full overlay)
  // ====================================================
  // 1. Start from schema defaults so keys absent from the file still render
  //    (the web schema hides module-type fields like "Module", so a file saved
  //    by an older web version may lack them).
  // 2. Then overlay the ENTIRE loaded dict so unknown/future keys round-trip
  //    unchanged. We never drop keys the backend didn't validate — preserving
  //    them means a .osi edited by the desktop app keeps all its keys when
  //    loaded into the web and re-saved.
  populateFromDict: (data) => {
    const defaults: Record<string, any> = {};
    for (const field of get().schema) {
      if (field.default !== undefined && field.default !== null) {
        defaults[field.key] = field.default;
      }
    }
    set({ inputs: { ...defaults, ...(data ?? {}) } });
  },

  // Web analog of CustomWindow.saveOSI_inputs (desktop template_page.py L829-854),
  // invoked by the Header File/Database "Save Input" items and the InputDock
  // Save button. There is deliberately no Ctrl+S web binding (browser-reserved;
  // see the note in Header.tsx).
  //
  // DESKTOP (template_page.py L829-854):
  //   saveOSI_inputs() opens QFileDialog.getSaveFileName, then
  //   yaml.dump(self.input_dict, file), then CustomMessageBox success popup.
  //   The Save menu entry (create_menu_bar_items L1835-1838) calls
  //   common_design_func("Save") which then calls saveOSI_inputs().
  //
  // DIFFERENCE FROM DESKTOP:
  //   • No modal popup — returns JSON; frontend shows its own toast/dialog.
  //   • Does NOT call solve_extend_basic_input_dict (desktop calls it before
  //     Design only, common_design_func L672-677) — Save/Load are
  //     serialization-only.
  //   • Busy flag prevents duplicate dialogs while one is pending.
  saveInputs: async () => {
    // Guard #1: one native dialog at a time. The BFF's QFileDialog is modal and
    // blocks the single uvicorn event loop; a second click must not queue a
    // second dialog while the first is open (per-tab guard; cross-tab is
    // documented as a known single-user trade-off).
    if (get().osiBusy) return;
    // Guard #2: match the InputDock Save button's disabled condition
    // (isLocked || schema empty). Menu/button clicks must not open a dialog
    // when inputs are locked or the schema hasn't loaded.
    if (get().isLocked || get().schema.length === 0) return;
    set({ osiBusy: true });
    try {
      const res = await saveOSI_inputs(get().inputs);
      if (res.status === 'saved') {
        get().appendLog('success', `Saved OSI Successfully — ${res.path ?? ''}`.trim());
      } else if (res.status === 'error') {
        get().showInputErrorDialog(
          res.message ?? 'The OSI file could not be saved.',
          () => {},
          { title: 'Unsaved File', type: 'warning' },
        );
      }
      // 'cancelled' mirrors desktop: no message, no state change.
      // Desktop returns silently on cancel (template_page L836-837).
    } catch (err) {
      get().showInputErrorDialog(
        extractApiErrorMessage(err, 'Could not reach the backend to save the OSI file.'),
        () => {},
        { title: 'Unsaved File', type: 'critical' },
      );
    } finally {
      // ALWAYS clear the busy flag so the UI doesn't stay stuck in
      // "Working…" state even if the request threw.
      set({ osiBusy: false });
    }
  },

  // Web analog of CustomWindow.loadOSI_inputs (desktop template_page.py L856-907),
  // invoked by the Header File → Load Input menu item.
  //
  // DESKTOP (template_page.py L856-907):
  //   loadOSI_inputs() opens QFileDialog.getOpenFileName, yaml.safe_load(f),
  //   validate_osi_inputs(data), then self.input_dock.populate_from_dict(data),
  //   then CAD refresh (try/except), then CustomMessageBox success popup.
  //
  // DIFFERENCE FROM DESKTOP:
  //   • Validation happens before returning data; frontend populates its Zustand
  //     store via populateFromDict instead of mutating live QWidgets.
  //   • Desktop re-renders CAD after load (template_page L891-894); web CAD
  //     views are not yet wired to the store.
  //   • Invalid/cancelled outcomes return JSON statuses instead of modal
  //     popups; frontend shows InputErrorDialog.
  loadInputs: async () => {
    if (get().osiBusy) return;
    set({ osiBusy: true });
    try {
      const res: OsiLoadResponse = await loadOSI_inputs();
      if (res.status === 'loaded' && res.data) {
        // Hydrate ONLY when the backend validated the file. Invalid files
        // never touch the form — the frontend shows the backend's error_text
        // and leaves the current values intact.
        get().populateFromDict(res.data);
        get().appendLog('success', `Loaded OSI Successfully — ${res.path ?? ''}`.trim());
      } else if (res.status === 'invalid') {
        get().showInputErrorDialog(
          `The OSI file contains invalid values and was not loaded:\n\n${res.error_text ?? ''}`,
          () => {},
          { title: 'Invalid OSI File', type: 'warning' },
        );
        get().appendLog('warning', 'Load OSI rejected: invalid values.');
      } else if (res.status === 'error') {
        get().showInputErrorDialog(
          res.message ?? 'Could not load OSI file.',
          () => {},
          { title: 'Error', type: 'critical' },
        );
      }
      // 'cancelled' → no message, no state change.
      // Desktop returns silently on cancel (template_page L863-864).
    } catch (err) {
      get().showInputErrorDialog(
        extractApiErrorMessage(err, 'Could not reach the backend to load the OSI file.'),
        () => {},
        { title: 'Error', type: 'critical' },
      );
    } finally {
      set({ osiBusy: false });
    }
  },

  setActiveViewportTab: (activeViewportTab) => set({ activeViewportTab }),
  toggleCrossSection: () => set((s) => ({ showCrossSection: !s.showCrossSection })),
  toggleTopView: () => set((s) => ({ showTopView: !s.showTopView })),
  toggleCad3dView: () => {},
  togglePlotsView: () => {},

  // ── UI-only no-ops ────────────────────────────────────────────────────────
  saveLogs: () => {},
  export3DModel: () => {},
  exportCadImage: () => {},
  runDesign: () => {},
  resetInputs: () => {},
  setAdditionalInputsOpen: () => {},
  setSteelDesignModalOpen: () => {},
  setTransverseDesignModalOpen: () => {},
  setDeckDesignModalOpen: () => {},
  setGenerateResultsModalOpen: () => {},
  setReportModalOpen: () => {},
  requireDesignCheck: () => false,
}));
