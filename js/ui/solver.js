// « Résoudre » ouvre, à droite du cube, le choix de la méthode (FrugalCube, mon réseau de neurones, ou l'algorithme
// de Kociemba) avec les chiffres de leurs dernières résolutions, côte à côte ; « Confirmer » lance la résolution et le
// panneau garde ses chiffres jusqu'à ce qu'on touche au cube ou qu'on mélange. Sur un écran étroit, il s'ouvre en
// bas, par-dessus les commandes, et se ferme à la confirmation pour laisser voir la résolution.
import { S, $, stored, store } from '../state.js';
import { getLang, t } from '../i18n.js';
import { activeSolver, busy, chooseSolver, closeSolver, prepareSolver, solve } from '../cube/play.js';
import { placeCubeUi } from './controls.js';

const panel = $('#solver');
const stats = $('#solver-stats');
const confirmButton = $('#solver-confirm');
const compact = window.matchMedia('(max-width: 1199px)');
const inputs = [...panel.querySelectorAll('input[name="solver"]')];
const METHODS = ['neural', 'kociemba'];

// La première fois que « Résoudre » propose FrugalCube, une étiquette au-dessus du panneau renvoie à sa fiche dans
// Projets ; elle part avec le panneau et ne revient plus
const hint = $('#solver-hint');
let hintSeen = Boolean(stored('solverHint'));
let hinting = false;

// 380 ms, 1,2 s
function duration(ms) {
  const number = new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1 });
  return ms < 1000 ? `${Math.round(ms)} ms` : `${number.format(ms / 1000)} s`;
}

function renderStats(ui) {
  const solves = METHODS.map((m) => S.solves[m]);
  if (!solves.some(Boolean)) {
    stats.innerHTML = '';
    return;
  }
  const row = (label, value) =>
    `<tr><th scope="row">${label}</th>${solves.map((s) => `<td>${s ? value(s) : '–'}</td>`).join('')}</tr>`;
  stats.innerHTML = `
    <p class="solver-sub">${ui.stats}</p>
    <table>
      <thead><tr><td></td>${METHODS.map((m) => `<th scope="col">${ui.columns[m]}</th>`).join('')}</tr></thead>
      <tbody>
        ${row(ui.moves, (s) => s.moves)}
        ${row(ui.quarters, (s) => s.quarters)}
        ${row(ui.time, (s) => duration(s.ms))}
      </tbody>
    </table>`;
}

export function renderSolver() {
  const ui = t().solver;
  const method = activeSolver();
  const choosing = S.solverPanel === 'choose';
  $('#solver-title').textContent = ui.title;
  inputs.forEach((input) => {
    const m = input.value;
    const off = m === 'neural' && Boolean(S.neuralReason);
    input.checked = m === method;
    input.disabled = off || !choosing; // une fois confirmé, le choix ne bouge plus
    input.parentElement.classList.toggle('off', off);
    input.parentElement.querySelector('.solver-name').textContent = ui[m];
  });
  // le réseau indisponible : pourquoi, en une ligne (visible aussi au doigt, sans survol)
  $('#solver .solver-why').textContent = S.neuralReason ? ui.off[S.neuralReason] : '';
  confirmButton.hidden = !choosing;
  if (!S.solverPanel) hinting = false;
  hint.hidden = !hinting;
  hint.textContent = ui.hint;
  renderStats(ui);
}

// « Résoudre » : le panneau s'ouvre sur le choix, s'il y a quelque chose à résoudre
export function openSolver() {
  if (busy() || !S.moves.length) return;
  S.solverPanel = 'choose';
  if (!hintSeen && !S.neuralReason) {
    hinting = hintSeen = true;
    store('solverHint', '1');
  }
  prepareSolver();
  renderSolver();
  placeCubeUi();
  confirmButton.focus({ preventScroll: true });
}

function confirm() {
  if (compact.matches) closeSolver();
  else S.solverPanel = 'result';
  renderSolver();
  solve();
}

export function setupSolver() {
  inputs.forEach((input) => input.addEventListener('change', () => chooseSolver(input.value)));
  confirmButton.addEventListener('click', confirm);
  $('#solver-close').addEventListener('click', () => {
    closeSolver();
    $('#solve').focus({ preventScroll: true });
  });
  renderSolver();
}
