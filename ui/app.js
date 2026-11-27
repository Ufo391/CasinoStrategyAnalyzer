// Entry point: tab navigation and start of all modes.
import * as store from './strategies.js';
import { initSimulation, selectStrategy } from './simulation.js';
import { initManual } from './manual.js';
import { initEditor, openStrategy } from './editor.js';
import { initSettings } from './settings.js';
import { initOptimizer } from './optimizer.js';
import { toast } from './dom.js';

export const APP_VERSION = '0.4.0';
const TABS = ['simulation', 'optimierung', 'manuell', 'strategien', 'einstellungen', 'hilfe'];

function currentTab() {
  const name = location.hash.replace('#', '');
  return TABS.includes(name) ? name : 'simulation';
}

function showTab(name) {
  for (const tab of TABS) {
    document.getElementById(`tab-${tab}`).hidden = tab !== name;
  }
  for (const link of document.querySelectorAll('a[data-tab]')) {
    if (link.dataset.tab === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function goTo(name) {
  if (location.hash !== `#${name}`) location.hash = name;
  else showTab(name);
  window.scrollTo({ top: 0 });
}

async function main() {
  document.getElementById('app-version').textContent = `v${APP_VERSION}`;
  showTab(currentTab());
  window.addEventListener('hashchange', () => showTab(currentTab()));

  try {
    initSettings();
  } catch (err) {
    console.error(err);
    toast(`Einstellungen: ${err.message}`, 'error');
  }

  try {
    initManual();
  } catch (err) {
    console.error(err);
    toast(`Manueller Modus: ${err.message}`, 'error');
  }

  try {
    await store.init();
  } catch (err) {
    console.error(err);
    toast(`Strategien konnten nicht geladen werden: ${err.message}`, 'error');
  }

  initSimulation({
    openEditor: (id, line) => {
      goTo('strategien');
      openStrategy(id, line);
    },
  });
  try {
    initOptimizer({ goTo });
  } catch (err) {
    console.error(err);
    toast(`Optimierung: ${err.message}`, 'error');
  }
  initEditor({
    useInSimulation: (id) => {
      selectStrategy(id);
      goTo('simulation');
      toast('Strategie für die Simulation ausgewählt');
    },
  });
}

main();
