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
