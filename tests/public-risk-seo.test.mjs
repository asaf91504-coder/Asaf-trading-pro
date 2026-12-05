import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planPosition } from '../risk-planner.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const canonical = 'https://asafpro.com/risk-calculator/';
test('public Hebrew calculator has matching crawlable discovery links', () => {
  const page=read('../risk-calculator/index.html');
  assert.ok(page.includes('<html lang="he" dir="rtl">'));
  assert.ok(page.includes('<link rel="canonical" href="'+canonical+'">'));
  assert.ok(page.includes('src="/risk-planner.mjs"'));
  assert.doesNotMatch(page, /noindex|stock-chat-ui|auth-ui/);
  assert.ok(read('../index.html').includes('href="/risk-calculator/"'));
  assert.ok(read('../sitemap.xml').includes('<loc>'+canonical+'</loc>'));
  assert.ok(read('../robots.txt').includes('Sitemap: https://asafpro.com/sitemap.xml'));
});
test('public worked examples match the same position planner used in the app', () => {
  const input={ account:10000, riskPercent:1, entry:50, stop:48, target:56, budget:10000, side:'long' };
  const base=planPosition(input), capped=planPosition({...input,budget:1500});
  assert.deepEqual([base.shares,base.actualRisk,base.ratio],[50,100,3]);
  assert.deepEqual([capped.shares,capped.actualRisk,capped.ratio],[30,60,3]);
});
