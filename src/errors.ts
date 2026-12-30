/** Whatever was thrown, as an error a banner can show. */
export const toError = (failure: unknown): Error => (failure instanceof Error ? failure : new Error(String(failure)));
