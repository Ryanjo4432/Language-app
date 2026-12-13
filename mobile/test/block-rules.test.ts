import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, choicesFor, presetOn, ruleMatches, rulesFor, splitUrl } from '../src/lib/block-rules';

const any = (rules: ReturnType<typeof rulesFor>, url: string) => rules.some((r) => ruleMatches(r, url));

test('splitUrl normalises scheme, www/m and fragments', () => {
  assert.deepEqual(splitUrl('https://www.instagram.com/reels/Dg0Jpv9IzZs/'), { host: 'instagram.com', rest: '/reels/Dg0Jpv9IzZs/' });
  assert.deepEqual(splitUrl('m.youtube.com/shorts/8xUEEu5vom8#t=3'), { host: 'youtube.com', rest: '/shorts/8xUEEu5vom8' });
  assert.deepEqual(splitUrl('YouTube.com?x=1'), { host: 'youtube.com', rest: '/?x=1' });
  assert.equal(splitUrl('how to cook rice'), null);
  assert.equal(splitUrl('localhost'), null);
});

test('an Instagram reel link blocks all Reels but nothing else on Instagram', () => {
  const c = choicesFor('https://www.instagram.com/reels/Dg0Jpv9IzZs/')!;
  assert.deepEqual(c.options, ['under', 'exact', 'site']);
  const rules = rulesFor('https://www.instagram.com/reels/Dg0Jpv9IzZs/', 'under');
  assert.ok(any(rules, 'instagram.com/reels/AbC123/'));
  assert.ok(any(rules, 'https://www.instagram.com/reel/XyZ/?igsh=1'));
  assert.ok(any(rules, 'instagram.com/reels'));
  assert.ok(!any(rules, 'instagram.com/'));
  assert.ok(!any(rules, 'instagram.com/natgeo/'));
  assert.ok(!any(rules, 'instagram.com/p/C123/'));
  assert.ok(!any(rules, 'instagram.com/reelsfan/')); // a profile whose name starts with "reels"
});

test('a YouTube Shorts link blocks all Shorts but normal videos still work', () => {
  const rules = rulesFor('https://www.youtube.com/shorts/8xUEEu5vom8', 'under');
  assert.ok(any(rules, 'm.youtube.com/shorts/other123'));
  assert.ok(!any(rules, 'youtube.com/watch?v=dQw4w9WgXcQ'));
  assert.ok(!any(rules, 'youtube.com/'));
});

test('"only this page" and "whole site"', () => {
  const exact = rulesFor('https://www.youtube.com/shorts/8xUEEu5vom8', 'exact');
  assert.ok(any(exact, 'youtube.com/shorts/8xUEEu5vom8/'));
  assert.ok(!any(exact, 'youtube.com/shorts/another'));
  const page = rulesFor('youtube.com/watch?v=abc', 'exact');
  assert.ok(any(page, 'https://m.youtube.com/watch?v=abc'));
  assert.ok(!any(page, 'youtube.com/watch?v=xyz'));
  const whole = rulesFor('https://www.tiktok.com/@someone/video/1', 'site');
  assert.ok(any(whole, 'tiktok.com'));
  assert.ok(any(whole, 'vm.tiktok.com/abc'));
  assert.ok(!any(whole, 'nottiktok.com'));
});

test('presets', () => {
  const ig = PRESETS.find((p) => p.id === 'ig-reels')!;
  assert.ok(presetOn(ig, rulesFor('instagram.com/reel/x', 'under')));
  assert.ok(!presetOn(ig, []));
});
