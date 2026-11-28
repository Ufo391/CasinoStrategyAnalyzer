// Fortschritt einer Berechnung als Färbung der Navigationsbeschriftung („Simulator“, „Optimizer“).
// Die Schrift füllt sich von links nach rechts gold, so ist der Stand auch aus anderen Bereichen
// sichtbar (z. B. beim manuellen Spielen). Nach dem Abschluss leuchtet sie kurz ganz gold auf.

const DONE_MS = 2600;
const timers = new Map();

function parts(tab) {
  const link = document.querySelector(`.tabs a[data-tab="${tab}"]`);
  return { link, label: link?.querySelector('.nav-label') ?? null };
}

/** Setzt den Fortschritt (0 bis 1) eines Bereichs. */
export function setNavProgress(tab, fraction) {
  const { link, label } = parts(tab);
  if (!label) return;
  clearTimeout(timers.get(tab));
  const pct = Math.max(0, Math.min(1, Number(fraction) || 0)) * 100;
  label.classList.remove('done');
  label.classList.add('progressing');
  label.style.setProperty('--p', `${pct.toFixed(1)}%`);
  link.title = `${label.textContent} läuft: ${Math.floor(pct)} %`;
}

/** Beendet die Anzeige: bei Erfolg kurz ganz gold, sonst sofort zurück auf normal. */
export function finishNavProgress(tab, { ok = true } = {}) {
  const { link, label } = parts(tab);
  if (!label) return;
  clearTimeout(timers.get(tab));
  label.classList.remove('progressing');
  label.style.removeProperty('--p');
  link.removeAttribute('title');
  if (!ok) {
    label.classList.remove('done');
    return;
  }
  label.classList.add('done');
  link.title = `${label.textContent}: fertig`;
  timers.set(tab, setTimeout(() => {
    label.classList.remove('done');
    link.removeAttribute('title');
  }, DONE_MS));
}
