import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

async function checkFaceDownPeeking(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://www.kavispires.com/**', (route) =>
      route.fulfill({ status: 404, body: 'Unavailable artwork' }),
    );
    await page.goto(baseUrl);
    const fixtures = await page.evaluate(async () => {
      const { emptyState } = await import('/games/cast-toons/src/engine/deckBuilder.ts');
      const { cellAt } = await import('/games/cast-toons/src/engine/helpers.ts');
      const { resolvePlacement } = await import('/games/cast-toons/src/engine/abilityRegistry.ts');
      const card = (cardId, instanceId, faceUp = true) => ({
        cardId,
        instanceId,
        faceUp,
        placedOrder: 1,
      });
      const automatic = emptyState();
      automatic.phase = 'FLIP';
      cellAt(automatic, 0, 0).stack.push(card('s3_bat', 'peek-bat', false));
      automatic.playerDeck = [
        's1_caterpillar',
        's1_caterpillar',
        's1_skunk',
        's1_dragonfly',
        's1_bee',
        's1_snail',
        's3_ferret',
        's3_ferret',
        's3_ferret',
        's3_hamster',
      ].map((id, index) => card(id, `peek-deck-${index}`, false));
      const choice = emptyState();
      choice.phase = 'FLIP';
      cellAt(choice, 0, 0).stack.push(card('s3_bat', 'peek-bat', false), card('s1_bee', 'peek-bee', false));
      const squirrel = card('s3_squirrel', 'peek-squirrel');
      cellAt(choice, 0, 1).stack.push(squirrel);
      resolvePlacement(choice, squirrel);
      const dismiss = emptyState();
      dismiss.phase = 'MARKET';
      dismiss.actionsRemaining = 2;
      dismiss.spendingFame = 5;
      cellAt(dismiss, 0, 0).stack.push(card('s3_bat', 'peek-bat', false), card('s1_bee', 'peek-bee'));
      cellAt(dismiss, 0, 1).stack.push(card('s1_snail', 'peek-snail'));
      dismiss.playerDeck = [card('s1_skunk', 'peek-skunk', false)];
      return { automatic, choice, dismiss };
    });
    let fixture = fixtures.automatic;
    await page.route('**/src/store/useGameStore.ts*', async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      const initializer = 'state: emptyState(),';
      assert(source.includes(initializer), 'The peek fixture must replace the actual store initializer.');
      await route.fulfill({
        response,
        body: source.replace(initializer, `state: ${JSON.stringify(fixture)},`),
      });
    });
    await page.reload();
    assert.equal(await page.locator('.piles .peek-button').count(), 0, 'Undealt piles must remain hidden.');
    await page.locator('.player-grid .peek-button').click();
    let dialog = page.getByRole('dialog', { name: 'Bat', exact: true });
    await dialog.waitFor();
    assert.match(await dialog.textContent(), /Peeking does not wake/);
    const count = await page.locator('.player-grid .toon-card').count();
    const phase = await page.locator('.phase-name h2').textContent();
    const fame = await page.locator('.fame-meter b').textContent();
    await page.waitForTimeout(1100);
    assert.equal(
      await page.locator('.player-grid .toon-card').count(),
      count,
      'Peeking must pause automatic play.',
    );
    assert.equal(await page.locator('.phase-name h2').textContent(), phase);
    assert.equal(await page.locator('.fame-meter b').textContent(), fame);
    assert.equal(await page.locator('.player-grid .card-flipper[aria-label="Face-down card"]').count(), 1);
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
    await page.locator('.player-grid .card-flipper[aria-label="Face-down card"]').click();
    await dialog.waitFor();
    await dialog.getByRole('button', { name: 'Close dialog' }).click();

    fixture = fixtures.choice;
    await page.reload();
    const choiceDialog = page.getByRole('dialog', { name: /Squirrel: wake/ });
    await choiceDialog.locator('.choice-cards .card-flipper').first().click();
    await choiceDialog.locator('.peek-button').first().click();
    dialog = page.getByRole('dialog', { name: 'Bat', exact: true });
    await dialog.waitFor();
    assert.equal(await page.locator('dialog[open]').count(), 1);
    assert.equal(await page.locator('.player-grid .card-flipper[aria-label="Face-down card"]').count(), 2);
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
    await choiceDialog.waitFor();
    assert.equal(await choiceDialog.locator('.card-flipper[aria-pressed="true"]').count(), 1);
    assert.equal(
      await choiceDialog.getByRole('button', { name: 'Confirm (1)', exact: true }).isEnabled(),
      true,
    );

    fixture = fixtures.dismiss;
    await page.reload();
    await page.getByRole('button', { name: 'Dismiss from stack', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Dismiss from stack', exact: true })
      .locator('.peek-button')
      .click();
    dialog = page.getByRole('dialog', { name: 'Bat', exact: true });
    await dialog.waitFor();
    assert.equal(await page.locator('dialog[open]').count(), 1);
    assert.equal(await page.locator('.actions-counter b').textContent(), '2');
    assert.equal(await page.locator('.fame-meter b').textContent(), '5');
    assert.equal(await page.locator('.player-grid .card-flipper[aria-label="Face-down card"]').count(), 1);
    fixture = { ...fixtures.dismiss, phase: 'GAME_OVER', result: 'defeat', currentFame: 5 };
    await page.reload();
    const results = page.getByRole('dialog', { name: /wrap/ });
    await results.getByRole('button', { name: 'Review studio', exact: true }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
      'Studio review must fit a mobile viewport.',
    );
    await page.locator('.player-grid .peek-button').click();
    await dialog.waitFor();
    assert.equal(await page.locator('dialog[open]').count(), 1);
    assert.equal(await page.locator('.fame-meter b').textContent(), '5');
    assert.equal(await page.locator('.player-grid .card-flipper[aria-label="Face-down card"]').count(), 1);
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
    await page.getByRole('button', { name: 'Show results', exact: true }).click();
    await results.waitFor();
    await results.getByRole('button', { name: 'Close dialog' }).click();
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.deepEqual(errors, []);
    process.stdout.write(
      'Face-down peek checks passed: paused play, unchanged cards, preserved target choices, stacks, hidden piles, and final studio review.\n',
    );
  } finally {
    await page.close();
  }
}

