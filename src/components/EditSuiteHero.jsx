import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

// Opening of the home page as an edit suite: a program monitor over a
// multi-track timeline. Scrolling is the playhead. The sequence opens on the
// DOLLAR title (the wordmark is a window into footage), pushes through the
// letters, cuts through the studio's films, then the monitor opens to full
// frame and the next chapter rolls over it.

const TITLE_END = 0.16;   // title card occupies the first part of the sequence
const CLIPS_END = 0.86;   // after this the monitor opens to full frame
const SEQ_SECONDS = 30;
const FPS = 24;
const MAX_CLIPS = 8;
// A point inside the stem of the D, so the push-through fills with footage.
const ZOOM_ORIGIN = '6.9% 50%';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

function timecode(p) {
  const frames = Math.round(clamp(p) * SEQ_SECONDS * FPS);
  const pad = (n) => String(n).padStart(2, '0');
  return `01:00:${pad(Math.floor(frames / FPS))}:${pad(frames % FPS)}`;
}

function shortTitle(raw = '') {
  return String(raw).replace(/\.mp4$/i, '').split(/\s+\|\s+|\s+—\s+|\s+-\s+/)[0].trim();
}

// Deterministic waveform so the audio tracks look the same on every visit.
function waveform(count, seed) {
  let s = seed;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: count }, (_, i) => {
    const swell = 0.45 + 0.4 * Math.sin(i / 7 + seed) * Math.sin(i / 19);
    return clamp(Math.abs(swell) * 0.7 + rand() * 0.45, 0.08, 1);
  });
}

