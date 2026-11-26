// Parses YouTube links. Pure module without DOM, tested in tests/youtube.test.js.

const ID = /^[A-Za-z0-9_-]{11}$/;
const LIST = /^[A-Za-z0-9_-]{10,64}$/;
const HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com',
]);

/** "90", "1m30s", "1h2m3s" → seconds */
function parseTime(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value);
  const m = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

/**
 * Accepts video links (watch, youtu.be, shorts, embed, live), playlist links and bare video IDs.
 * @returns {{videoId: string|null, playlistId: string|null, start: number} | null}
 */
export function parseYouTubeUrl(input) {
  const text = String(input ?? '').trim();
  if (text === '') return null;
  if (ID.test(text)) return { videoId: text, playlistId: null, start: 0 };

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;

  const parts = url.pathname.split('/').filter(Boolean);
  let videoId = null;
  if (host.endsWith('youtu.be')) videoId = parts[0] ?? null;
  else if (parts[0] === 'watch') videoId = url.searchParams.get('v');
  else if (['shorts', 'embed', 'live', 'v'].includes(parts[0])) videoId = parts[1] ?? null;

  const list = url.searchParams.get('list');
  const playlistId = list && LIST.test(list) ? list : null;
  if (videoId !== null && !ID.test(videoId)) videoId = null;
  if (!videoId && !playlistId) return null;
  const start = parseTime(url.searchParams.get('t') || url.searchParams.get('start'));
  return { videoId, playlistId, start };
}
