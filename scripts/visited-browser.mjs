import { readFileSync } from 'node:fs';

// Feature checks exercise returning readers. test-first-visit.mjs covers new ones.
const code = readFileSync(new URL('../src/utils/site-consent.ts', import.meta.url), 'utf8');
export const noticeVersion = code.match(/export const NOTICE_VERSION = ["']([^"']+)["']/)[1];

export async function asReturningReader(context) {
  await context.addInitScript(version => {
    if (window.top === window) localStorage.setItem('welcome_shown_version', version);
  }, noticeVersion);
}
