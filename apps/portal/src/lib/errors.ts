import { ApiError } from './api.js';

// Plain message for the agent when a screen fails to load. Never shows raw
// server text, a status code or a stack trace.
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

// Plain message when an action (for example "mark delivered") fails.
// TODO(confirm): ask Mark whether 4xx messages from the API are safe and
// plain enough to show agents. Until then the server text is never shown.
export function friendlyActionError(caught: unknown): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) {
      return 'Your session has ended. Please sign in again.';
    }
    if (caught.status === 403) {
      return 'You do not have access to do this.';
    }
    if (caught.status === 404) {
      return 'We could not find that order.';
    }
    if (caught.status >= 500) {
      return 'Something went wrong on our side. Please try again in a moment.';
    }
    return 'That did not go through. Check the details and try again.';
  }
  if (caught instanceof TypeError) {
    return 'No connection. Your change was not saved. Try again.';
  }
  return 'Something went wrong. Please try again.';
}
