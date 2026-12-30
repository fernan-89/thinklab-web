import { ProblemError } from './api/client';

/** Whatever was thrown, as an error a banner can show. */
export const toError = (failure: unknown): Error => (failure instanceof Error ? failure : new Error(String(failure)));

/** What a staff view answers, or nothing for who may not read it: a requester is refused (403) and simply does not get that part of the screen. */
export const ifAllowed = <T>(read: Promise<T>): Promise<T | undefined> => read.catch((failure: unknown) => {
  if (failure instanceof ProblemError && failure.status === 403) return undefined;
  throw failure;
});
