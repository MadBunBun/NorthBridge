const L1_CACHE_PREFIX = 'nb_ai_v3_';
const memoryCache = new Map<string, string>();

export type AiPayloadKind = 'builder' | 'performance' | 'wattage' | 'comparison' | 'text';

const REQUIRED_SUMMARY_FIELD: Record<Exclude<AiPayloadKind, 'text'>, string> = {
  builder: 'overallSummary',
  performance: 'performanceSummary',
  wattage: 'wattageSummary',
  comparison: 'comparisonSummary',
};

export function getL1Cache(key: string): string | null {
  const inMemory = memoryCache.get(key);
  if (inMemory !== undefined) {
    return inMemory;
  }

  if (typeof sessionStorage === 'undefined') {
    return null;
  }

  try {
    const fromSession = sessionStorage.getItem(`${L1_CACHE_PREFIX}${key}`);
    if (fromSession !== null && fromSession !== '') {
      memoryCache.set(key, fromSession);
      return fromSession;
    }
  } catch {
    // Ignore storage quota or access errors
  }

  return null;
}

export function setL1Cache(key: string, value: string): void {
  memoryCache.set(key, value);

  if (typeof sessionStorage === 'undefined') {
    return;
  }

  try {
    sessionStorage.setItem(`${L1_CACHE_PREFIX}${key}`, value);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearL1Cache(): void {
  memoryCache.clear();

  if (typeof sessionStorage === 'undefined') {
    return;
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const storageKey = sessionStorage.key(i);
      if (storageKey && storageKey.startsWith(L1_CACHE_PREFIX)) {
        keysToRemove.push(storageKey);
      }
    }
    for (const storageKey of keysToRemove) {
      sessionStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function isValidAiPayload(kind: AiPayloadKind, value: unknown): boolean {
  if (kind === 'text') {
    if (typeof value !== 'string') {
      return false;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 && trimmed !== 'No explanation generated.';
  }

  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;
  if (record.isFallback === true || 'raw' in record) {
    return false;
  }

  const requiredField = REQUIRED_SUMMARY_FIELD[kind];
  const summary = record[requiredField];
  return typeof summary === 'string' && summary.trim().length > 0;
}

export interface AiActionButtonOptions {
  loading: boolean;
  data: { isFallback?: boolean } | null;
  idleLabel: string;
  loadingLabel: string;
  loadedLabel: string;
  retryLabel: string;
}

export interface AiActionButtonState {
  disabled: boolean;
  label: string;
}

export function getAiActionButtonState(opts: AiActionButtonOptions): AiActionButtonState {
  if (opts.loading) {
    return { disabled: true, label: opts.loadingLabel };
  }
  if (!opts.data) {
    return { disabled: false, label: opts.idleLabel };
  }
  if (opts.data.isFallback) {
    return { disabled: false, label: opts.retryLabel };
  }
  return { disabled: true, label: opts.loadedLabel };
}
