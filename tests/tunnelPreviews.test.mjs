import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNNEL_PREVIEWS, tunnelPreviewUrl } from '../src/data/tunnel-previews.js';

test('a project-level preview loop overrides the shared table', () => {
  assert.equal(tunnelPreviewUrl({ vimeoId: '1', previewUrl: ' https://cdn.example.com/a.mp4 ' }), 'https://cdn.example.com/a.mp4');
});
test('projects without a loop fall back to their poster', () => {
  assert.equal(tunnelPreviewUrl({ vimeoId: 'missing' }), '');
  assert.equal(tunnelPreviewUrl(null), '');
});
test('table entries are direct video files, not Vimeo pages', () => {
  for (const url of Object.values(TUNNEL_PREVIEWS)) {
    assert.match(url, /^https:\/\/.+\.(mp4|webm)(\?.*)?$/i);
    assert.doesNotMatch(url, /vimeo\.com/i);
  }
});
