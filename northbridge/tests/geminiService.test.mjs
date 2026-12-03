import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getL1Cache, setL1Cache, clearL1Cache, isValidAiPayload } from '../src/lib/aiCacheStorage.ts';

test('L1 cache stores valid entries and rejects invalid or fallback payloads', () => {
  clearL1Cache();
  assert.equal(isValidAiPayload('builder', null), false);
  assert.equal(isValidAiPayload('builder', []), false);
  assert.equal(isValidAiPayload('builder', { overallSummary: 'ok', isFallback: true }), false);
  assert.equal(isValidAiPayload('builder', { raw: 'broken' }), false);
  assert.equal(isValidAiPayload('builder', { overallSummary: 'ok', raw: 'broken' }), false);
  assert.equal(isValidAiPayload('builder', { overallSummary: '   ' }), false);
  assert.equal(isValidAiPayload('builder', { overallSummary: 'Solid 1440p build' }), true);
  assert.equal(isValidAiPayload('performance', { performanceSummary: 'Balanced pairing' }), true);
  assert.equal(isValidAiPayload('performance', { performanceSummary: '' }), false);
  assert.equal(isValidAiPayload('wattage', { wattageSummary: '365W raw draw' }), true);
  assert.equal(isValidAiPayload('wattage', { wattageSummary: null }), false);
  assert.equal(isValidAiPayload('comparison', { comparisonSummary: 'Part B leads' }), true);
  assert.equal(isValidAiPayload('comparison', {}), false);
  assert.equal(isValidAiPayload('text', ''), false);
  assert.equal(isValidAiPayload('text', '   '), false);
  assert.equal(isValidAiPayload('text', 'No explanation generated.'), false);
  assert.equal(isValidAiPayload('text', null), false);
  assert.equal(isValidAiPayload('text', 'Good value CPU.'), true);

  setL1Cache('k1', JSON.stringify({ overallSummary: 'Solid' }));
  assert.equal(getL1Cache('k1'), JSON.stringify({ overallSummary: 'Solid' }));
  clearL1Cache();
  assert.equal(getL1Cache('k1'), null);
});

test('geminiService.ts marks structured fallbacks with isFallback: true and never caches fallbacks', () => {
  const src = fs.readFileSync('src/lib/geminiService.ts', 'utf8');
  assert.match(src, /isFallback\?: boolean/);
  const fallbackMatches = src.match(/isFallback:\s*true/g) || [];
  assert.equal(fallbackMatches.length, 4);
  assert.doesNotMatch(src, /set(?:L1)?Cache\([^)]*fallback/i);
  assert.doesNotMatch(src, /seedChoiceCaches\([^)]*fallback/i);
  assert.doesNotMatch(src, /Paired Core Parts:/);
  assert.match(src, /`comp:\$\{category\}:\$\{partA\.id\}:\$\{partB\.id\}:\$\{/);
});
