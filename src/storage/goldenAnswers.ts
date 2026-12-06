// localStorage for day review answers (design 0003). Only src/storage touches storage.
// Failures are reported to the screen, never thrown: the screen keeps working without saving.

const key = (sha256: string) => `tripsheet.golden.${sha256}`;

export function loadGoldenAnswers(sha256: string): { saved: unknown; storageOk: boolean } {
  try {
    const text = localStorage.getItem(key(sha256));
    return { saved: text === null ? null : JSON.parse(text), storageOk: true };
  } catch {
    return { saved: null, storageOk: false };
  }
}

/** Returns false when the browser refused (storage full or unavailable). */
export function saveGoldenAnswers(sha256: string, answers: unknown): boolean {
  try {
    localStorage.setItem(key(sha256), JSON.stringify(answers));
    return true;
  } catch {
    return false;
  }
}
