import { ApiError } from './api.js';

// Plain message for the agent. Never shows raw server text or a stack trace.
export function friendlyError(caught: unknown): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) {
      return 'Your session has ended. Please sign in again.';
    }
    if (caught.status === 403) {
      return 'You do not have access to this.';
    }
    if (caught.status === 404) {
      return 'We could not find that.';
    }
    if (caught.status >= 500) {
      return 'Something went wrong on our side. Please try again in a moment.';
    }
  }
  if (caught instanceof TypeError) {
    return 'No connection. Check your signal and try again.';
  }
  return 'Could not load. Please try again.';
}