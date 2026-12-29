import type { Session } from '../api/client';
import { claimsOf } from './jwt';

/** Someone who only opens and follows their own requests. The services refuse them everything else; the app only spares them a screen of refusals. */
export function onlyRequests(session: Session | null): boolean {
  return session?.accessToken !== undefined && claimsOf(session.accessToken).role === 'REQUESTER';
}

/** Where a person lands after signing in: what is broken, or the requests for someone who only opens them. */
export function homeOf(session: Session): string {
  return onlyRequests(session) ? '/requests' : '/promises';
}
