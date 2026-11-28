// Settings tab: background music (several YouTube links, one active), sound effects, chips, debug switch.
import { $, $$, h, toast } from './dom.js';
import * as settings from './settings-store.js';
import * as music from './music.js';
import * as sound from './sound.js';
import * as chipStore from './chip-store.js';
import { chipDot } from './chip-picker.js';
import { parseYouTubeUrl } from './youtube-url.js';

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
  $('#music-dock-title').textContent = status.title || 'Musik';
  // Titel ohne Namen bekommen den Namen des Videos, sobald YouTube ihn kennt.
  const st = settings.get();
  const active = st.musicTracks.find((t) => t.id === st.musicActive);
  if (active && !active.name && status.title && status.state === 'playing') {
    settings.set({ musicTracks: st.musicTracks.map((t) => (t.id === active.id ? { ...t, name: status.title } : t)) });
  }

  for (const button of [$('#music-toggle'), ...$$('[data-music-toggle]')]) {
    if (button.id === 'music-toggle') button.hidden = !has;
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', playing ? 'Musik pausieren' : 'Musik abspielen');
    button.title = status.title ? `${playing ? 'Pause' : 'Abspielen'}: ${status.title}` : (playing ? 'Musik pausieren' : 'Musik abspielen');
    button.classList.toggle('active', playing);
  }
  for (const row of $$('[data-music-only]')) row.hidden = !has;
  updateDock();
}

/** Keeps all volume sliders, their % display and the sound switches in sync with the stored settings. */
function syncAudioControls(s) {
  const soundPercent = Math.round(s.soundVolume * 100);
  for (const el of $$('[data-volume="sound"]')) el.value = String(soundPercent);
  for (const el of $$('[data-volume="music"]')) el.value = String(s.musicVolume);
  for (const el of $$('[data-volume-out="sound"]')) el.textContent = soundPercent === 0 ? 'stumm' : `${soundPercent} %`;
  for (const el of $$('[data-volume-out="music"]')) el.textContent = s.musicVolume === 0 ? 'stumm' : `${s.musicVolume} %`;
  for (const el of $$('[data-sound-enabled]')) el.checked = s.soundEnabled;
  for (const row of $$('[data-volume-row="sound"]')) row.classList.toggle('off', !s.soundEnabled);
}

function bindAudioControls() {
  for (const el of $$('[data-volume="sound"]')) {
    el.setAttribute('aria-label', 'Lautstärke Soundeffekte');
    el.addEventListener('input', () => settings.set({ soundVolume: Number(el.value) / 100 }));
    // Short preview when the slider is released, so the level can be judged.
    el.addEventListener('change', () => {
      sound.unlock();
      sound.playWin();
    });
  }
  for (const el of $$('[data-volume="music"]')) {
    el.setAttribute('aria-label', 'Lautstärke Musik');
    el.addEventListener('input', () => music.setVolume(Number(el.value)));
  }
  for (const el of $$('[data-sound-enabled]')) {
    el.addEventListener('change', () => settings.set({ soundEnabled: el.checked }));
  }
  for (const el of $$('[data-music-toggle]')) el.addEventListener('click', () => music.toggle());
  settings.subscribe(syncAudioControls);
  syncAudioControls(settings.get());
}

const TRASH_ICON = 'M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6';

let trackCounter = 0;
function newTrackId() {
  trackCounter += 1;
  return `t${Date.now().toString(36)}${trackCounter}`;
}

/** Macht einen gespeicherten Titel aktiv und spielt ihn ab. */
function activateTrack(id) {
  const track = settings.get().musicTracks.find((t) => t.id === id);
  if (!track) return;
  settings.set({ musicActive: id });
  $('#set-music-error').textContent = '';
  music.setUrl(track.url).catch(() => {});
}

function removeTrack(id) {
  const st = settings.get();
  const tracks = st.musicTracks.filter((t) => t.id !== id);
  if (st.musicActive === id) {
    settings.set({ musicTracks: tracks, musicActive: null });
    music.clear();
  } else {
    settings.set({ musicTracks: tracks });
  }
}

/** Liste der gespeicherten YouTube-Links: Antippen macht einen aktiv, der Mülleimer löscht ihn. */
function renderTracks() {
  const st = settings.get();
  const list = $('#set-music-tracks');
  if (st.musicTracks.length === 0) {
    list.replaceChildren(h('li', { class: 'empty-item' }, 'Noch kein Link gespeichert.'));
    return;
  }
  list.replaceChildren(...st.musicTracks.map((t) => {
    const active = t.id === st.musicActive;
    const radio = h('input', { type: 'radio', name: 'music-track', 'aria-label': `${t.name || t.url} aktiv` });
    radio.checked = active;
    radio.addEventListener('change', () => activateTrack(t.id));
    return h('li', { class: active ? 'active' : '' },
      h('label', { class: 'track-pick' }, radio,
        h('span', { class: 'track-text', title: t.name ? `${t.name}\n${t.url}` : t.url }, h('strong', {}, t.name || 'Ohne Namen'), h('small', {}, t.url))),
      h('button', {
        type: 'button', class: 'icon-btn small danger', 'aria-label': `${t.name || t.url} löschen`, title: 'Link löschen',
        onclick: () => removeTrack(t.id),
      }, svgIcon(TRASH_ICON)));
  }));
}

