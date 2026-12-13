import React, { useEffect, useState } from 'react';

const SLOW_AFTER_MS = 9000;

// What the showreel frame shows while the film is not playable yet: the poster
// with a quiet loading line, a way out if loading drags on, and a way back in
// if it fails. Vimeo is the fallback because the film lives there.
export default function ReelStatus({ ready, error, active, poster, vimeoUrl, onRetry }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    setSlow(false);
    if (ready || error || !active) return undefined;
    const t = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [ready, error, active]);

  if (ready && !error) return null;

  return (
    <div className={`reel-status${error ? ' is-error' : ''}`}>
      {poster && <img className="reel-status-poster" src={poster} alt="" aria-hidden="true" />}
      <div className="reel-status-card" role="status">
        {error ? (
          <>
            <p><b>Film unavailable.</b> The player couldn’t load.</p>
            <div className="reel-status-actions">
              <button type="button" onClick={onRetry}>Try again</button>
              <a href={vimeoUrl} target="_blank" rel="noreferrer">Watch on Vimeo <span aria-hidden="true">↗</span></a>
            </div>
          </>
        ) : (
          <>
            <p><i className="reel-status-dot" aria-hidden="true" /> Loading film…</p>
            {slow && (
              <p className="reel-status-slow">
                Taking longer than usual.{' '}
                <a href={vimeoUrl} target="_blank" rel="noreferrer">Watch on Vimeo <span aria-hidden="true">↗</span></a>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
