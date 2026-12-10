// Lightweight preview loops for the WebGL tunnel, keyed by Vimeo ID.
//
// WebGL can only draw a video it is allowed to read, so these must be direct
// MP4/WebM files on a CDN that sends `Access-Control-Allow-Origin` (Vimeo pages
// and players cannot be used here). Keep them short and small: 6–10 s silent
// loops, about 960 px wide, H.264 MP4 (or VP9 WebM), roughly 1–3 MB each.
//
// A project without an entry shows its poster in the tunnel; its full film
// still opens from Vimeo when clicked. A `previewUrl` set on a project (for
// example in the local project manager) takes priority over this table.
//
//   '1237026925': 'https://cdn.example.com/dollar/russian-studio-loop.mp4',
export const TUNNEL_PREVIEWS = {
};

export function tunnelPreviewUrl(project) {
  if (!project) return '';
  return String(project.previewUrl || TUNNEL_PREVIEWS[project.vimeoId] || '').trim();
}
