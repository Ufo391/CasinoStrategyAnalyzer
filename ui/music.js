// Background music via the YouTube IFrame API. Loaded only when a link is set.
// The player iframe sits in a fixed dock outside the tab panels, so it keeps playing
// when the user switches tabs. Moving an iframe in the DOM would reload it.
import * as settings from './settings-store.js';
import { parseYouTubeUrl } from './youtube-url.js';

const API_URL = 'https://www.youtube.com/iframe_api';
const API_TIMEOUT_MS = 15000;
const START_HINT_MS = 3000;

let apiPromise = null;
let playerPromise = null;
let player = null;
let source = null;
let loaded = false;
let status = { state: 'idle', title: '', message: '' };
const listeners = new Set();

const ERRORS = {
  2: 'Der Link enthält keine gültige Video-ID.',
  5: 'Das Video lässt sich in diesem Browser nicht abspielen.',
  100: 'Video nicht gefunden oder privat.',
  101: 'Der Rechteinhaber erlaubt das Abspielen auf anderen Seiten nicht.',
  150: 'Der Rechteinhaber erlaubt das Abspielen auf anderen Seiten nicht.',
};

function emit(patch) {
  status = { ...status, ...patch };
  for (const fn of listeners) fn(status, source);
}

export function subscribe(fn) {
  listeners.add(fn);
  fn(status, source);
  return () => listeners.delete(fn);
}

export function hasSource() {
  return source !== null;
}

function loadApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === 'function') previous();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = API_URL;
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      script.remove();
      reject(new Error('YouTube konnte nicht geladen werden (offline oder durch einen Blocker gesperrt).'));
    };
    document.head.append(script);
    setTimeout(() => reject(new Error('YouTube antwortet nicht.')), API_TIMEOUT_MS);
  });
  return apiPromise;
}

/** Plays playlists as playlist, except YouTube mixes (RD…), which the API cannot load reliably. */
function usePlaylist(s) {
  return Boolean(s.playlistId) && !s.playlistId.startsWith('RD');
}

function onStateChange(event) {
  const YT = window.YT;
  if (event.data === YT.PlayerState.PLAYING) {
    const title = player.getVideoData ? player.getVideoData().title : '';
    emit({ state: 'playing', title: title || status.title, message: '' });
    settings.set({ musicWasPlaying: true });
  } else if (event.data === YT.PlayerState.PAUSED) {
    emit({ state: 'paused' });
    settings.set({ musicWasPlaying: false });
  } else if (event.data === YT.PlayerState.BUFFERING) {
    emit({ state: 'loading' });
  } else if (event.data === YT.PlayerState.ENDED && source && !usePlaylist(source)) {
    player.seekTo(source.start || 0, true); // single video: loop
    player.playVideo();
  }
}

function ensurePlayer() {
  if (playerPromise) return playerPromise;
  playerPromise = loadApi().then((YT) => new Promise((resolve) => {
    const p = new YT.Player('music-frame', {
      host: 'https://www.youtube-nocookie.com',
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0, origin: window.location.origin },
      events: {
        onReady: () => {
          player = p;
          p.setVolume(settings.get().musicVolume);
          resolve(p);
        },
        onStateChange,
        onError: (e) => emit({ state: 'error', message: ERRORS[e.data] ?? `YouTube-Fehler ${e.data}.` }),
      },
    });
  }));
  playerPromise.catch(() => {
    playerPromise = null;
  });
  return playerPromise;
}

function loadSource(p) {
  const s = source;
  if (usePlaylist(s)) {
    p.loadPlaylist({ list: s.playlistId, listType: 'playlist', index: 0, startSeconds: s.start });
    p.setLoop(true);
  } else {
    p.loadVideoById({ videoId: s.videoId, startSeconds: s.start });
  }
  loaded = true;
}

export async function play() {
  if (!source) return;
  emit({ state: 'loading', message: '' });
  try {
    const p = await ensurePlayer();
    if (!loaded) loadSource(p);
    else p.playVideo();
    setTimeout(() => {
      if (status.state !== 'playing' && status.state !== 'error' && status.state !== 'paused') {
        emit({ message: 'Startet die Musik nicht? „Video anzeigen“ einschalten und im Video einmal auf Play tippen.' });
      }
    }, START_HINT_MS);
  } catch (err) {
    emit({ state: 'error', message: err.message });
  }
}

export function pause() {
  if (player) player.pauseVideo();
}

export function toggle() {
  if (status.state === 'playing' || status.state === 'loading') pause();
  else play();
}

export function setVolume(volume) {
  settings.set({ musicVolume: volume });
  if (player) player.setVolume(volume);
}

/** Sets a new link and starts playing. Throws for an invalid link. */
export function setUrl(url) {
  const parsed = parseYouTubeUrl(url);
  if (!parsed) throw new Error('Kein gültiger YouTube-Link. Beispiel: https://www.youtube.com/watch?v=…');
  source = parsed;
  loaded = false;
  settings.set({ musicUrl: url.trim() });
  emit({ state: 'idle', title: '', message: '' });
  return play();
}

export function clear() {
  if (player) player.stopVideo();
  source = null;
  loaded = false;
  settings.set({ musicUrl: '', musicWasPlaying: false });
  emit({ state: 'idle', title: '', message: '' });
}

/** Restores the link. Music resumes on the first click, because browsers block sound before that. */
export function initMusic() {
  const st = settings.get();
  const active = st.musicTracks.find((t) => t.id === st.musicActive);
  source = parseYouTubeUrl(active ? active.url : st.musicUrl);
  emit({ state: 'idle' });
  const s = settings.get();
  if (source && s.musicResume && s.musicWasPlaying) {
    const resume = () => {
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
      if (source && status.state !== 'playing') play();
    };
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
    emit({ message: 'Die Musik geht beim ersten Klick auf der Seite weiter.' });
  }
}
