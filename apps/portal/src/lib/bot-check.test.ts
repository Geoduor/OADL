import { describe, expect, it } from 'vitest';
import { botCheckProblem } from './bot-check.js';

describe('botCheckProblem', () => {
  it('asks for a reload when the check could not load', () => {
    expect(botCheckProblem('script')).toMatch(/could not load/);
    expect(botCheckProblem('script')).toMatch(/reload the page/);
  });

  it('names supported browsers when this one cannot run the check', () => {
    expect(botCheckProblem('unsupported')).toMatch(/Chrome/);
  });

  it("gives Cloudflare's error code and the way out for any other failure", () => {
    const text = botCheckProblem('110200');
    expect(text).toContain('code 110200');
    expect(text).toMatch(/Try again/);
  });
});
