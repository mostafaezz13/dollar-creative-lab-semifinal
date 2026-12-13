import React, { useRef, useState, useEffect } from 'react';
import useReveal from '../hooks/useReveal.js';
import useScrollScene from '../hooks/useScrollScene.js';
import FilmPlayer from './FilmPlayer.jsx';
import ProjectControls from './ProjectControls.jsx';
import ReelStatus from './ReelStatus.jsx';
import { SHOWREEL } from '../data/showreel.js';

export default function ShowreelSection({
  onBack,
  onNext,
  onContact,
  scrollOffset = 0,
  mobileMode = false,
}) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const videoRef = useRef(null);
  const lastVolume = useRef(1);

  const [error, setError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [state, setState] = useState({
    ready: false,
    playing: false,
    ended: false,
    currentTime: 0,
    duration: SHOWREEL.duration || 0,
    muted: false,
    volume: 1,
  });

  const update = patch => {
    setState(previous => ({ ...previous, ...patch }));
  };

  const isInView = useReveal(
    containerRef,
    '.ed-mast, .cult-showreel-header, .showreel-custom-viewer, .ed-credits, .cult-showreel-footer > *',
  );

  useScrollScene(containerRef, scrollOffset);

  useEffect(() => {
    if (!isInView && !fullscreen) {
      videoRef.current?.pause();
      if(mobileMode) update({ready:false,playing:false,currentTime:0,ended:false});
    }
  }, [isInView, fullscreen, mobileMode]);

  useEffect(() => {
    const syncFullscreen = () => {
      setFullscreen(
        document.fullscreenElement === viewerRef.current,
      );
    };

    document.addEventListener('fullscreenchange', syncFullscreen);

    return () => {
      document.removeEventListener(
        'fullscreenchange',
        syncFullscreen,
      );
    };
  }, []);

  const run = async action => {
    try {
      setError('');
      await action();
    } catch {
      setError('Could not complete this action. Please try again.');
    }
  };

  const togglePlay = () => {
    if (!state.ready) return;

    run(async () => {
      if (state.playing) {
        await videoRef.current.pause();
      } else {
        if (state.ended) {
          await videoRef.current.seekTo(0);
        }
        await videoRef.current.play();
      }
    });
  };

  const seek = seconds => {
    const next = Math.max(0, Math.min(state.duration, seconds));

    update({ currentTime: next, ended: false });
    run(() => videoRef.current.seekTo(next));
  };

  const toggleMute = () => run(async () => {
    const silent = state.muted || state.volume === 0;

    if (silent) {
      const restored = state.volume || lastVolume.current;

      await videoRef.current.setVolume(restored);
      await videoRef.current.setMuted(false);
      update({ muted: false, volume: restored });
    } else {
      await videoRef.current.setMuted(true);
      update({ muted: true });
    }
  });

  const changeVolume = value => run(async () => {
    if (value > 0) lastVolume.current = value;

    await videoRef.current.setVolume(value);
    await videoRef.current.setMuted(value === 0);
    update({ volume: value, muted: value === 0 });
  });

  const toggleFullscreen = () => run(async () => {
    if (document.fullscreenElement === viewerRef.current) {
      await document.exitFullscreen();
    } else {
      await viewerRef.current.requestFullscreen();
    }
  });

  const syncVolume = data => {
    const patch = {};

    if (Number.isFinite(data.volume)) patch.volume = data.volume;
    if (typeof data.muted === 'boolean') patch.muted = data.muted;

    update(patch);
  };

  return (
    <section
      id="showreelSection"
      ref={containerRef}
      className="cult-section kinetic-reel"
      aria-label="Dollar Showreel"
    >
      <div className="reel-backdrop" aria-hidden="true">
        <span>PLAY</span><i /><i />
      </div>

      <div id="showreelInner" className="cult-section-inner">
        <header className="ed-mast">
          <span className="cult-eyebrow">Sound on. World off.</span>
          <span>Feature presentation</span>
          <span>Editing / Color / Sound / Finishing</span>
          <span>p. 06</span>
        </header>

        <div className="cult-showreel-header">
          <h2 className="cult-showreel-title ed-reel-title" aria-label={SHOWREEL.title}>
            <span aria-hidden="true">Show<em>reel</em> ’{String(SHOWREEL.title.match(/\d{4}/)?.[0] || '2026').slice(2)}</span>
          </h2>
        </div>

        <div className="reel-perspective">
          <div className="showreel-custom-viewer" ref={viewerRef}>
            <div className="cult-showreel-player-box">
              {(!mobileMode || isInView || fullscreen) && <FilmPlayer
                key={attempt}
                id="cultShowreelVideo"
                ref={videoRef}
                className="cult-showreel-video"
                title={SHOWREEL.title}
                source={SHOWREEL.videoUrl}
                poster={SHOWREEL.poster}
                active={isInView || fullscreen}
                controls={false}
                loop
                onReady={metadata => {
                  update({
                    ready: true,
                    ...(Number.isFinite(metadata?.duration)
                      ? { duration: metadata.duration }
                      : {}),
                  });
                  if (metadata) syncVolume(metadata);
                }}
                onPlay={() => update({
                  playing: true,
                  ended: false,
                })}
                onPause={() => update({ playing: false })}
                onEnded={() => update({
                  playing: false,
                  ended: true,
                })}
                onTimeUpdate={({ seconds, duration }) => {
                  const patch = {};
                  if (Number.isFinite(seconds)) {
                    patch.currentTime = seconds;
                  }
                  if (Number.isFinite(duration)) {
                    patch.duration = duration;
                  }
                  update(patch);
                }}
                onDurationChange={duration => {
                  if (Number.isFinite(duration)) update({ duration });
                }}
                onVolumeChange={syncVolume}
                onError={() => {
                  update({ ready: false, playing: false });
                  setLoadFailed(true);
                }}
              />}

              <button
                id="showreelPlayBtn"
                type="button"
                className="showreel-picture-button"
                aria-label={state.playing
                  ? 'Pause showreel'
                  : 'Play showreel'}
                aria-pressed={state.playing}
                disabled={!state.ready}
                onClick={togglePlay}
              >
                {!state.playing && state.ready && (
                  <span aria-hidden="true">▶</span>
                )}
              </button>

              <ReelStatus
                ready={state.ready}
                error={loadFailed}
                active={isInView || fullscreen}
                poster={SHOWREEL.poster}
                vimeoUrl={SHOWREEL.videoUrl}
                onRetry={() => { setLoadFailed(false); setError(''); update({ ready: false, playing: false }); setAttempt((n) => n + 1); }}
              />
            </div>

            <ProjectControls
              ready={state.ready}
              playing={state.playing}
              ended={state.ended}
              currentTime={state.currentTime}
              duration={state.duration}
              muted={state.muted}
              volume={state.volume}
              fullscreen={fullscreen}
              fullscreenSupported={Boolean(document.fullscreenEnabled)}
              disabled={!state.ready}
              onTogglePlay={togglePlay}
              onSeek={seek}
              onToggleMute={toggleMute}
              onVolume={changeVolume}
              onFullscreen={toggleFullscreen}
            />
          </div>
        </div>

        <dl className="ed-credits">
          <div><dt>Editing</dt><dd>Dollar Creative Lab</dd></div>
          <div><dt>Color</dt><dd>Dollar Creative Lab</dd></div>
          <div><dt>Sound</dt><dd>Dollar Creative Lab</dd></div>
          <div><dt>Notes</dt><dd className="showreel-description">{SHOWREEL.description}</dd></div>
        </dl>

        {error && <p className="media-error" role="status">{error}</p>}

        <div className="cult-showreel-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
          {onNext ? (
            <button
              type="button"
              className="cult-next-btn group"
              onClick={onNext}
            >
              <span>EXPLORE WORK</span> →
            </button>
          ) : <span />}
          {onContact && (
            <button
              type="button"
              className="cult-next-btn group"
              onClick={onContact}
            >
              <span>LET’S TALK</span> →
            </button>
          )}
        </div>
      </div>
    </section>
  );
}