// Pure timing for the edit-suite hero. Progress `p` runs 0 → 1 over the
// hero's scroll length; everything the hero shows is derived from it here so
// it can be tested without a browser.

export const TITLE_END = 0.16;  // the DOLLAR title card
export const CLIPS_END = 0.86;  // after this the monitor opens to full frame
export const SEQ_SECONDS = 30;
export const FPS = 24;
export const MAX_CLIPS = 8;

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : a));
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);

export function timecode(p, { hours = '01' } = {}) {
  const frames = Math.round(clamp(p) * SEQ_SECONDS * FPS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${hours}:00:${pad(Math.floor(frames / FPS))}:${pad(frames % FPS)}`;
}

export function shortTitle(raw = '') {
  return String(raw).replace(/\.mp4$/i, '').split(/\s+\|\s+|\s+—\s+|\s+-\s+/)[0].replace(/\s+/g, ' ').trim();
}

// Landscape films with a poster, laid end to end between the title and the
// open; longer films get longer clips, within limits so none is a sliver.
export function buildClips(projects = []) {
  const picked = (Array.isArray(projects) ? projects : [])
    .filter((project) => project?.poster && (!project.width || !project.height || project.width / project.height >= 1.3))
    .slice(0, MAX_CLIPS);
  const weights = picked.map((project) => clamp(Number(project.duration) || 60, 30, 140));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = TITLE_END;
  return picked.map((project, i) => {
    const len = (weights[i] / total) * (CLIPS_END - TITLE_END);
    const clip = { id: project.id, project, start: cursor, end: cursor + len, name: shortTitle(project.title) || 'Untitled' };
    cursor += len;
    return clip;
  });
}

export function clipIndexAt(clips, p) {
  if (!clips.length || p < TITLE_END) return -1;
  const i = clips.findIndex((clip) => p < clip.end);
  return i === -1 ? clips.length - 1 : i;
}

// Everything the monitor needs for one moment of the sequence.
export function sequenceAt(p, clips) {
  const t = clamp(p);
  const titleT = clamp(t / TITLE_END);
  const zoomT = clamp((titleT - 0.22) / 0.78);
  const index = clipIndexAt(clips, t);
  const clip = index >= 0 ? clips[index] : null;
  return {
    p: t,
    inTitle: t < TITLE_END || !clips.length && t < CLIPS_END,
    titleT,
    zoomT,
    index,
    clip,
    local: clip ? clamp((t - clip.start) / (clip.end - clip.start)) : 0,
    openT: easeOut((t - CLIPS_END) / (1 - CLIPS_END)),
  };
}

// J / L shuttle: the start of the previous / next cut from `p`.
// Returns a progress value, or null when there is nowhere to go.
export function shuttle(clips, p, direction) {
  const marks = [0, ...clips.map((clip) => clip.start + 0.004), CLIPS_END + 0.02];
  if (direction > 0) {
    const next = marks.find((mark) => mark > p + 0.002);
    return next ?? null;
  }
  const previous = [...marks].reverse().find((mark) => mark < p - 0.01);
  return previous ?? (p > 0 ? 0 : null);
}

// Deterministic waveform so the audio tracks look the same on every visit.
export function waveform(count, seed) {
  let s = seed;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: count }, (_, i) => {
    const swell = 0.45 + 0.4 * Math.sin(i / 7 + seed) * Math.sin(i / 19);
    return clamp(Math.abs(swell) * 0.7 + rand() * 0.45, 0.08, 1);
  });
}
