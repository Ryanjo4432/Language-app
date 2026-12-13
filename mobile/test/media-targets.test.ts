import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BROWSER_PACKAGES, MEDIA_TARGETS, hostBlocked, mediaConfig } from '../src/lib/media-targets';

test('nothing chosen: the filter has nothing to do (and no app is sent through it)', () => {
  assert.deepEqual(mediaConfig([], true), { packages: [], hosts: [] });
  assert.deepEqual(mediaConfig(['unknown'], false), { packages: [], hosts: [] });
});

test('YouTube hides pictures but keeps videos playing', () => {
  const { packages, hosts } = mediaConfig(['youtube'], false);
  assert.deepEqual(packages, ['com.google.android.youtube']);
  assert.ok(hostBlocked('i.ytimg.com', hosts));
  assert.ok(hostBlocked('i9.ytimg.com', hosts));
  assert.ok(hostBlocked('yt3.ggpht.com', hosts));
  assert.ok(hostBlocked('yt3.googleusercontent.com', hosts));
  assert.ok(!hostBlocked('rr3---sn-4g5e6nzl.googlevideo.com', hosts), 'video stream stays allowed');
  assert.ok(!hostBlocked('youtubei.googleapis.com', hosts), 'titles and comments stay allowed');
  assert.ok(!hostBlocked('lh3.googleusercontent.com', hosts), 'other Google pictures are not touched');
});

test('Instagram: text only, browsers added when asked', () => {
  const { packages, hosts } = mediaConfig(['instagram'], true);
  assert.ok(packages.includes('com.instagram.android'));
  for (const b of BROWSER_PACKAGES) assert.ok(packages.includes(b));
  assert.ok(hostBlocked('scontent-fra5-1.cdninstagram.com', hosts));
  assert.ok(hostBlocked('instagram.fmuc1-1.fna.fbcdn.net', hosts));
  assert.ok(!hostBlocked('i.instagram.com', hosts), 'the app itself (text, messages) still works');
  assert.ok(!hostBlocked('notfbcdn.net', hosts));
});

test('every target has apps and servers, ids are unique', () => {
  const ids = new Set<string>();
  for (const t of MEDIA_TARGETS) {
    assert.ok(t.packages.length > 0 && t.hosts.length > 0, t.id);
    assert.ok(!ids.has(t.id));
    ids.add(t.id);
  }
});

test('host check ignores case and a trailing dot', () => {
  assert.ok(hostBlocked('I.YTIMG.COM.', ['ytimg.com']));
});
