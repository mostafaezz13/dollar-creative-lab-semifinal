import React, { useMemo } from 'react';

const FPS = 24;
const FILM_SECONDS = 150; // the whole home page reads as a 2:30 cut

export function smpte(progress) {
  const frames = Math.round(Math.max(0, Math.min(1, progress)) * FILM_SECONDS * FPS);
  const f = frames % FPS;
  const s = Math.floor(frames / FPS) % 60;
  const m = Math.floor(frames / (FPS * 60));
  const pad = (n) => String(n).padStart(2, '0');
  return `00:${pad(m)}:${pad(s)}:${pad(f)}`;
}

// An edit-suite timeline in place of a plain progress bar: chapters are clips,
// the playhead is the camera, clicking a clip cuts to it.
export default function EditTimeline({ cameraZ, totalMaxZ, chapters, current, light, onJump }) {
  const progress = totalMaxZ > 0 ? cameraZ / totalMaxZ : 0;
  const clips = useMemo(() => chapters.map((chapter, index) => {
    const end = chapters[index + 1]?.start ?? totalMaxZ;
    return { ...chapter, left: chapter.start / totalMaxZ, width: Math.max(0, end - chapter.start) / totalMaxZ };
  }), [chapters, totalMaxZ]);

  return (
    <nav className={`edit-timeline${light ? ' is-light' : ''}`} aria-label="Page timeline">
      <div className="edit-timeline-track">
        {clips.map((clip) => (
          <button
            key={clip.id}
            type="button"
            className={`edit-clip${current === clip.id ? ' is-current' : ''}`}
            style={{ left: `${clip.left * 100}%`, width: `${clip.width * 100}%` }}
            onClick={() => onJump(clip.id)}
            aria-current={current === clip.id ? 'true' : undefined}
          >
            <span>{clip.label}</span>
          </button>
        ))}
        <span className="edit-playhead" aria-hidden="true" style={{ left: `${Math.min(100, progress * 100)}%` }}>
          <b>{smpte(progress)}</b>
        </span>
      </div>
    </nav>
  );
}
