import { test, assert } from './harness.js';
import { parseYouTubeUrl } from '../ui/youtube-url.js';

test('youtube: Video-Links in allen üblichen Formen', () => {
  const id = 'dQw4w9WgXcQ';
  for (const url of [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&feature=share`,
    `http://m.youtube.com/watch?v=${id}`,
    `https://music.youtube.com/watch?v=${id}&si=abc`,
    `https://youtu.be/${id}`,
    `youtu.be/${id}?si=xyz`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/live/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `  ${id}  `,
  ]) {
    assert.deepEqual(parseYouTubeUrl(url), { videoId: id, playlistId: null, start: 0 }, url);
  }
});

test('youtube: Playlists und Startzeit', () => {
  assert.deepEqual(parseYouTubeUrl('https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG'), {
    videoId: null, playlistId: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG', start: 0,
  });
  assert.deepEqual(parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG&t=90'), {
    videoId: 'dQw4w9WgXcQ', playlistId: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG', start: 90,
  });
  assert.equal(parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ?t=1m30s').start, 90);
  assert.equal(parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ?t=1h2m3s').start, 3723);
});

test('youtube: ungültige Links werden abgelehnt', () => {
  for (const url of ['', '   ', 'hallo', 'https://vimeo.com/123456', 'https://www.youtube.com/', 'https://www.youtube.com/watch?v=kurz',
    'https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)']) {
    assert.equal(parseYouTubeUrl(url), null, url);
  }
});
