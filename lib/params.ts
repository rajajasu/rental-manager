export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export type Params<T extends string = "id"> = Promise<Record<T, string>>;

/** First value of a query-string parameter, or undefined. */
export function pick(
  sp: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const v = sp[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : undefined;
}