const port = 4175;
const baseUrl = process.env.TEST_BASE_URL ?? `http://127.0.0.1:${port}/games/cast-toons/`;
const server = process.env.TEST_BASE_URL
  ? null
  : spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
let serverOutput = '';
server?.stdout.on('data', (data) => {
  serverOutput += data;
});
server?.stderr.on('data', (data) => {
  serverOutput += data;
});
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server && server.exitCode !== null) throw new Error(`Vite failed: ${serverOutput}`);
    try {
      ready = (await fetch(baseUrl)).ok;
    } catch {
      ready = false;
    }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert(ready, `Vite did not become ready: ${serverOutput}`);
  browser = await chromium.launch();
  await checkFaceDownPeeking(browser, baseUrl);
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window.crypto, 'getRandomValues', {
      value: (array) => {
        array.fill(window.testSeed ?? 42);
        return array;
      },
    });
  });
  let artworkAvailable = true;
  await page.route('https://www.kavispires.com/**', (route) =>
    route.fulfill(
      artworkAvailable && route.request().url().endsWith('.jpg')
        ? {
            status: 200,
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><path fill="gold" d="M0 0h2v2H0z"/></svg>',
          }
        : { status: 404, body: 'Not found' },
    ),
  );
  await page.goto(baseUrl);
  assert.equal(await page.title(), 'Cast Toons · Replayground');
  assert.match(await page.locator('.brand').textContent(), /CAST TOONS/);
  const catalog = JSON.parse(
    await readFile(new URL('../src/data/cards.json', import.meta.url), 'utf8'),
  ).cards;
  await page.getByRole('button', { name: 'Browse all cards' }).click();
  const catalogDialog = page.getByRole('dialog', { name: 'All cards', exact: true });
  await catalogDialog.waitFor();
  const configuredArtwork = catalogDialog.locator('img[src*="/zt/"]').first();
  assert.match(await configuredArtwork.getAttribute('src'), /\.jpg$/);
  await configuredArtwork.evaluate((image) =>
    image.complete ? Promise.resolve() : new Promise((resolve) => image.addEventListener('load', resolve)),
  );
  assert(await configuredArtwork.evaluate((image) => image.naturalWidth > 0));
  assert.equal(
    await configuredArtwork.locator('..').locator('.portrait-ring').count(),
    0,
    'Configured artwork should replace the emoji when its image loads.',
  );
  const imageCard = configuredArtwork.locator('xpath=ancestor::span[contains(@class, "card-front")]');
  const incorrectCaptionColors = await catalogDialog.locator('.toon-card').evaluateAll((cards) =>
    cards.flatMap((card) => {
      const starter = [...card.classList].some((name) => name.startsWith('starter-pack-'));
      const brightness = (color) =>
        color
          .match(/\d+/g)
          .slice(0, 3)
          .reduce((total, value) => total + Number(value), 0) / 3;
      const incorrect = ['.portrait-caption', '.rank', '.copy-count'].some((selector) => {
        const style = getComputedStyle(card.querySelector(selector));
        return starter
          ? brightness(style.color) >= brightness(style.backgroundColor)
          : brightness(style.color) <= brightness(style.backgroundColor);
      });
      return incorrect ? [card.querySelector('.portrait-caption strong').textContent] : [];
    }),
  );
  assert.deepEqual(
    incorrectCaptionColors,
    [],
    'Starter names, ranks, and counts should be dark on light backgrounds; other cards should be the opposite.',
  );
  assert(
    await imageCard.evaluate((card) => {
      const image = card.querySelector('.card-background').getBoundingClientRect();
      const rules = card.querySelector('.card-rules').getBoundingClientRect();
      const caption = getComputedStyle(card.querySelector('.portrait-caption'));
      return image.bottom <= rules.top + 1 && caption.backgroundColor !== 'rgba(0, 0, 0, 0)';
    }),
    'Portraits should stop above the rules, with a contrasting banner behind the name.',
  );
  for (const width of [100, 148]) {
    const clippedNames = await catalogDialog.locator('.catalog-card').evaluateAll(
      (cards, width) =>
        cards.flatMap((card) => {
          card.style.setProperty('--card-width', `${width}px`);
          card.style.setProperty('--card-height', `${width * 1.5}px`);
          const name = card.querySelector('.portrait-caption strong');
          const clipped = name.scrollWidth > name.clientWidth + 1;
          card.style.removeProperty('--card-width');
          card.style.removeProperty('--card-height');
          return clipped ? [name.textContent] : [];
        }),
      width,
    );
    assert.deepEqual(clippedNames, [], `Every card name should fit its banner at ${width}px.`);
  }
  // The rest of the smoke test exercises unavailable-artwork fallback.
  artworkAvailable = false;
  await page.reload();
  await page.getByRole('button', { name: 'Browse all cards' }).click();
  await catalogDialog.waitFor();
  assert.match(await catalogDialog.locator('.card-back strong').first().textContent(), /CAST\s*TOONS/);
  assert.deepEqual(
    (await catalogDialog.locator('.catalog-card h3').allTextContents()).sort(),
    catalog.map((card) => card.name).sort(),
    'The home catalog should include every toon, starting card, and Button card.',
  );
  await page.getByLabel('Card deck', { exact: true }).selectOption('season-1');
  assert.equal(await catalogDialog.locator('.catalog-card').count(), 25);
  for (const name of ['Cat', 'Lion', 'Deer', 'Pig']) {
    await page.getByLabel('Search cards', { exact: true }).fill(name);
    assert.deepEqual(await catalogDialog.locator('.catalog-card h3').allTextContents(), [name]);
    const details = await catalogDialog.locator('.catalog-details').textContent();
    assert(details.includes(catalog.find((card) => card.name === name).abilityText));
    assert.equal(await catalogDialog.getByText('Multiplayer only', { exact: true }).count(), 0);
  }
  await page.getByLabel('Search cards', { exact: true }).fill('Tiger');
  assert.match(
    await catalogDialog.locator('.catalog-meta').filter({ hasText: /^Rank/ }).textContent(),
    /Rank 22 · 1 copies/,
  );
  await page.getByLabel('Search cards', { exact: true }).fill('');
  await page.getByLabel('Card deck', { exact: true }).selectOption('season-2');
  assert.equal(await catalogDialog.locator('.catalog-card').count(), 25);
  for (const name of ['Mole', 'Hen', 'Starfish', 'Clownfish', 'Fox', 'Swordfish', 'Rhinoceros', 'Sloth']) {
    await page.getByLabel('Search cards', { exact: true }).fill(name);
    assert.deepEqual(await catalogDialog.locator('.catalog-card h3').allTextContents(), [name]);
    const card = catalog.find((card) => card.name === name);
    const details = await catalogDialog.locator('.catalog-details').textContent();
    assert(details.includes(card.abilityText), `${name} should show its complete rules.`);
    if (card.specialEffectText) assert(details.includes(card.specialEffectText));
  }
  await page.getByLabel('Search cards', { exact: true }).fill('');
  await page.getByLabel('Card deck', { exact: true }).selectOption('pack-1');
  assert.deepEqual(
    (await catalogDialog.locator('.catalog-card h3').allTextContents()).sort(),
    catalog
      .filter((card) => card.starterPack === 1)
      .map((card) => card.name)
      .sort(),
  );
  await page.getByLabel('Search cards', { exact: true }).fill('Skunk');
  await catalogDialog.locator('.catalog-details').getByText('Starting Pack 1', { exact: true }).waitFor();
  await catalogDialog
    .locator('.catalog-details')
    .getByText('IF you made less than 4 fame, make exactly 4 fame this turn', { exact: true })
    .waitFor();
  assert.equal(await catalogDialog.getByText('Multiplayer only', { exact: true }).count(), 0);
  await page.getByLabel('Search cards', { exact: true }).fill('');
  await page.getByLabel('Card deck', { exact: true }).selectOption('season-2');
  assert.equal(
    await catalogDialog.locator('.catalog-card').count(),
    catalog.filter((card) => card.season === 2 && !card.isCameo).length,
  );
  await page.getByLabel('Search cards', { exact: true }).fill('sWoRdFiSh');
  assert.deepEqual(await catalogDialog.locator('.catalog-card h3').allTextContents(), ['Swordfish']);
  assert(
    (await catalogDialog.locator('.catalog-details').textContent()).includes(
      catalog.find((card) => card.name === 'Swordfish').abilityText,
    ),
    'The catalog should show full rules, not the shortened card-front text.',
  );
  await page.getByLabel('Card deck', { exact: true }).selectOption('button');
  await page.getByLabel('Search cards', { exact: true }).fill('');
  assert.equal(await catalogDialog.locator('.catalog-card').count(), 5);
  for (const name of ['Axolotl', 'Platypus', 'Tapir', 'Tasmania Devil']) {
    await page.getByLabel('Search cards', { exact: true }).fill(name);
    assert.deepEqual(await catalogDialog.locator('.catalog-card h3').allTextContents(), [name]);
    await catalogDialog.locator('.catalog-details').getByText('Button card', { exact: true }).waitFor();
  }
  await page.getByLabel('Card deck', { exact: true }).selectOption('cameo');
  await page.getByLabel('Search cards', { exact: true }).fill('');
  assert.deepEqual((await catalogDialog.locator('.catalog-card h3').allTextContents()).sort(), [
    'Dragon',
    'Griffin',
    'Kraken',
    'Phoenix',
    'Unicorn',
  ]);
  await page.getByLabel('Card deck', { exact: true }).selectOption('pack-2');
  await page.getByLabel('Search cards', { exact: true }).fill('Firefly');
  assert.equal(await catalogDialog.getByText('Multiplayer only', { exact: true }).count(), 0);
  await catalogDialog
    .locator('.catalog-details')
    .getByText('IF total scored fame is less than 4, your next Hire costs 1 less fame this turn', {
      exact: true,
    })
    .waitFor();
  await page.getByLabel('Search cards', { exact: true }).fill('no-such-toon');
  await catalogDialog.getByText('No cards match your filters.', { exact: true }).waitFor();
  await page.getByLabel('Search cards', { exact: true }).fill('');
  await page.keyboard.press('Escape');
  await catalogDialog.waitFor({ state: 'hidden' });
  assert(
    await page
      .getByRole('button', { name: 'Browse all cards' })
      .evaluate((button) => button === document.activeElement),
    'Closing the catalog should restore focus to its home-page button.',
  );
  await page.setViewportSize({ width: 360, height: 800 });
  assert.deepEqual(await page.locator('.starter-pack-options strong').allTextContents(), [
    'Pack 1',
    'Pack 2',
    'Pack 3',
    'Pack 4',
    'Pack 5',
  ]);
  assert.deepEqual(
    (await page.locator('.season-options label').allTextContents()).map((label) => label.trim()),
    ['S1', 'S2', 'S3', 'S4', 'S5'],
  );
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const selector of ['.starter-pack-options button', '.season-options label']) {
      assert(
        await page.locator(selector).evaluateAll((controls) => {
          const top = controls[0].getBoundingClientRect().top;
          return controls.every(
            (control) =>
              Math.abs(control.getBoundingClientRect().top - top) < 1 &&
              control.scrollWidth <= control.clientWidth + 1,
          );
        }),
        `${selector} should fit in one row at ${width}px.`,
      );
    }
  }
  const soloRules = page.getByLabel('Solo Rules', { exact: true });
  assert.equal(await soloRules.inputValue(), 'default');
  assert.deepEqual(await soloRules.locator('option').allTextContents(), [
    'Default',
    'Cheap Market',
    'Expensive Market',
  ]);
  for (const [value, description] of [
    ['cheap-market', 'the first two cards'],
    ['expensive-market', 'the two most expensive cards'],
    ['default', 'the first and last cards'],
  ]) {
    await soloRules.selectOption(value);
    assert((await soloRules.locator('xpath=ancestor::fieldset').textContent()).includes(description));
  }
  await page.getByLabel('Button card', { exact: true }).selectOption('random');
  assert.match(await page.locator('.granular summary').textContent(), /55 cards/);
  await page.getByRole('checkbox', { name: 'Season 5', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Season 5', exact: true }).uncheck();
  assert.equal(await page.getByLabel('Button card', { exact: true }).inputValue(), 'random');
  await page.getByLabel('Button card', { exact: true }).selectOption('');
  await page.getByRole('button', { name: 'Browse all cards' }).click();
  await catalogDialog.waitFor();
  await page.getByLabel('Search cards', { exact: true }).fill('Chameleon');
  await page.waitForTimeout(250);
  assert.equal(
    await catalogDialog.evaluate((dialog) => dialog.scrollWidth > dialog.clientWidth + 1),
    false,
    'The card catalog should fit on mobile without horizontal scrolling.',
  );
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.setViewportSize({ width: 1280, height: 1100 });
  assert.equal(await page.locator('.starter-pack-options button').count(), 5);
  assert.match(await page.locator('.starter-summary').textContent(), /2× Caterpillar.*1× Skunk/);
  await page.evaluate(() => {
    window.castingScrollFrames = [];
    const sample = () => {
      for (const element of document.querySelectorAll('.market-section, .market-row')) {
        const style = getComputedStyle(element);
        const horizontal =
          ['auto', 'scroll'].includes(style.overflowX) && element.scrollWidth > element.clientWidth + 1;
        const vertical =
          ['auto', 'scroll'].includes(style.overflowY) && element.scrollHeight > element.clientHeight + 1;
        if ((horizontal || vertical) && window.castingScrollFrames.length < 20)
          window.castingScrollFrames.push({
            className: element.className,
            horizontal,
            vertical,
            width: element.clientWidth,
            contentWidth: element.scrollWidth,
            height: element.clientHeight,
            contentHeight: element.scrollHeight,
          });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByRole('button', { name: 'Pause automatic actions' }).click();
  assert.equal(await page.locator('.player-grid .toon-card').count(), 0);
  await page.getByRole('button', { name: 'Advance one step' }).click();
  assert.equal(await page.locator('.player-grid .toon-card').count(), 1);
  const initialTransform = await page
    .locator('.player-grid .card-flipper')
    .first()
    .evaluate((element) => getComputedStyle(element).transform);
  assert.notEqual(initialTransform, 'none', 'Card reveal should animate a 3D transform.');
  await page.waitForTimeout(900);
  const finalTransform = await page
    .locator('.player-grid .card-flipper')
    .first()
    .evaluate((element) => getComputedStyle(element).transform);
  assert.notEqual(initialTransform, finalTransform, 'Card flip should progress naturally.');
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'Resume automatic actions' }).click();
  await page.getByRole('button', { name: 'End market' }).waitFor();
  await page.getByRole('heading', { name: 'Build your cast' }).waitFor();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.player-grid .toon-card').count(), 6);
  assert((await page.locator('.art-status').count()) > 0);
  const cardLayout = await page
    .locator('.market-slot')
    .first()
    .evaluate((slot) => {
      const art = slot.querySelector('.card-art').getBoundingClientRect();
      const rank = slot.querySelector('.rank').getBoundingClientRect();
      const copies = slot.querySelector('.copy-count').getBoundingClientRect();
      const fame = slot.querySelector('.base-fame').getBoundingClientRect();
      return {
        lowerCorners: rank.bottom > art.top + art.height * 0.75 && copies.right > art.left + art.width * 0.75,
        fameBelowArt: fame.top >= art.bottom,
        circularFame: Math.abs(fame.width - fame.height) < 1,
      };
    });
  assert(
    cardLayout.lowerCorners && cardLayout.fameBelowArt && cardLayout.circularFame,
    'Card metadata should follow the reference layout.',
  );
  const starterColors = await page
    .locator('.player-grid .toon-card')
    .evaluateAll((cards) =>
      cards.map((card) => getComputedStyle(card).getPropertyValue('--card-color').trim()),
    );
  assert(
    starterColors.every((color) => color === '#7b7b7b'),
    'Every starter should have a gray illustration panel.',
  );
  const marketColors = await page
    .locator('.market-row .toon-card')
    .evaluateAll((cards) => [
      ...new Map(
        cards.map((card) => [
          card.querySelector('.portrait-caption strong').textContent,
          getComputedStyle(card).getPropertyValue('--card-color').trim(),
        ]),
      ).values(),
    ]);
  assert.equal(
    new Set(marketColors).size,
    marketColors.length,
    'Different non-starter card types should have different colors.',
  );
  if (process.env.SCREENSHOT_DIR) {
    await mkdir(process.env.SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/desktop.png`, fullPage: true });
  }
  await page.locator('.market-row .card-flipper').first().click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  const firstHire = page.getByRole('button', { name: 'Hire toon' }).filter({ visible: true });
  let hired = false;
  for (let index = 0; index < (await firstHire.count()); index++) {
    if (await firstHire.nth(index).isEnabled()) {
      await firstHire.nth(index).click();
      hired = true;
      break;
    }
  }
  assert(hired, 'Starter fame should allow a market hire.');
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await page.locator('.choice-cards').count()) {
      await page.locator('.choice-cards .card-flipper').first().click();
      await page.getByRole('button', { name: /^Confirm/ }).click();
    }
    if (await page.getByRole('button', { name: 'End market' }).isEnabled()) break;
    await page.waitForTimeout(100);
  }
  await page.getByLabel('Speed', { exact: true }).selectOption('650');
  await page.getByRole('button', { name: 'Pause automatic actions' }).click();
  const studioCount = async () =>
    Number((await page.locator('.player-section .section-title > span').textContent()).match(/^\d+/)[0]);
  const beforeCollection = await studioCount();
  await page.getByRole('button', { name: 'End market' }).click();
  let collectedTogether = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.getByRole('button', { name: 'Advance one step' }).click();
    const count = await studioCount();
    assert(count === beforeCollection || count === 0, 'Studio cleanup must not remove cards one at a time.');
    if (count === 0) {
      collectedTogether = true;
      break;
    }
  }
  assert(collectedTogether, 'Cleanup must collect the studio.');
  await page.waitForTimeout(60);
  const exitingCards = await page
    .locator('.player-grid .toon-card')
    .evaluateAll((cards) => cards.map((card) => Number(getComputedStyle(card).opacity)));
  assert.equal(
    exitingCards.length,
    beforeCollection,
    'Studio cards should animate out rather than disappear immediately.',
  );
  assert(
    exitingCards.every((opacity) => opacity < 1),
    'Every studio card should begin its exit animation together.',
  );
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.player-grid .toon-card').count(), 0);
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'Resume automatic actions' }).click();
  await page.locator('.phase-name .eyebrow').filter({ hasText: 'ROUND 02' }).waitFor();
  await page.getByRole('button', { name: 'End market' }).waitFor();
  assert.equal(await page.locator('[role="alert"]').count(), 0);
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole('button', { name: 'Starting Pack 2', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Season 2', exact: true }).check();
  await page.locator('.granular summary').click();
  const selectors = page.locator('.card-selector input');
  for (let i = 0; i < (await selectors.count()); i++) await selectors.nth(i).uncheck();
  assert(await page.getByRole('button', { name: 'Let’s make a hit' }).isDisabled());
  await page.getByRole('checkbox', { name: 'Season 1', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Season 1', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Season 2', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Season 2', exact: true }).check();
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'End market' }).waitFor();
  assert.equal(await page.locator('.market-slot').count(), 7);
  assert.equal(await page.locator('.player-grid .toon-card').count(), 6);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false, 'Mobile page should not overflow horizontally.');
  const visibleFronts = page.locator('.card-front[aria-hidden="false"]');
  const overflowingCards = await visibleFronts.evaluateAll((cards) =>
    cards
      .filter((card) => card.scrollHeight > card.clientHeight + 1)
      .map((card) => ({
        name: card.querySelector('.portrait-caption strong').textContent,
        height: card.clientHeight,
        content: card.scrollHeight,
      })),
  );
  if (process.env.SCREENSHOT_DIR)
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/mobile.png`, fullPage: true });
  assert.equal(
    overflowingCards.length,
    0,
    `Card rules should fit within the cream frame on mobile: ${JSON.stringify(overflowingCards)}`,
  );
  assert.deepEqual(
    await page.evaluate(() => window.castingScrollFrames),
    [],
    'The casting call must not become scrollable during card animations.',
  );
  const marketFits = await page.locator('.market-row').evaluate((row) => {
    const bounds = row.getBoundingClientRect();
    return [...row.querySelectorAll('.market-slot')].every((slot) => {
      const card = slot.getBoundingClientRect();
      return (
        card.left >= bounds.left &&
        card.right <= bounds.right &&
        card.top >= bounds.top &&
        card.bottom <= bounds.bottom
      );
    });
  });
  assert(marketFits, 'All seven market slots must remain visible without scrolling on mobile.');
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.evaluate(() => {
    window.testSeed = 2;
  });
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'End market' }).waitFor();
  await page.locator('.market-slot').first().getByRole('button', { name: 'Hire toon' }).click();
  await page.getByRole('dialog', { name: 'Dismiss a Caterpillar for free?' }).waitFor();
  assert.equal(await page.locator('.choice-item').count(), 2);
  await page.locator('.choice-item .card-flipper').first().click();
  assert.equal(await page.locator('.choice-item .selected').count(), 1);
  await page.getByRole('button', { name: /^Confirm/ }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.player-grid .toon-card').count(), 5);
  assert.equal(
    await page
      .locator('.pile')
      .filter({ has: page.getByRole('heading', { name: 'Dismissed', exact: true }) })
      .locator('.pile-count')
      .textContent(),
    '1',
  );
  await page.getByLabel('Speed', { exact: true }).selectOption('650');
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.evaluate(() => {
    window.testSeed = 2951;
  });
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByRole('button', { name: 'Pause automatic actions' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  for (let attempt = 0; attempt < 40 && !(await page.locator('.mandatory-hire').count()); attempt++)
    await page.getByRole('button', { name: 'Advance one step' }).click();
  assert.equal(await page.locator('.mandatory-hire').textContent(), 'Pig must be hired');
  assert.equal(await page.getByRole('button', { name: 'End market' }).isEnabled(), false);
  assert.equal(await page.locator('.fame-meter b').textContent(), '5');
  assert.equal(await page.locator('.actions-counter b').textContent(), '2');
  const pigSlot = page.locator('.market-slot').nth(1);
  assert.equal(await pigSlot.getByRole('button', { name: 'Hire toon' }).isEnabled(), false);
  await page.getByLabel('Speed', { exact: true }).selectOption('650');
  await page.getByRole('button', { name: 'Advance one step' }).click();
  assert.equal(await page.locator('.fame-meter b').textContent(), '1');
  assert.equal(await page.locator('.actions-counter b').textContent(), '1');
  assert.match(await page.locator('.player-section .section-title > span').textContent(), /7 in your cast/);
  assert.equal(await page.locator('.mandatory-hire').count(), 0);
  await page.waitForTimeout(60);
  assert.equal(await pigSlot.locator('.toon-card').count(), 1, 'Mandatory Pig hires should animate out.');
  assert(
    (await pigSlot.locator('.toon-card').evaluate((card) => Number(getComputedStyle(card).opacity))) < 1,
    'The automatically hired Pig should begin its exit animation.',
  );
  await page.waitForTimeout(900);
  assert.equal(await pigSlot.locator('.toon-card').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'End market' }).isEnabled(), true);
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.evaluate(() => {
    window.testSeed = 9;
  });
  await page.getByRole('button', { name: 'Starting Pack 2', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Season 1', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Season 2', exact: true }).check();
  assert.match(
    await page.locator('.starter-summary').textContent(),
    /2× Mosquito.*1× Spider.*1× Grasshopper.*1× Ladybug.*1× Firefly/,
  );
  assert.match(await page.locator('.granular summary').textContent(), /53 cards/);
  assert.match(
    await page.locator('.setup-stats').textContent(),
    /5 market slots.*20 setup discards.*28 deck remaining/s,
  );
  await page.getByLabel('Button card', { exact: true }).selectOption('button_axolotl');
  assert.match(await page.locator('.granular summary').textContent(), /55 cards/);
  assert.match(await page.locator('.setup-stats').textContent(), /30 deck remaining/);
  await page.getByLabel('Button card', { exact: true }).selectOption('');
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'End market' }).waitFor();
  assert.equal(await page.locator('.market-slot').count(), 5);
  assert.equal(await page.locator('.player-grid .toon-card').count(), 6);
  assert.equal(await page.locator('.player-grid .starter-pack-2').count(), 6);
  const priceColor = await page
    .locator('.price-tag')
    .first()
    .evaluate((element) => getComputedStyle(element).color);
  assert.equal(priceColor, 'rgb(239, 180, 91)', 'Core market prices should retain their gold styling.');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  const season2Overflow = await page
    .locator('.card-front[aria-hidden="false"]')
    .evaluateAll((cards) =>
      cards
        .filter((card) => card.scrollHeight > card.clientHeight + 1)
        .map((card) => card.querySelector('.portrait-caption strong').textContent),
    );
  assert.deepEqual(season2Overflow, [], 'Season 2 card rules should fit on mobile.');
  if (process.env.SCREENSHOT_DIR)
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/season2-mobile.png`, fullPage: true });
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.evaluate(() => {
    window.testSeed = 23;
  });
  await page.getByRole('button', { name: 'Starting Pack 2', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Season 1', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Season 3', exact: true }).check();
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'End market' }).waitFor();
  assert.equal(
    await page.locator('.market-slot').first().locator('.portrait-caption strong').textContent(),
    'Sparrow',
  );
  await page.locator('.market-slot').first().getByRole('button', { name: 'Hire toon' }).click();
  await page.getByRole('button', { name: 'End market' }).click();
  await page.locator('.grid-row[data-row="-1"] .toon-card').first().waitFor();
  assert.match(await page.locator('.grid-row[data-row="-1"] .row-label').textContent(), /SKY ROW/);
  assert(
    await page.locator('.grid-row[data-row="-1"]').evaluate((row) => {
      const [red, green, blue] = getComputedStyle(row).backgroundColor.match(/\d+/g).map(Number);
      return blue > red && green > red && red > 180;
    }),
    'Sky rows should have a light-blue background.',
  );
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.evaluate(() => {
    window.testSeed = 1;
  });
  await page.getByRole('button', { name: 'Starting Pack 5', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Season 1', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Season 5', exact: true }).check();
  await page.getByLabel('Button card', { exact: true }).selectOption('button_echidna');
  await page.getByRole('checkbox', { name: 'Unicorn Cameo', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Season 5', exact: true }).uncheck();
  assert.equal(await page.getByLabel('Button card', { exact: true }).inputValue(), '');
  assert.equal(
    await page.getByLabel('Button card', { exact: true }).locator('option[value="button_echidna"]').count(),
    0,
  );
  await page.getByRole('checkbox', { name: 'Season 5', exact: true }).check();
  assert.equal(await page.getByRole('checkbox', { name: 'Unicorn Cameo', exact: true }).isChecked(), false);
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'End market' }).waitFor();
  assert.match(
    await page.getByLabel('Royalty wallet', { exact: true }).textContent(),
    /0 spendable.*locked until next round/,
  );
  assert.equal(
    await page.locator('.market-slot').first().locator('.portrait-caption strong').textContent(),
    'Lemming',
  );
  await page.locator('.market-slot').first().getByRole('button', { name: 'Hire toon' }).click();
  await page.getByRole('button', { name: 'End market' }).click();
  await page.getByLabel('Spotlight dice', { exact: true }).waitFor();
  assert.match(await page.getByLabel('Spotlight dice', { exact: true }).textContent(), /Spotlight: [1-6]/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  for (const season of [1, 2])
    await page.getByRole('checkbox', { name: `Season ${season}`, exact: true }).check();
  assert.match(
    await page.locator('.setup-stats').textContent(),
    /7 market slots.*71 setup discards.*28 deck remaining/s,
  );
  await page.getByLabel('Button card', { exact: true }).selectOption('button_axolotl');
  assert.match(await page.locator('.setup-stats').textContent(), /73 setup discards/);
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.locator('.button-controls').waitFor();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 1100 });
    const controls = page.locator('.game-page > .button-controls');
    assert.equal(await controls.count(), 1, 'Button powers should sit between the market and studio.');
    assert(
      await controls.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return (
          bounds.top >= document.querySelector('.market-section').getBoundingClientRect().bottom - 1 &&
          bounds.bottom <= document.querySelector('.studio-layout').getBoundingClientRect().top + 1
        );
      }),
      `The Button prompt and actions should be between the market and studio at ${width}px.`,
    );
  }
  await page.setViewportSize({ width: 360, height: 800 });
  assert.equal(await page.getByRole('button', { name: 'Refresh and recast', exact: true }).count(), 0);
  assert.equal(await page.locator('.button-status').textContent(), 'Button: face up');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  const marketBeforeRecast = await page.locator('.market-row .portrait-caption strong').allTextContents();
  await page.getByRole('button', { name: 'Pause automatic actions' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('650');
  await page.getByRole('button', { name: 'Recast studio', exact: true }).click();
  assert.equal(await page.locator('.button-status').textContent(), 'Button: face down');
  const castBeforeRecast = await studioCount();
  await page.getByRole('button', { name: 'Advance one step' }).click();
  assert.equal(await studioCount(), 0);
  await page.waitForTimeout(60);
  const recastExits = await page
    .locator('.player-grid .toon-card')
    .evaluateAll((cards) => cards.map((card) => Number(getComputedStyle(card).opacity)));
  assert.equal(recastExits.length, castBeforeRecast);
  assert(
    recastExits.every((opacity) => opacity < 1),
    'Button recasts must animate all studio cards out together.',
  );
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.player-grid .toon-card').count(), 0);
  await page.getByRole('button', { name: 'Advance one step' }).click();
  assert.deepEqual(
    await page.locator('.market-row .portrait-caption strong').allTextContents(),
    marketBeforeRecast,
  );
  assert.equal(await page.locator('.phase-name .eyebrow').textContent(), 'ROUND 01');
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'Resume automatic actions' }).click();
  await page.getByRole('button', { name: 'End market' }).waitFor();
  assert.equal(await page.locator('.market-slot').count(), 7);
  assert.equal(await page.locator('.button-status').textContent(), 'Button: face down');
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.getByLabel('Button card', { exact: true }).selectOption('button_platypus');
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.locator('.button-controls').waitFor();
  await page.getByRole('button', { name: 'Pause automatic actions' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('650');
  await page.getByRole('button', { name: 'Refresh market', exact: true }).click();
  const marketBeforeRefresh = await page.locator('.market-row .toon-card').count();
  await page.getByRole('button', { name: 'Advance one step' }).click();
  await page.waitForTimeout(60);
  const marketExits = await page
    .locator('.market-row .toon-card')
    .evaluateAll((cards) => cards.map((card) => Number(getComputedStyle(card).opacity)));
  assert.equal(marketExits.length, marketBeforeRefresh);
  assert(
    marketExits.every((opacity) => opacity < 1),
    'Button refreshes must animate all market cards out together.',
  );
  assert.equal(await studioCount(), 6);
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.market-row .toon-card').count(), 0);
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'Resume automatic actions' }).click();
  await page.getByRole('button', { name: 'End market' }).waitFor();
  assert.equal(await page.locator('.market-row .toon-card').count(), 5);
  assert.equal(await page.locator('.button-status').textContent(), 'Button: face down');
  assert.equal(await page.getByRole('button', { name: 'Refresh market', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'New production' }).click();
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  await page.evaluate(() => {
    window.testSeed = 24;
  });
  await page.getByRole('button', { name: 'Starting Pack 5', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Season 1', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Season 5', exact: true }).check();
  assert.equal(await page.getByRole('checkbox', { name: 'Dragon Cameo', exact: true }).count(), 0);
  await page.getByRole('checkbox', { name: 'Unicorn Cameo', exact: true }).check();
  await page.getByRole('button', { name: 'Let’s make a hit' }).click();
  await page.getByLabel('Speed', { exact: true }).selectOption('0');
  let sawCameo = false;
  for (let attempt = 0; attempt < 700; attempt++) {
    const dialog = page.getByRole('dialog');
    if (await dialog.count()) {
      const title = await dialog.locator('h2').textContent();
      assert(!/wrap|hit!/.test(title), 'The Cameo scenario should reach its reveal before game end.');
      if (title.includes('use this Cameo')) {
        sawCameo = true;
        break;
      }
      const skip = dialog.getByRole('button', { name: 'Skip effect', exact: true });
      if (await skip.count()) await skip.click();
      else if (await dialog.locator('.choice-item').count()) {
        await dialog.locator('.choice-item .card-flipper').first().click();
        await dialog.getByRole('button', { name: /^Confirm/ }).click();
      } else await dialog.locator('.dialog-actions button').first().click();
    } else if (await page.getByRole('button', { name: 'End market' }).isVisible()) {
      const hires = page.getByRole('button', { name: 'Hire toon' });
      let hired = false;
      for (let index = (await hires.count()) - 1; index >= 0; index--) {
        if (await hires.nth(index).isEnabled()) {
          await hires.nth(index).click();
          hired = true;
          break;
        }
      }
      if (!hired && (await page.getByRole('button', { name: 'End market' }).isEnabled()))
        await page.getByRole('button', { name: 'End market' }).click();
    } else await page.waitForTimeout(20);
    assert.equal(await page.locator('[role="alert"]').count(), 0);
  }
  assert(sawCameo, 'A matching Legendary should offer use/save when revealed.');
  await page.getByRole('button', { name: 'Use power; return to box after Market', exact: true }).click();
  let dieChoices = 0;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await page.getByRole('button', { name: 'End market' }).isVisible()) break;
    const dialog = page.getByRole('dialog');
    if (await dialog.count()) {
      assert.match(await dialog.locator('h2').textContent(), /Spotlight die/);
      assert.equal(
        await dialog.evaluate((element) => element.scrollWidth > element.clientWidth + 1),
        false,
        'Numeric choices should wrap inside the mobile dialog.',
      );
      await dialog.locator('.dialog-actions button').first().click();
      dieChoices++;
    } else await page.waitForTimeout(20);
  }
  assert(dieChoices > 1, 'Unicorn should offer separate dice choices.');
  await page.getByRole('button', { name: 'End market' }).click();
  await page
    .locator('.game-page .portrait-caption strong')
    .filter({ hasText: /^Unicorn$/ })
    .waitFor({ state: 'detached' });
  assert.equal(await page.getByRole('heading', { name: 'Returned to box', exact: true }).count(), 0);
  assert.equal(await page.locator('.piles .pile').count(), 4);
  assert.deepEqual(await page.evaluate(() => window.castingScrollFrames), []);
  for (const target of ['Ostrich', 'Skunk']) {
    await page.goto(baseUrl);
    await page.evaluate(() => {
      window.testSeed = 4;
    });
    await page.getByRole('button', { name: 'Let’s make a hit' }).click();
    await page.getByLabel('Speed', { exact: true }).selectOption('0');
    await page.getByRole('button', { name: 'End market', exact: true }).waitFor();
    await page.locator('.market-slot').first().getByRole('button', { name: 'Hire toon' }).click();
    await page.getByRole('button', { name: 'End market', exact: true }).click();
    await page.locator('.phase-name .eyebrow').filter({ hasText: 'ROUND 02' }).waitFor();
    await page.getByRole('button', { name: 'End market', exact: true }).waitFor();
    const stack = page.locator('.grid-cell:has(.stack-layer ~ .stack-layer)').first();
    assert.deepEqual(await stack.locator('.portrait-caption strong').allTextContents(), ['Ostrich', 'Skunk']);
    const dismissButton = stack.getByRole('button', { name: 'Dismiss from stack', exact: true });
    assert.equal(await stack.locator('.dismiss-button').count(), 1);
    const namesBefore = await page.locator('.player-grid .portrait-caption strong').allTextContents();
    const fameBefore = Number(await page.locator('.fame-meter b').textContent());
    const actionsBefore = Number(await page.locator('.actions-counter b').textContent());
    await dismissButton.click();
    const chooser = page.getByRole('dialog', { name: 'Dismiss from stack', exact: true });
    await chooser.waitFor();
    assert.deepEqual(await chooser.locator('.portrait-caption strong').allTextContents(), [
      'Ostrich',
      'Skunk',
    ]);
    assert.equal(Number(await page.locator('.fame-meter b').textContent()), fameBefore);
    assert.equal(Number(await page.locator('.actions-counter b').textContent()), actionsBefore);
    assert.equal(
      await chooser.evaluate((dialog) => dialog.scrollWidth > dialog.clientWidth + 1),
      false,
      'Stack dismissal choices should fit the mobile dialog.',
    );
    await chooser.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.deepEqual(
      await page.locator('.player-grid .portrait-caption strong').allTextContents(),
      namesBefore,
    );
    assert.equal(Number(await page.locator('.fame-meter b').textContent()), fameBefore);
    assert.equal(Number(await page.locator('.actions-counter b').textContent()), actionsBefore);
    assert(await dismissButton.evaluate((button) => button === document.activeElement));
    await dismissButton.click();
    if (target === 'Ostrich') await chooser.getByRole('button', { name: /^Ostrich, rank/ }).click();
    else await chooser.getByRole('button', { name: 'Dismiss Skunk for 5 fame', exact: true }).click();
    await chooser.waitFor({ state: 'hidden' });
    assert.deepEqual(
      (await page.locator('.player-grid .portrait-caption strong').allTextContents()).sort(),
      namesBefore.filter((name) => name !== target).sort(),
      `Only the chosen ${target} should leave the stack.`,
    );
    assert.equal(Number(await page.locator('.fame-meter b').textContent()), fameBefore - 5);
    assert.equal(Number(await page.locator('.actions-counter b').textContent()), actionsBefore - 1);
    assert.equal(await page.locator('[role="alert"]').count(), 0);
  }
  for (const [soloRules, indices, description] of [
    ['default', [0, 4], 'the first and last cards'],
    ['cheap-market', [0, 1], 'the first two cards'],
    ['expensive-market', [4, 3], 'the two most expensive cards'],
  ]) {
    await page.goto(baseUrl);
    await page.getByLabel('Solo Rules', { exact: true }).selectOption(soloRules);
    await page.getByRole('button', { name: 'Let’s make a hit' }).click();
    await page.getByLabel('Speed', { exact: true }).selectOption('0');
    await page.getByRole('button', { name: 'End market', exact: true }).waitFor();
    const names = await page.locator('.market-slot .portrait-caption strong').allTextContents();
    assert.equal(names.length, 5);
    assert((await page.locator('.activity-history p').textContent()).includes(description));
    await page.getByRole('button', { name: 'End market', exact: true }).click();
    await page.locator('.phase-name .eyebrow').filter({ hasText: 'ROUND 02' }).waitFor();
    await page.getByRole('button', { name: 'End market', exact: true }).waitFor();
    const discarded = (await page.locator('.activity-history li').allTextContents()).filter((message) =>
      message.endsWith(' discarded from the market.'),
    );
    assert.deepEqual(
      discarded,
      indices.map((index) => `${names[index]} discarded from the market.`),
      `${soloRules} should apply the selected discard rule in the actual game.`,
    );
    assert.equal(await page.locator('.market-slot .toon-card').count(), 5);
    assert.equal(await page.locator('[role="alert"]').count(), 0);
  }
  assert.deepEqual(errors, []);
  process.stdout.write(
    'Browser smoke passed: animated reveals and group transitions, five starting packs, three solo market rules, Sky Row, royalties and Spotlight, Button eligibility and refresh/recast, Legendary use/save and boxing, mobile layout, artwork fallback, and no runtime errors.\n',
  );
} finally {
  if (browser) await browser.close();
  server?.kill('SIGTERM');
}
