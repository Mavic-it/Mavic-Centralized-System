export const SEARCH_DEBOUNCE_MS = 250;

export function scheduleDebouncedSearch(
  value: string,
  currentValue: string,
  apply: (value: string) => void,
): () => void {
  const nextValue = value.trim();
  if (nextValue === currentValue) return () => {};

  const timer = setTimeout(() => apply(nextValue), SEARCH_DEBOUNCE_MS);
  return () => clearTimeout(timer);
}
