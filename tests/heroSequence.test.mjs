import test from 'node:test';
import assert from 'node:assert/strict';
import { buildClips, clipIndexAt, sequenceAt, shuttle, timecode, shortTitle, TITLE_END, CLIPS_END, MAX_CLIPS } from '../src/components/EditSuiteHero/sequence.js';

const film = (id, extra = {}) => ({ id, title: `FILM ${id} | Music Video — ARTIST`, poster: `/p/${id}.jpg`, width: 1920, height: 1080, duration: 60, ...extra });

test('clips fill the space between the title and the open, in order, without gaps', () => {
  const clips = buildClips([film(1), film(2, { duration: 120 }), film(3)]);
  assert.equal(clips.length, 3);
  assert.equal(clips[0].start, TITLE_END);
  assert.ok(Math.abs(clips.at(-1).end - CLIPS_END) < 1e-9);
  for (let i = 1; i < clips.length; i++) assert.ok(Math.abs(clips[i].start - clips[i - 1].end) < 1e-9);
  assert.ok(clips[1].end - clips[1].start > clips[0].end - clips[0].start, 'longer film, longer clip');
});

test('portrait films, missing posters and bad input are left out', () => {
  assert.deepEqual(buildClips(null), []);
  const clips = buildClips([film(1, { width: 1080, height: 1920 }), film(2, { poster: '' }), null, film(3)]);
  assert.deepEqual(clips.map((c) => c.id), [3]);
  assert.equal(buildClips(Array.from({ length: 20 }, (_, i) => film(i))).length, MAX_CLIPS);
});

test('the monitor shows the title first, then the clip under the playhead', () => {
  const clips = buildClips([film(1), film(2)]);
  assert.equal(clipIndexAt(clips, 0), -1);
  assert.equal(clipIndexAt(clips, TITLE_END + 0.01), 0);
  assert.equal(clipIndexAt(clips, clips[1].start + 0.01), 1);
  assert.equal(clipIndexAt(clips, 1), 1);
  assert.equal(sequenceAt(0, clips).inTitle, true);
  assert.equal(sequenceAt(0.5, clips).inTitle, false);
});

test('with no films the title holds until the open and nothing breaks', () => {
  const s = sequenceAt(0.5, []);
  assert.equal(s.clip, null);
  assert.equal(s.inTitle, true);
  assert.equal(sequenceAt(NaN, []).p, 0);
});

test('the open eases from 0 to 1 over the last part of the sequence', () => {
  const clips = buildClips([film(1)]);
  assert.equal(sequenceAt(CLIPS_END, clips).openT, 0);
  assert.equal(sequenceAt(1, clips).openT, 1);
  assert.ok(sequenceAt(0.93, clips).openT > 0.5);
});

test('J and L step between cuts and stop at the ends', () => {
  const clips = buildClips([film(1), film(2), film(3)]);
  assert.ok(Math.abs(shuttle(clips, 0, 1) - (clips[0].start + 0.004)) < 1e-9);
  assert.ok(Math.abs(shuttle(clips, clips[0].start + 0.004, 1) - (clips[1].start + 0.004)) < 1e-9);
  assert.ok(Math.abs(shuttle(clips, clips[1].start + 0.05, -1) - (clips[1].start + 0.004)) < 1e-9);
  assert.equal(shuttle(clips, 0, -1), null);
  assert.equal(shuttle(clips, 1, 1), null);
});

test('timecode counts 24 fps frames over a 30 second sequence', () => {
  assert.equal(timecode(0), '01:00:00:00');
  assert.equal(timecode(1), '01:00:30:00');
  assert.equal(timecode(0.5), '01:00:15:00');
  assert.equal(timecode(-3), '01:00:00:00');
});

test('clip names drop the artist and file extension', () => {
  assert.equal(shortTitle('SHOFTAK FEN  |  Music Video  —  SHAIMAA'), 'SHOFTAK FEN');
  assert.equal(shortTitle('reel.mp4'), 'reel');
  assert.equal(shortTitle(undefined), '');
});
