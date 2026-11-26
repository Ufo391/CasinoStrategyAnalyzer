// Settings tab: background music (YouTube), sound effects, info about stored data.
import { $, $$, h, toast } from './dom.js';
import * as settings from './settings-store.js';
import * as music from './music.js';
import * as sound from './sound.js';
import * as chipStore from './chip-store.js';
import { chipDot } from './chip-picker.js';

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
      title: on && activeCount === 1 ? 'Mindestens ein Jeton muss aktiv bleiben' : (on ? 'Aktiv – erscheint im manuellen Modus' : 'Inaktiv – erscheint nicht im manuellen Modus'),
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
  $('#set-music-url').value = s.musicUrl;
  $('#set-music-video').checked = s.musicShowVideo;
  $('#set-music-resume').checked = s.musicResume;
  bindAudioControls();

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
  bindChipEditor();
  updateDock();
}
