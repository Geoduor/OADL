// Drives the OADL portal in the installed Chrome (headless) through
// playwright-core, which lives OUTSIDE the repo in $RUN_DIR/pw (no project
// dependency). Reads one command per line from stdin; see SKILL.md.
//
//   node .claude/skills/run-portal/driver.mjs "$RUN_DIR" <<'EOF'
//   login
//   nav /manager/agents
//   shot agents
//   EOF
//
// Commands (SELECTOR is a Playwright selector, may contain spaces):
//   login [agent]              sign in as the test manager (or Agent One), from
//                              $RUN_DIR/creds.json written by ui-test-users
//   nav PATH                   open http://localhost:5173 + PATH, wait for data
//   wait SELECTOR              wait until it is visible
//   click SELECTOR
//   fill SELECTOR := VALUE     replace the input's value (empty VALUE clears)
//   text SELECTOR              print innerText of every match
//   count SELECTOR             print how many match
//   attr SELECTOR := NAME      print an attribute of the first match
//   viewport W H               resize (390 844 is a phone)
//   shot NAME                  full-page screenshot to $RUN_DIR/shots/NAME.png
//   errors                     print console errors and page errors so far
//   # ...                      comment
// Stops at the first failing command (exit 1) after a failure screenshot.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const runDir = process.argv[2];
if (!runDir) {
  console.error('usage: node driver.mjs <RUN_DIR> < commands');
  process.exit(2);
}
const BASE = process.env.PORTAL_URL ?? 'http://localhost:5173';
const { chromium } = createRequire(`${runDir}/pw/`)('playwright-core');
const shots = `${runDir}/shots`;
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? 'chrome',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(10_000);
// The first load after Vite starts pre-bundles dependencies: well over 10 s.
page.setDefaultNavigationTimeout(90_000);
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e}`));

// "SELECTOR := VALUE"; the line is trimmed, so an empty VALUE ends in " :=".
const split = (rest) => {
  const m = / :=(?: |$)/.exec(rest);
  if (!m) throw new Error('expected "SELECTOR := VALUE"');
  return [rest.slice(0, m.index), rest.slice(m.index + m[0].length)];
};
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();
// Every portal page shows "Loading…" until its data arrives, and asks for
// that data only after /auth/me answers, so "network idle" can fire too early.
const settle = async () => {
  await page.waitForLoadState('networkidle');
  await page.getByText('Loading…', { exact: true }).first().waitFor({ state: 'hidden' });
};

const commands = {
  async login(who) {
    const creds = JSON.parse(readFileSync(`${runDir}/creds.json`, 'utf8'));
    const phone = who === 'agent' ? creds.agentPhone : creds.phone;
    const { password } = creds;
    await page.context().clearCookies();
    await page.goto(`${BASE}/login`);
    await page.getByLabel('Phone number').fill(phone);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
    await settle();
    return `signed in, at ${new URL(page.url()).pathname}`;
  },
  async nav(path) {
    await page.goto(`${BASE}${path}`);
    await settle();
  },
  wait: (sel) => page.locator(sel).first().waitFor(),
  click: (sel) => page.locator(sel).click(),
  async fill(rest) {
    const [sel, value] = split(rest);
    await page.locator(sel).fill(value);
  },
  async text(sel) {
    return JSON.stringify((await page.locator(sel).allInnerTexts()).map(oneLine));
  },
  count: async (sel) => String(await page.locator(sel).count()),
  async attr(rest) {
    const [sel, name] = split(rest);
    return JSON.stringify(await page.locator(sel).first().getAttribute(name));
  },
  viewport: (rest) => {
    const [w, h] = rest.split(/\s+/).map(Number);
    return page.setViewportSize({ width: w, height: h });
  },
  async shot(name) {
    const file = `${shots}/${name || 'shot'}.png`;
    await page.screenshot({ path: file, fullPage: true });
    return file;
  },
  errors: async () => (consoleErrors.length ? consoleErrors.join('\n  ') : 'none'),
};

let failed = false;
for await (const raw of createInterface({ input: process.stdin })) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const space = line.indexOf(' ');
  const name = space < 0 ? line : line.slice(0, space);
  const rest = space < 0 ? '' : line.slice(space + 1);
  const run = commands[name];
  try {
    if (!run) throw new Error(`unknown command "${name}"`);
    const out = await run(rest);
    console.log(`> ${line}${out ? `\n  ${out}` : ''}`);
  } catch (error) {
    console.log(`> ${line}\n  FAILED: ${oneLine(String(error.message ?? error)).slice(0, 400)}`);
    await page.screenshot({ path: `${shots}/failure.png`, fullPage: true }).catch(() => {});
    console.log(`  failure screenshot: ${shots}/failure.png`);
    failed = true;
    break;
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
