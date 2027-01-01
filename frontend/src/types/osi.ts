/** TypeScript mirror of backend/app/models/osi_inputs.py Pydantic schemas.
 *
 * WHY THIS FILE EXISTS
 * ====================
 * The frontend needs TypeScript types for the JSON that /api/v1/inputs/save
 * and /api/v1/inputs/load return. These mirror the Pydantic models exactly so
 * the store can consume backend responses with full type safety and so the
 * contract (status values, field names) is documented in one place instead of
 * being inferred at call sites.
 *
 * WHY THIS FILE IS AT frontend/src/types/osi.ts
 * ==============================================
 * TypeScript type definitions live under frontend/src/types/ (see
 * schema.ts, location.ts). Placing them here — not in services/api.ts — keeps
 * types separate from HTTP logic and lets both the store and any future
 * component import them without pulling in the axios client.
 *
 * FIELD RATIONALE (mirrors backend Pydantic models)
 * ================================================
 * OsiSaveResponse.status: "saved" | "cancelled" | "error". "cancelled" is
 *   HTTP 200 — the user cancelling the file dialog is normal, not an error.
 * OsiSaveResponse.key_count: confirms the saved .osi carries every base key
 *   (not just the ones the browser edited), because build_save_dict overlays
 *   onto dict(BASIC_INPUT_DICT).
 * OsiLoadResponse.data: populated ONLY when status="loaded". Partial hydration
 *   is never allowed — if validation fails, data stays null so the frontend
 *   cannot overwrite the form with a rejected file.
 * OsiLoadResponse.errors / error_text: mirror Core's OsiValidationResult so
 *   the frontend can show the exact message desktop would show.
 */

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
