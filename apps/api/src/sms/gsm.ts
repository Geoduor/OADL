// Celcom's API documents the message as "valid GSM-7 characters"
// (https://celcomafrica.com/developers). Other characters (curly quotes,
// emoji, most accents) can be rejected or turn one message into several, so
// customer-typed text is folded to a safe subset before sending. Characters
// that GSM-7 counts as two (for example [ ] { } ~ ^ | \ and the euro sign) are
// left out on purpose: they cost double.
const SAFE = /[A-Za-z0-9 \n.,:;!?'"()/+\-_@#%&*=<>$]/;

export function toGsm7(text: string): string {
  // Strip accents (e -> e), then replace anything unsafe.
  const folded = text.normalize('NFD').replace(/\p{M}/gu, '');
  let out = '';
  for (const ch of folded) {
    if (SAFE.test(ch)) out += ch;
    else out += /\s/u.test(ch) ? ' ' : '?';
  }
  return out.replace(/[ ]{2,}/g, ' ').trim();
}
