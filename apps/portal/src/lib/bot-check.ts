// Shared settings for the Turnstile bot check on the register and sign-in
// pages.
export const SITE_KEY =
  (import.meta.env['VITE_CAPTCHA_SITE_KEY'] as string | undefined) ?? '';

// Cloudflare's documented dummy token. It only passes against the API's test
// secret, so it can never work in production; the forms refuse to send it
// there (see BOT_CHECK_AVAILABLE).
export const DEV_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

// Production needs a real site key; development may use the dummy token.
export const BOT_CHECK_AVAILABLE = SITE_KEY !== '' || import.meta.env.DEV;

// What to tell the person when the check cannot finish. Codes:
// https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/
export function botCheckProblem(code: string): string {
  if (code === 'script') {
    return 'The security check could not load. Check your connection, turn off any ad blocker for this site, then reload the page.';
  }
  if (code === 'unsupported') {
    return 'This browser cannot run the security check. Please use an up-to-date Chrome, Edge, Firefox or Safari.';
  }
  return `The security check could not finish (code ${code}). Press Try again. If it keeps failing, reload the page or try another browser.`;
}