export default function EditSuiteHero({ projects, progress, active, reducedMotion, onJump, onOpen }) {
  const p = clamp(progress);
  const slotRef = useRef(null);
  const videoRef = useRef(null);
  const [fit, setFit] = useState({ dx: 0, dy: 0, s: 1 });

  const clips = useMemo(() => {
    const picked = projects
      .filter((project) => project?.poster && (!project.width || project.width / project.height >= 1.3))
      .slice(0, MAX_CLIPS);
    const weights = picked.map((project) => clamp(Number(project.duration) || 60, 30, 140));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = TITLE_END;
    return picked.map((project, i) => {
      const len = (weights[i] / total) * (CLIPS_END - TITLE_END);
      const clip = { project, start: cursor, end: cursor + len, name: shortTitle(project.title) };
      cursor += len;
      return clip;
    });
  }, [projects]);

  const audio = useMemo(() => [waveform(150, 3), waveform(150, 11)], []);

  const titleT = clamp(p / TITLE_END);
  const inTitle = p < TITLE_END;
  const currentIndex = inTitle ? -1 : Math.max(0, clips.findIndex((c) => p < c.end) === -1 ? clips.length - 1 : clips.findIndex((c) => p < c.end));
  const current = currentIndex >= 0 ? clips[currentIndex] : null;
  const local = current ? clamp((p - current.start) / (current.end - current.start)) : 0;
  const openT = ease(clamp((p - CLIPS_END) / (1 - CLIPS_END)));

  // Title push-through: hold, then accelerate into the stem of the D.
  const zoomT = clamp((titleT - 0.22) / 0.78);
  const titleScale = reducedMotion ? 1 : 1 + 46 * Math.pow(zoomT, 3);
  const titleOpacity = reducedMotion ? 1 - zoomT : (zoomT > 0.92 ? clamp((1 - zoomT) / 0.08) : 1);

  // Measure how far the monitor must travel to fill the screen.
  useLayoutEffect(() => {
    const measure = () => {
      const el = slotRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setFit({ dx: vw / 2 - (r.left + r.width / 2), dy: vh / 2 - (r.top + r.height / 2), s: Math.max(vw / r.width, vh / r.height) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // The title footage plays only while it can be seen.
  const videoVisible = active && p < TITLE_END + 0.01;
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (videoVisible) v.play?.().catch(() => {});
    else v.pause?.();
  }, [videoVisible]);

  const monitorStyle = {
    transform: `translate3d(${fit.dx * openT}px, ${fit.dy * openT}px, 0) scale(${1 + (fit.s - 1) * openT})`,
  };

  return (
    <section
      className={`es-hero${active ? '' : ' is-covered'}`}
      style={{ '--open': openT.toFixed(4), '--title': titleT.toFixed(4) }}
      aria-label="Dollar Creative Lab — opening sequence"
    >
      <div className="es-top" aria-hidden="true">
        <span><i className="es-rec" /> Program — Seq. 01</span>
        <b>{timecode(p)}</b>
      </div>

      <div className="es-monitor-slot" ref={slotRef}>
        <div className="es-monitor" style={monitorStyle}>
          {clips.map((clip, i) => (
            <img
              key={clip.project.id}
              className={`es-frame${i === currentIndex ? ' is-on' : ''}`}
              src={clip.project.poster}
              alt=""
              decoding="async"
              style={i === currentIndex && !reducedMotion ? { transform: `scale(${1.03 + local * 0.09})` } : undefined}
            />
          ))}

          {/* Title card: the wordmark is a window into the footage. */}
          <div className="es-title" style={{ opacity: inTitle ? titleOpacity : 0 }} aria-hidden={!inTitle}>
            <video ref={videoRef} className="es-title-footage" src="/color-study.mp4" muted loop playsInline preload="auto" />
            <div className="es-title-matte" style={{ opacity: reducedMotion ? 1 : 1 - clamp((zoomT - 0.18) / 0.4) }}>
              <img
                className="es-title-word"
                src="/brand/dollar-logo.png"
                alt=""
                style={{ transform: `scale(${titleScale})`, transformOrigin: ZOOM_ORIGIN }}
              />
            </div>
          </div>

          {current && <span key={current.project.id} className="es-cut-flash" aria-hidden="true" />}

          <div className="es-safe" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="es-monitor-meta" aria-hidden="true">
            <span>{current ? `${String(currentIndex + 1).padStart(2, '0')} — ${current.name}` : 'Title'}</span>
            <span>{current ? (current.project.role || current.project.category || '') : 'Dollar Creative Lab'}</span>
          </div>

          {current && (
            <button type="button" className="es-open" onClick={(e) => onOpen(current.project, e.currentTarget)}>
              <span>Play film</span>
            </button>
          )}
        </div>
      </div>

      <h1 className="es-sr">Dollar Creative Lab</h1>

      <div className="es-timeline">
        <div className="es-ruler" aria-hidden="true">
          {Array.from({ length: 11 }, (_, i) => (
            <span key={i} style={{ left: `${i * 10}%` }}>{timecode(i / 10).slice(3)}</span>
          ))}
        </div>

        <div className="es-tracks">
          <div className="es-track es-track-v2">
            <em>V2</em>
            <div className="es-lane">
              <button type="button" className={`es-clip es-clip-title${inTitle ? ' is-current' : ''}`} style={{ left: 0, width: `${TITLE_END * 100}%` }} onClick={() => onJump(0)}>
                <span>DOLLAR</span>
              </button>
              <span className="es-clip es-clip-fx" style={{ left: `${CLIPS_END * 100}%`, width: `${(1 - CLIPS_END) * 100}%` }} aria-hidden="true"><span>Open</span></span>
            </div>
          </div>

          <div className="es-track es-track-v1">
            <em>V1</em>
            <div className="es-lane">
              {clips.map((clip, i) => (
                <button
                  key={clip.project.id}
                  type="button"
                  className={`es-clip es-clip-film${i === currentIndex ? ' is-current' : ''}`}
                  style={{ left: `${clip.start * 100}%`, width: `${(clip.end - clip.start) * 100}%` }}
                  onClick={() => onJump(clip.start + 0.004)}
                  aria-label={`Cut to ${clip.name}`}
                >
                  <span className="es-strip" style={{ backgroundImage: `url(${clip.project.poster})` }} aria-hidden="true" />
                  <span className="es-clip-name">{clip.name}</span>
                </button>
              ))}
            </div>
          </div>

          {audio.map((bars, t) => (
            <div key={t} className="es-track es-track-a" aria-hidden="true">
              <em>A{t + 1}</em>
              <div className="es-lane">
                <div className="es-wave">
                  {bars.map((h, i) => (
                    <i key={i} className={i / bars.length < p ? 'is-played' : undefined} style={{ height: `${h * 100}%` }} />
                  ))}
                </div>
              </div>
            </div>
          ))}

          <span className="es-playhead" aria-hidden="true" style={{ left: `${p * 100}%` }}><b /></span>
        </div>
      </div>
    </section>
  );
}

export { TITLE_END, CLIPS_END };
