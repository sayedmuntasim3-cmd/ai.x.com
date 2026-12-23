import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qwenRate, qwenTakes } from './qwen-jisan.mjs';
test('Qwen keeps every word and bounds take size, including long sentences', () => {
  const input = `Hi there.\n\n${Array(203).fill('word').join(' ')}.`;
  const takes = qwenTakes(input);
  assert.equal(takes.join(' '), input.replace(/\s+/g, ' '));
  assert.ok(takes.every(t => t.split(' ').length <= 80));
});
test('Qwen corrects excessive speed, never speeds up a relaxed take', () => {
  assert.equal(qwenRate(26, 10), 1);
  assert.ok(Math.abs(qwenRate(66, 18.72) - .818) < .002);
  assert.throws(() => qwenRate(66, 1));
  assert.throws(() => qwenRate(50, 100));
});
