import React from 'react';
import { CLIPS_END, TITLE_END, timecode } from './sequence.js';

const pct = (v) => `${(v * 100).toFixed(3)}%`;
const span = (start, end) => ({ left: pct(start), width: pct(end - start) });

function Ruler({ seq }) {
  const range = seq.clip ? [seq.clip.start, seq.clip.end] : seq.inTitle ? [0, TITLE_END] : [CLIPS_END, 1];
  return (
    <div className="es-ruler" aria-hidden="true">
      <span className="es-range" style={span(range[0], range[1])}><i className="es-in" /><i className="es-out" /></span>
      {Array.from({ length: 11 }, (_, i) => (
        <span key={i} className="es-tick" style={{ left: pct(i / 10) }}>{timecode(i / 10).slice(3)}</span>
      ))}
    </div>
  );
}

function FilmClip({ clip, index, current, onJump }) {
  const seconds = Number(clip.project.duration) || 0;
  return (
    <button
      type="button"
      className={`es-clip es-clip-film${current ? ' is-current' : ''}`}
      style={span(clip.start, clip.end)}
      onClick={() => onJump(clip.start + 0.004)}
      aria-label={`Cut to ${clip.name}`}
      aria-current={current ? 'true' : undefined}
    >
      <span className="es-strip" style={{ backgroundImage: `url(${clip.project.poster})` }} aria-hidden="true" />
      <span className="es-clip-name" aria-hidden="true">{clip.name}</span>
      {/* Source peek: what the clip is, before you cut to it. */}
      <span className="es-peek" aria-hidden="true">
        <img src={clip.project.poster} alt="" loading="lazy" decoding="async" />
        <span><b>{String(index + 1).padStart(2, '0')}</b> {clip.name}</span>
        <span>{[clip.project.role || clip.project.category, seconds ? `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}` : ''].filter(Boolean).join(' · ')}</span>
      </span>
    </button>
  );
}

export default function SequenceTimeline({ seq, clips, waves, onJump }) {
  return (
    <div className="es-timeline" role="group" aria-label="Sequence timeline">
      <Ruler seq={seq} />
      <div className="es-tracks">
        <div className="es-track es-track-v2">
          <em aria-hidden="true">V2</em>
          <div className="es-lane">
            <button
              type="button"
              className={`es-clip es-clip-title${seq.inTitle ? ' is-current' : ''}`}
              style={span(0, TITLE_END)}
              onClick={() => onJump(0)}
              aria-label="Back to the title"
              aria-current={seq.inTitle ? 'true' : undefined}
            >
              <span aria-hidden="true">DOLLAR</span>
            </button>
            <span className="es-clip es-clip-fx" style={span(CLIPS_END, 1)} aria-hidden="true"><span>Open</span></span>
          </div>
        </div>

        <div className="es-track es-track-v1">
          <em aria-hidden="true">V1</em>
          <div className="es-lane">
            {clips.length
              ? clips.map((clip, i) => <FilmClip key={clip.id} clip={clip} index={i} current={i === seq.index} onJump={onJump} />)
              : <span className="es-empty" style={span(TITLE_END, CLIPS_END)}>No films in the sequence yet</span>}
          </div>
        </div>

        {waves.map((bars, t) => (
          <div key={t} className="es-track es-track-a" aria-hidden="true">
            <em>A{t + 1}</em>
            <div className="es-lane">
              <div className="es-wave">
                {bars.map((h, i) => <i key={i} className={i / bars.length < seq.p ? 'is-played' : undefined} style={{ height: pct(h) }} />)}
              </div>
            </div>
          </div>
        ))}

        <span className="es-playhead" aria-hidden="true" style={{ left: pct(seq.p) }}><b /></span>
      </div>
    </div>
  );
}
