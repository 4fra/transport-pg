export interface ProgressBackupPayload {
  version: 1;
  exportedAt: string;
  keys: Record<string, string>;
}

const TPG_PREFIX = "tpg:";

export function collectProgressBackup(
  entries: Iterable<[string, string]>,
  nowIso = new Date().toISOString(),
): ProgressBackupPayload {
  const keys: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (k.startsWith(TPG_PREFIX) && typeof v === "string") {
      keys[k] = v;
    }
  }
  return { version: 1, exportedAt: nowIso, keys };
}

export function parseProgressBackup(raw: string): Record<string, string> | null {
  try {
    const parsed = JSON.parse(raw) as Partial<ProgressBackupPayload>;
    if (!parsed || parsed.version !== 1 || !parsed.keys || typeof parsed.keys !== "object") {
      return null;
    }
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.keys)) {
      if (k.startsWith(TPG_PREFIX) && typeof v === "string") {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return null;
  }
}
