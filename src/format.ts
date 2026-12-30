/** A moment in the language of the app; undefined when there is none, for the caller to say what goes in its place. */
export const when = (value: string | undefined, locale: string) => (value ? new Date(value).toLocaleString(locale) : undefined);

/** The value of a datetime-local input, shifted by some minutes from now, in the browser's own time. */
export function localInput(minutesFromNow: number): string {
  const moment = new Date(Date.now() + minutesFromNow * 60_000);
  const local = new Date(moment.getTime() - moment.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
