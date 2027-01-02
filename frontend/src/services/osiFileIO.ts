/**
 * osiFileIO.ts: browser-side file dialogs for .osi Save/Load.
 *
 * WHY THIS FILE EXISTS
 * ====================
 * Desktop opens QFileDialog.getSaveFileName / getOpenFileName on the user's own
 * machine (template_page.py L829-907). A web page cannot see or pick paths on the
 * user's disk except through the browser, so:
 *   - Load: a hidden <input type="file" accept=".osi"> opens the system dialog.
 *   - Save: window.showSaveFilePicker (Chromium) returns a writable handle. Where it
 *     is missing (Firefox, Safari), the text is downloaded and the browser's own
 *     download flow chooses the folder.
 *
 * WHY THE SAVE TARGET IS OPENED BEFORE THE CONTENT IS FETCHED
 * ===========================================================
 * showSaveFilePicker needs transient user activation (a click within a few seconds).
 * Opening it first, before the serialize request, keeps the click's activation.
 */

/** Desktop default filename (template_page.py L830). */
export const OSI_DEFAULT_FILE_NAME = 'inputs.osi';

const OSI_FILE_TYPES = [
  { description: 'Input Files', accept: { 'text/yaml': ['.osi'] } },
];

export type OsiSaveTarget =
  | { kind: 'handle'; handle: any; name: string }
  | { kind: 'download'; name: string };

/**
 * Ask the user where to save. Returns null when they cancel.
 * Must be called synchronously from a click handler (it is the first await).
 */
export async function openOsiSaveTarget(
  suggestedName: string = OSI_DEFAULT_FILE_NAME,
): Promise<OsiSaveTarget | null> {
  const w = window as Window & { showSaveFilePicker?: (opts: unknown) => Promise<any> };
  if (typeof w.showSaveFilePicker === 'function') {
    try {
      const handle = await w.showSaveFilePicker({ suggestedName, types: OSI_FILE_TYPES });
      return { kind: 'handle', handle, name: handle.name ?? suggestedName };
    } catch (err) {
      // The user closed the picker: the desktop equivalent returns silently (L836-837).
      if ((err as DOMException)?.name === 'AbortError') return null;
      throw err;
    }
  }
  return { kind: 'download', name: suggestedName };
}

/** Write text to the target chosen by openOsiSaveTarget. Returns the file name. */
export async function writeOsiSaveTarget(target: OsiSaveTarget, content: string): Promise<string> {
  if (target.kind === 'handle') {
    const writable = await target.handle.createWritable();
    try {
      await writable.write(content);
      await writable.close();
    } catch (err) {
      // abort() discards the partial write, so the previous good file survives.
      await writable.abort();
      throw err;
    }
    return target.name;
  }
  const url = URL.createObjectURL(new Blob([content], { type: 'text/yaml' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = target.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return target.name;
}

/**
 * Open the system file dialog for one .osi file. Resolves null on cancel.
 * Must be called synchronously from a click handler so the browser allows input.click().
 */
export function pickOsiFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.osi';
    input.style.display = 'none';

    let settled = false;
    let focusTimer: number | undefined;

    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', onFocus);
      if (focusTimer !== undefined) window.clearTimeout(focusTimer);
      input.remove();
      resolve(file);
    };

    // Older Safari does not fire 'cancel'. Without a fallback the promise would never
    // settle, and the store's osiBusy flag would block every later Load. So when focus
    // returns and no file has arrived, resolve as cancelled shortly after.
    const onFocus = () => {
      focusTimer = window.setTimeout(() => finish(input.files?.[0] ?? null), 1000);
    };

    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    window.addEventListener('focus', onFocus);

    document.body.appendChild(input);
    input.click();
  });
}

/** Read the chosen file as text (the backend parses it). */
export async function readOsiFile(file: File): Promise<string> {
  return file.text();
}
