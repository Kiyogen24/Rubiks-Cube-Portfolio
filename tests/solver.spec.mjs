// Les deux solveurs du bouton « Résoudre » : mon réseau de neurones, et Kociemba (cubejs) quand il manque. En local,
// ces tests utilisent la carte graphique (--use-angle=swiftshader, dans la configuration, cache WebGPU) ; en CI, sans
// carte graphique, le réseau tourne sur le processeur (voir aussi solver-cpu.spec.mjs).
import { test, expect } from '@playwright/test';
import { cubeAtHome, open, play, shuffle, toCube } from './helpers.mjs';

if (!process.env.CI) test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

// En jeu : mélanger (ce qui ferme le panneau des méthodes), puis « Résoudre », qui l'ouvre ; on peut y choisir la
// méthode avant de confirmer. La première fois seulement (first), une étiquette renvoie à FrugalCube dans Projets.
// Retourne les messages de la console
async function shuffleAndSolve(page, { method, first = false } = {}) {
  const logs = [];
  page.on('console', (m) => logs.push(m.text()));
  await shuffle(page);
  await expect(page.locator('#solver')).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#solver-hint')).toBeHidden();
  expect(await cubeAtHome(page)).toBe(false);

  await page.click('#solve');
  await expect(page.locator('#solver')).toHaveClass(/\bon\b/);
  if (first) await expect(page.locator('#solver-hint')).toHaveText('À découvrir dans Projets');
  else await expect(page.locator('#solver-hint')).toBeHidden();
  if (method) await page.click(`#solver .solver-method:has(input[value="${method}"])`);
  await page.click('#solver-confirm');
  await expect(page.locator('#status')).toHaveText('Résolution…');
  await page.waitForFunction(() => !window.__play.busy() && !window.__S.moves.length, null, { timeout: 40_000 });
  // coins et arêtes exactement à leur place ; un centre peut rester tourné sur lui-même, comme le logo d'un vrai cube
  expect(await page.evaluate(() => window.__play.isSolved())).toBe(true);
  const placed = await page.evaluate(() =>
    window.__scene.cubies.every((c) => {
      const { x, y, z } = c.userData.grid;
      const center = [x, y, z].filter((v) => v !== 0).length < 2;
      return c.position.distanceTo(c.userData.home) < 1e-3 && (center || Math.abs(Math.abs(c.quaternion.w) - 1) < 1e-6);
    }),
  );
  expect(placed).toBe(true);
  return logs;
}

// Le panneau des méthodes : la colonne d'une méthode, dans le tableau des dernières résolutions
const column = (page, n) => page.locator(`#solver-stats tbody td:nth-child(${n + 1})`);

test('mélanger puis résoudre avec Kociemba quand mon réseau de neurones manque', async ({ page }) => {
  await page.route('**/neural-solver.bin', (route) => route.abort());
  await play(page);
  await expect(page.locator('#solver')).not.toHaveClass(/\bon\b/);
  const logs = await shuffleAndSolve(page, { first: true });
  expect(logs.some((l) => l.includes('solution kociemba'))).toBe(true);
  await expect(page.locator('#status')).toHaveText(/^Résolu par l’algorithme de Kociemba en \d+ coups$/);
  // le réseau est marqué indisponible ; seule la colonne de Kociemba a ses chiffres
  await expect(page.locator('#solver input[value="neural"]')).toBeDisabled();
  await expect(page.locator('#solver .solver-why')).toHaveText(/^Indisponible : /);
  await expect(page.locator('#solver input[value="kociemba"]')).toBeChecked();
  await expect(column(page, 1)).toHaveText(['–', '–', '–']);
  await expect(column(page, 2)).toHaveText([/^\d+$/, /^\d+$/, /^[\d,.]+ m?s$/]);
});

test('mon réseau de neurones résout le cube, puis Kociemba sur demande', async ({ page }) => {
  await play(page);
  await expect(page.locator('#solver input[value="neural"]')).toBeChecked();
  let logs = await shuffleAndSolve(page, { first: true });
  expect(logs.some((l) => l.includes('solution neural'))).toBe(true);
  // le message dit qui l'a résolu, et reste affiché ; le panneau donne ses chiffres
  await expect(page.locator('#status')).toHaveText(/^Résolu par FrugalCube en \d+ coups$/);
  await expect(column(page, 1)).toHaveText([/^\d+$/, /^\d+$/, /^[\d,.]+ m?s$/]);

  // le panneau reste avec ses chiffres, et le choix confirmé ne bouge plus
  await expect(page.locator('#solver')).toHaveClass(/\bon\b/);
  await expect(page.locator('#solver input[value="kociemba"]')).toBeDisabled();

  // au mélange suivant, il se ferme ; on choisit Kociemba avant de confirmer : les deux colonnes se remplissent
  logs = await shuffleAndSolve(page, { method: 'kociemba' });
  expect(logs.some((l) => l.includes('solution kociemba'))).toBe(true);
  await expect(page.locator('#status')).toHaveText(/^Résolu par l’algorithme de Kociemba en \d+ coups$/);
  await expect(column(page, 2)).toHaveText([/^\d+$/, /^\d+$/, /^[\d,.]+ m?s$/]);

  // l'étiquette ne revient pas non plus après un rechargement
  await open(page);
  await toCube(page);
  await page.click('#play');
  await shuffle(page);
  await page.click('#solve');
  await expect(page.locator('#solver')).toHaveClass(/\bon\b/);
  await expect(page.locator('#solver-hint')).toBeHidden();
});
