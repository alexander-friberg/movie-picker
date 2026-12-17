export const OFFLINE =
  "You seem to be offline. Check your connection and try again.";

/**
 * The message for a request that failed before an answer came back: the
 * offline message when the browser knows it has no connection, otherwise the
 * caller's general message.
 */
export function networkMessage(fallback: string): string {
  return typeof navigator !== "undefined" && navigator.onLine === false
    ? OFFLINE
    : fallback;
}
