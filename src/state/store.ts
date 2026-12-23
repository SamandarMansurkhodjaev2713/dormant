/** Storage may be blocked or full. The page then simply forgets between visits. */
const PREFIX = 'dormant:';
const area = (kind: 'localStorage' | 'sessionStorage'): Storage | undefined => {
  try {
    return window[kind];
  } catch {
    return undefined;
  }
};

export function read<T>(
  key: string,
  otherwise: T,
  kind: 'localStorage' | 'sessionStorage' = 'localStorage',
): T {
  try {
    const raw = area(kind)?.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : otherwise;
  } catch {
    return otherwise;
  }
}
export function write(
  key: string,
  value: unknown,
  kind: 'localStorage' | 'sessionStorage' = 'localStorage',
): void {
  try {
    area(kind)?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // nothing to do: the visit goes on without a memory
  }
}
