const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: string) => UUID.test(value);

/** The start of an id: enough to tell two of them apart on a screen. */
export const short = (id: string) => id.slice(0, 8);

/** Ids typed or pasted as a list (spaces, commas, new lines); anything that is not an id is reported by name. */
export function parseIds(text: string, message: (bad: string) => string = (bad) => `"${bad}" is not an id.`): { ids?: string[]; error?: string } {
  const ids = text.split(/[\s,;]+/).filter(Boolean);
  const bad = ids.find((id) => !isId(id));
  return bad ? { error: message(bad) } : { ids };
}
