/** OSI Save/Load types (frontend side of the browser-owned file dialog).
 *
 * WHY THIS FILE EXISTS
 * ====================
 * The browser picks and writes the .osi file (services/osiFileIO.ts). The backend
 * only converts: /api/v1/inputs/serialize (dict -> YAML text) and
 * /api/v1/inputs/parse (YAML text -> validated dict). These types describe both
 * backend contracts and the result the store consumes, so the store gets one shape
 * whether the file came from a dialog or a test.
 *
 * FIELD RATIONALE
 * ===============
 * OsiSaveResponse.status: "saved" | "cancelled" | "error". "cancelled" is a normal
 *   outcome (the user closed the dialog), not an error. Same as desktop L836-837.
 * OsiLoadResponse.data: populated ONLY when status="loaded". Partial hydration is never
 *   allowed, so a rejected file cannot overwrite the form.
 * OsiLoadResponse.errors / error_text: mirror Core's OsiValidationResult so the
 *   frontend shows the same message desktop would show.
 * OsiLoadResponse.path: the chosen file's name (the browser does not expose full paths).
 */

// ── Backend contracts (/api/v1/inputs/*) ─────────────────────────────────────

export interface OsiSerializeResponse {
  content: string;
  key_count: number;
}

export type OsiParseStatus = 'loaded' | 'invalid' | 'error';

export interface OsiParseResponse {
  status: OsiParseStatus;
  data?: Record<string, any> | null;
  errors: string[];
  warnings: string[];
  error_text?: string | null;
  message?: string | null;
}

// ── Store-facing results (what saveOSI_inputs / loadOSI_inputs return) ───────

export type OsiSaveStatus = 'saved' | 'cancelled' | 'error';

export interface OsiSaveResponse {
  status: OsiSaveStatus;
  cancelled: boolean;
  path?: string | null;
  key_count: number;
  message?: string | null;
}

export type OsiLoadStatus = 'loaded' | 'invalid' | 'cancelled' | 'error';

export interface OsiLoadResponse {
  status: OsiLoadStatus;
  cancelled: boolean;
  path?: string | null;
  data?: Record<string, any> | null;
  errors: string[];
  warnings: string[];
  error_text?: string | null;
  message?: string | null;
}
