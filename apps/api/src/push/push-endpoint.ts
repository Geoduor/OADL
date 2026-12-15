// The server POSTs to whatever endpoint a browser gives it, so a signed-in
// user must not be able to aim it at an internal address (security review
// L3). This accepts only https URLs on port 443 whose host is one of the
// browser push services below. The shape checks stay as a second line.
//
// Hosts, each from the vendor's own documentation (read 2026-12-16):
// - Chrome, Samsung Internet and other Chromium browsers on Android use
//   Firebase Cloud Messaging: endpoints start https://fcm.googleapis.com/
//   (https://developer.chrome.com/blog/web-push-interop-wins).
// - Firefox: Mozilla's autopush, push.services.mozilla.com and
//   updates.push.services.mozilla.com
//   (https://autopush.readthedocs.io/en/stable/http.html; a Firefox endpoint
//   on the second host: https://bugzilla.mozilla.org/show_bug.cgi?id=1486010).
// - Safari: "allow URLs from any subdomain of push.apple.com"
//   (https://webkit.org/?p=12945).
// - Edge on Windows: "the channel URI uses the domain notify.windows.com"
//   (https://msdn.microsoft.com/en-us/library/mt187203.aspx).
const PUSH_HOSTS = new Set(['fcm.googleapis.com', 'push.services.mozilla.com']);
const PUSH_HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
];

export function isPushServiceHost(host: string): boolean {
  const name = host.toLowerCase();
  return (
    PUSH_HOSTS.has(name) ||
    PUSH_HOST_SUFFIXES.some((suffix) => name.endsWith(suffix))
  );
}

export function isAcceptablePushEndpoint(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port !== '' && url.port !== '443') return false;
  const host = url.hostname;
  if (!host.includes('.')) return false;
  // IPv6 literals are bracketed; IPv4 literals are four numeric parts.
  if (host.startsWith('[') || /^\d+(\.\d+){3}$/.test(host)) return false;
  if (host === 'localhost' || host.endsWith('.localhost')) return false;
  if (host.endsWith('.local') || host.endsWith('.internal')) return false;
  return isPushServiceHost(host);
}