function bindTracks() {
  renderTracks();
  settings.subscribe((_, patch) => {
    if ('musicTracks' in patch || 'musicActive' in patch) renderTracks();
  });
  $('#set-music-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = $('#set-music-url').value.trim();
    if (!parseYouTubeUrl(url)) {
      $('#set-music-error').textContent = 'Kein gültiger YouTube-Link. Beispiel: https://www.youtube.com/watch?v=…';
      return;
    }
    const st = settings.get();
    const track = { id: newTrackId(), url, name: $('#set-music-name').value.trim() };
    settings.set({ musicTracks: [...st.musicTracks, track] });
    $('#set-music-url').value = '';
    $('#set-music-name').value = '';
    $('#set-music-error').textContent = '';
    // Der erste Link wird gleich aktiv und spielt; weitere warten, bis man sie antippt.
    if (!st.musicActive) activateTrack(track.id);
    else toast('Link gespeichert – antippen zum Abspielen');
  });
}

function svgIcon(path) {
  const ns = 'http://www.w3.org/2000/svg';
  const el = document.createElementNS(ns, 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', path);
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '2');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  el.append(p);
  return el;
}

/** Chip list on the settings page: switch on/off, delete own chips. */
function renderChipEditor() {
  const list = $('#set-chips');
  const chips = chipStore.all();
  const activeCount = chips.filter((c) => c.active !== false).length;
  list.replaceChildren(...chips.map((chip) => {
    const label = chipStore.chipLabel(chip.value);
    const on = chip.active !== false;
    const toggle = h('input', {
      type: 'checkbox', role: 'switch', class: 'switch', 'aria-label': `Jeton ${label} aktiv`,
      title: on && activeCount === 1 ? 'Mindestens ein Jeton muss aktiv bleiben' : (on ? 'Aktiv – erscheint in Play' : 'Inaktiv – erscheint nicht in Play'),
    });
    toggle.checked = on;
    toggle.addEventListener('change', () => {
      const error = chipStore.setActive(chip.value, toggle.checked);
      $('#set-chip-error').textContent = error ?? '';
      if (error) toggle.checked = !toggle.checked;
    });
    return h('li', { class: on ? '' : 'inactive' },
      chipDot(chip),
      h('span', { class: 'chip-editor-value' }, label),
      h('small', { class: 'chip-editor-kind' }, chip.builtin ? 'Standard' : 'eigener'),
      h('label', { class: 'switch-label' }, toggle, h('span', {}, on ? 'aktiv' : 'inaktiv')),
      chip.builtin
        ? h('span', { class: 'chip-editor-spacer', 'aria-hidden': 'true' })
        : h('button', {
          type: 'button', class: 'icon-btn small danger', 'aria-label': `Jeton ${label} löschen`, title: `Jeton ${label} löschen`,
          onclick: () => {
            chipStore.remove(chip.value);
            $('#set-chip-error').textContent = '';
            toast(`Jeton ${label} gelöscht`);
          },
        }, svgIcon(TRASH_ICON)));
  }));
}

function bindChipEditor() {
  renderChipEditor();
  chipStore.subscribe(renderChipEditor);
  $('#set-chip-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#set-chip-value');
    const value = Number(String(input.value).replace(',', '.'));
    const error = chipStore.add(value);
    $('#set-chip-error').textContent = error ?? '';
    if (error) return;
    input.value = '';
    toast(`Jeton ${chipStore.chipLabel(value)} hinzugefügt`);
  });
}

export function initSettings() {
  const s = settings.get();
  $('#set-music-video').checked = s.musicShowVideo;
  $('#set-debug-enabled').checked = s.debugEnabled;
  $('#set-debug-enabled').addEventListener('change', (e) => {
    settings.set({ debugEnabled: e.target.checked });
    toast(e.target.checked ? 'Debug-Funktionen eingeblendet' : 'Debug-Funktionen ausgeblendet');
  });
  $('#set-music-resume').checked = s.musicResume;
  bindAudioControls();

  music.initMusic();
  music.subscribe(renderMusic);
  bindTracks();

  $('#set-music-toggle').addEventListener('click', () => music.toggle());
  $('#music-toggle').addEventListener('click', () => music.toggle());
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

  $('#set-sound-win').addEventListener('click', () => {
    sound.unlock();
    sound.playWin();
  });
  $('#set-sound-loss').addEventListener('click', () => {
    sound.unlock();
    sound.playLoss();
  });
  $('#set-sound-place').addEventListener('click', () => {
    sound.unlock();
    sound.playPlace();
  });
  $('#set-sound-remove').addEventListener('click', () => {
    sound.unlock();
    sound.playRemove();
  });
  for (const [id, play] of [['set-sound-start', sound.playStart], ['set-sound-abort', sound.playAbort], ['set-sound-done', sound.playDone]]) {
    $(`#${id}`).addEventListener('click', () => {
      sound.unlock();
      play();
    });
  }
  bindChipEditor();
  updateDock();
}
