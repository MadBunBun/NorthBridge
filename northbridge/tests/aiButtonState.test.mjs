import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getAiActionButtonState } from '../src/lib/aiCacheStorage.ts';

test('getAiActionButtonState disables genuine loaded results and keeps fallbacks retryable', () => {
  const labels = {
    idleLabel: 'Review Build with Gemini',
    loadingLabel: 'Reviewing Build…',
    loadedLabel: 'Review Loaded',
    retryLabel: 'Retry Review with Gemini',
  };
  assert.deepEqual(getAiActionButtonState({ loading: false, data: null, ...labels }), {
    disabled: false, label: 'Review Build with Gemini',
  });
  assert.deepEqual(getAiActionButtonState({ loading: true, data: null, ...labels }), {
    disabled: true, label: 'Reviewing Build…',
  });
  assert.deepEqual(getAiActionButtonState({ loading: false, data: { isFallback: false }, ...labels }), {
    disabled: true, label: 'Review Loaded',
  });
  assert.deepEqual(getAiActionButtonState({ loading: false, data: {}, ...labels }), {
    disabled: true, label: 'Review Loaded',
  });
  assert.deepEqual(getAiActionButtonState({ loading: false, data: { isFallback: true }, ...labels }), {
    disabled: false, label: 'Retry Review with Gemini',
  });
});

test('views no longer expose manual Regenerate buttons and BuilderView passes tier to explainComponentChoice', () => {
  for (const file of ['src/views/BuilderView.tsx', 'src/views/CalculatorView.tsx', 'src/views/ComparisonView.tsx']) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /Regenerate Review|Regenerate Analysis/, `${file} still has Regenerate label`);
  }
  const builderSrc = fs.readFileSync('src/views/BuilderView.tsx', 'utf8');
  assert.match(builderSrc, /explainComponentChoice\(\{[\s\S]*?tier:\s*overBudget \? 'Over-budget' : undefined/);
  assert.doesNotMatch(builderSrc, /explainComponentChoice\(\{[\s\S]*?pairedWith:/);
});
