/** A moment in the language of the app; undefined when there is none, for the caller to say what goes in its place. */
export const when = (value: string | undefined, locale: string) => (value ? new Date(value).toLocaleString(locale) : undefined);
