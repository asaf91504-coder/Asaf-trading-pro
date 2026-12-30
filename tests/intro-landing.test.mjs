import test from 'node:test';
import assert from 'node:assert/strict';
import { appDestination, mediaSource, playbackTime } from '../intro/intro-core.mjs';

test('intro entry keeps ad attribution without allowing a supplied redirect or app command', () => {
  const link = new URL(appDestination('?utm_source=chatgpt&utm_campaign=week_one&oppref=click%2Breference&next=https%3A%2F%2Fevil.example&tab=admin&symbol=BAD'));
  assert.equal(link.origin, 'https://asafpro.com');
  assert.equal(link.pathname, '/');
  assert.equal(link.searchParams.get('utm_source'), 'chatgpt');
  assert.equal(link.searchParams.get('utm_campaign'), 'week_one');
  assert.equal(link.searchParams.get('oppref'), 'click+reference');
  assert.equal(link.searchParams.has('next'), false);
  assert.equal(link.searchParams.has('tab'), false);
  assert.equal(link.searchParams.has('symbol'), false);
});

test('intro entry encodes attribution values as data and does not duplicate tags', () => {
  const result = new URL(appDestination('?utm_content=%3Cscript%3Ealert(1)%3C%2Fscript%3E&utm_source=first&utm_source=second&olref=abc'));
  assert.equal(result.origin, 'https://asafpro.com');
  assert.deepEqual(result.searchParams.getAll('utm_source'), ['first']);
  assert.equal(result.searchParams.get('utm_content'), '<script>alert(1)</script>');
  assert.equal(result.searchParams.get('olref'), 'abc');
  assert.equal(appDestination(), 'https://asafpro.com/');
});

test('unconfigured video remains absent while safe hosted and local sources resolve', () => {
  assert.equal(mediaSource(null, 'https://asafpro.com/intro/'), null);
  assert.equal(mediaSource(' ', 'https://asafpro.com/intro/'), null);
  assert.equal(mediaSource('./media/intro.mp4', 'https://asafpro.com/intro/'), 'https://asafpro.com/intro/media/intro.mp4');
  assert.equal(mediaSource('https://cdn.example/intro.mp4?signature=valid', 'https://asafpro.com/intro/'), 'https://cdn.example/intro.mp4?signature=valid');
  assert.equal(mediaSource('/clip.mp4', 'http://localhost:8080/intro/'), 'http://localhost:8080/clip.mp4');
});

test('video config cannot inject executable, embedded, credential-bearing, or remote insecure URLs', () => {
  for (const candidate of ['javascript:alert(1)', 'data:video/mp4;base64,abc', 'blob:https://asafpro.com/abc', 'file:///etc/passwd', 'http://remote.example/video.mp4', 'https://user:secret@cdn.example/video.mp4']) {
    assert.equal(mediaSource(candidate, 'https://asafpro.com/intro/'), null, candidate);
  }
});

test('time labels handle an unloaded duration, negative positions, and videos over an hour', () => {
  assert.equal(playbackTime(NaN), '0:00');
  assert.equal(playbackTime(Infinity), '0:00');
  assert.equal(playbackTime(-10), '0:00');
  assert.equal(playbackTime(149.9), '2:29');
  assert.equal(playbackTime(3661), '1:01:01');
});
