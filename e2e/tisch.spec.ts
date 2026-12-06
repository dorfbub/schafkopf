import { expect, test } from '@playwright/test';
import {
  E2E_QUERY,
  collectErrors,
  hostOpens,
  newTisch,
  openStart,
  playUntilCardOnTable,
  playUntilKontra,
  playUntilResult,
  seatedLobby,
  startGame,
} from './helpers';

test('Startseite und Tisch laufen ohne Konsolenfehler', async ({ context }) => {
  const table = await newTisch(context);
  const errors = [...collectErrors(table.host), ...collectErrors(table.guest)];
  await openStart(table.host);
  await seatedLobby(table);
  await startGame(table);
  expect(errors).toEqual([]);
});

test('Ein ganzes Spiel: beide sehen dasselbe Ergebnis und dieselben Kontostände', async ({
  context,
}) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  await startGame(table);
  const { host, guest } = await playUntilResult(table);
  expect(host.title).toMatch(/gewonnen|verloren/);
  expect(guest).toEqual(host);
  // Vier Plätze plus Kopfzeile; die Kontostände summieren sich zu null.
  expect(host.rows).toHaveLength(5);

  // Der Gast sieht nach dem Spiel, wie gespielt wurde: acht Stiche mit je vier Karten.
  await table.guest.getByText('So wurde gespielt').click();
  const tricks = table.guest.getByRole('listitem', { name: /^Stich \d: .* sticht, \d+ Augen$/ });
  await expect(tricks).toHaveCount(8);
  await expect(tricks.first().getByRole('img')).toHaveCount(4);
});

test('Der Gastgeber lädt mitten im Spiel neu und es geht weiter', async ({ context }) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  await startGame(table);
  await playUntilCardOnTable(table);
  await table.host.reload();
  await expect(table.host.getByRole('group', { name: 'Deine Karten' })).toBeVisible();
  await expect(table.guest.getByRole('group', { name: 'Deine Karten' })).toBeVisible();
  const { host, guest } = await playUntilResult(table);
  expect(guest).toEqual(host);
});

test('Schließt der Gast den Tab, übernimmt nach der Frist ein Bot', async ({ context }) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  await startGame(table);
  await table.guest.close();
  await expect(table.host.getByRole('group', { name: /^Sepp.*getrennt/ })).toBeVisible();
  await expect(table.host.getByRole('group', { name: /^Sepp.*Bot vertritt/ })).toBeVisible();
  // Der Bot spielt für Sepp mit: Der Gastgeber allein bringt das Spiel zu Ende.
  const { host } = await playUntilResult(table, [table.host]);
  expect(host.title).toMatch(/gewonnen|verloren/);
});

test('Lobby: Platz wechseln und Regel ändern sieht der Gast', async ({ context }) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  const toutRow = table.guest.locator('dt', { hasText: 'Tout erlaubt' }).locator('+ dd');
  await expect(toutRow).toHaveText('ja');
  await table.host.getByRole('checkbox', { name: 'Tout erlaubt' }).uncheck();
  await expect(toutRow).toHaveText('nein');

  // Platz wechseln: Der Gastgeber setzt den Gast um; die freien Plätze des Gastes ändern sich.
  const free = table.guest.getByRole('button', { name: /ist frei – hier sitzen/ });
  const before = await free.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  await table.host
    .getByRole('button', { name: /Sepp einen Platz im Uhrzeigersinn weiter/ })
    .click();
  await expect
    .poll(async () => free.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))))
    .not.toEqual(before);
});

test('Hausregel: Eisenbahner einschalten, der Gast sieht ihn, das Spiel läuft', async ({
  context,
}) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  const kinds = table.guest.locator('dt', { hasText: 'Spielarten' }).locator('+ dd');
  await expect(kinds).not.toContainText('Eisenbahner');
  await table.host.getByRole('checkbox', { name: 'Eisenbahner' }).check();
  await expect(kinds).toContainText('Eisenbahner');
  await startGame(table);
  const { host } = await playUntilResult(table);
  expect(host.title).toMatch(/gewonnen|verloren/);
});

test('Spielstärke: der Gastgeber wählt „Stark“, der Gast sieht es, das Spiel läuft', async ({
  context,
}) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  const strength = table.guest.locator('dt', { hasText: 'Spielstärke der Bots' }).locator('+ dd');
  await expect(strength).toHaveText('Normal');
  await table.host.getByRole('radio', { name: 'Stark' }).check();
  await expect(strength).toHaveText('Stark');
  await startGame(table);
  const { host } = await playUntilResult(table);
  expect(host.title).toMatch(/gewonnen|verloren/);
});

test('Hausregel: arabische Hochzeit einschalten, der Gast sieht sie, das Spiel läuft', async ({
  context,
}) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  const kinds = table.guest.locator('dt', { hasText: 'Spielarten' }).locator('+ dd');
  await expect(kinds).not.toContainText('Arabische Hochzeit');
  await table.host.getByRole('checkbox', { name: 'Arabische Hochzeit' }).check();
  await expect(kinds).toContainText('Arabische Hochzeit');
  await startGame(table);
  const { host } = await playUntilResult(table);
  expect(host.title).toMatch(/gewonnen|verloren/);
});

test('Kontra: der Gastgeber schaltet es ein, ein Gegenspieler sagt es, beide sehen es', async ({
  context,
}) => {
  const table = await newTisch(context);
  await seatedLobby(table);
  const kontraRow = table.guest.locator('dt', { hasText: 'Kontra und Re' }).locator('+ dd');
  await expect(kontraRow).toHaveText('nein');
  await table.host.getByRole('checkbox', { name: 'Kontra und Re' }).check();
  await expect(kontraRow).toHaveText('ja · bis zur ersten Karte · mit Re');
  await startGame(table);

  const doubler = await playUntilKontra(table);
  // Beide sehen die Marke in der Leiste; der Knopf ist weg.
  for (const page of [table.host, table.guest]) {
    await expect(page.locator('.tisch-leiste').getByText('Kontra', { exact: true })).toBeVisible();
  }
  await expect(doubler.getByRole('button', { name: /^Kontra geben/ })).toHaveCount(0);

  const { host, guest } = await playUntilResult(table);
  expect(guest).toEqual(host);
  const name = doubler === table.host ? 'Hanni' : 'Sepp';
  for (const page of [table.host, table.guest]) {
    await expect(
      page.getByRole('dialog').getByText(`${name} sagt Kontra – Spielwert ×2`),
    ).toBeVisible();
  }
});

test('Tisch-Code: Eingabe in Großbuchstaben mit Bindestrichen klappt, alter Link zeigt eine Meldung', async ({
  context,
}) => {
  const table = await newTisch(context);
  const link = await hostOpens(table.host, 'Hanni');
  const code = link.split('#tisch=')[1]!;
  expect(code).toMatch(/^[a-z2-9]{10}$/);
  await expect(table.host.locator('.code--large')).toContainText(
    `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`,
  );

  await openStart(table.guest);
  await table.guest.getByLabel('Dein Name').fill('Sepp');
  await table.guest
    .getByLabel('Tisch-Code')
    .fill(` ${code.slice(0, 4).toUpperCase()}-${code.slice(4, 8)} ${code.slice(8)} `);
  await table.guest.getByRole('button', { name: 'Beitreten' }).click();
  await expect(table.guest.getByRole('heading', { name: /^Tisch / })).toBeVisible();

  const old = await context.newPage();
  await old.goto(`/?${E2E_QUERY}#tisch=k7m2xp`);
  await expect(old.getByRole('alert')).toContainText('veraltet');
});
