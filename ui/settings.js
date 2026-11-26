// Settings tab: background music (YouTube), sound effects, info about stored data.
import { $, toast } from './dom.js';
import * as settings from './settings-store.js';
import * as music from './music.js';
import * as sound from './sound.js';

const STATE_TEXT = {
  idle: 'Bereit',
  loading: 'Lädt …',
  playing: 'Läuft',
  paused: 'Pausiert',
  error: 'Fehler',
};

function updateDock() {
  const s = settings.get();
  const dock = $('#music-dock');
  const visible = s.musicShowVideo && music.hasSource();
  dock.classList.toggle('offscreen', !visible);
  dock.setAttribute('aria-hidden', String(!visible));
}

function renderMusic(status) {
  const has = music.hasSource();
  const playing = status.state === 'playing' || status.state === 'loading';
  const parts = [];
  if (has) parts.push(STATE_TEXT[status.state] ?? status.state);
  if (status.title) parts.push(status.title);
  $('#set-music-status').textContent = has ? parts.join(' · ') : 'Kein Link gesetzt.';
  $('#set-music-error').textContent = status.state === 'error' ? status.message : '';
  $('#set-music-hint').textContent = status.state !== 'error' ? status.message || '' : '';
  $('#set-music-toggle').disabled = !has;
  $('#set-music-toggle').textContent = playing ? 'Pause' : 'Abspielen';
  $('#set-music-clear').disabled = !has;
  $('#music-dock-title').textContent = status.title || 'Musik';

  const headerButton = $('#music-toggle');
  headerButton.hidden = !has;
  headerButton.setAttribute('aria-pressed', String(playing));
  headerButton.setAttribute('aria-label', playing ? 'Musik pausieren' : 'Musik abspielen');
  headerButton.title = status.title ? `${playing ? 'Pause' : 'Abspielen'}: ${status.title}` : (playing ? 'Musik pausieren' : 'Musik abspielen');
  headerButton.classList.toggle('active', playing);
  updateDock();
}

export function initSettings() {
  const s = settings.get();
  $('#set-music-url').value = s.musicUrl;
  $('#set-music-volume').value = String(s.musicVolume);
  $('#set-music-video').checked = s.musicShowVideo;
  $('#set-music-resume').checked = s.musicResume;
  $('#set-sound-enabled').checked = s.soundEnabled;
  $('#set-sound-volume').value = String(Math.round(s.soundVolume * 100));
  $('#m-sound').checked = s.soundEnabled;

  music.initMusic();
  music.subscribe(renderMusic);

  const apply = () => {
    try {
      music.setUrl($('#set-music-url').value);
      toast('Musik-Link übernommen');
    } catch (err) {
      $('#set-music-error').textContent = err.message;
    }
  };
  $('#set-music-apply').addEventListener('click', apply);
  $('#set-music-url').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      apply();
    }
  });
  $('#set-music-toggle').addEventListener('click', () => music.toggle());
  $('#music-toggle').addEventListener('click', () => music.toggle());
  $('#set-music-clear').addEventListener('click', () => {
    music.clear();
    $('#set-music-url').value = '';
    toast('Musik entfernt');
  });
  $('#set-music-volume').addEventListener('input', (e) => music.setVolume(Number(e.target.value)));
  $('#set-music-video').addEventListener('change', (e) => {
    settings.set({ musicShowVideo: e.target.checked });
    updateDock();
  });
  $('#music-dock-hide').addEventListener('click', () => {
    settings.set({ musicShowVideo: false });
    $('#set-music-video').checked = false;
    updateDock();
  });
  $('#set-music-resume').addEventListener('change', (e) => settings.set({ musicResume: e.target.checked }));

  const setSound = (enabled) => {
    settings.set({ soundEnabled: enabled });
    $('#set-sound-enabled').checked = enabled;
    $('#m-sound').checked = enabled;
  };
  $('#set-sound-enabled').addEventListener('change', (e) => setSound(e.target.checked));
  $('#m-sound').addEventListener('change', (e) => setSound(e.target.checked));
  $('#set-sound-volume').addEventListener('input', (e) => settings.set({ soundVolume: Number(e.target.value) / 100 }));
  $('#set-sound-win').addEventListener('click', () => {
    sound.unlock();
    sound.playWin();
  });
  $('#set-sound-loss').addEventListener('click', () => {
    sound.unlock();
    sound.playLoss();
  });
  updateDock();
}
