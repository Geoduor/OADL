// Only show an image address that is safe to load: our own files ("/...")
// or https. Anything else (http, javascript:, data:) is dropped.
export function safeImage(url: string | null): string | null {
  return url && (url.startsWith('https://') || url.startsWith('/'))
    ? url
    : null;
}
