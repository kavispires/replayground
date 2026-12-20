import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { validateCatalog } from '../data/cards';
import { createGame, transition } from '../game/engine';
import { readSave, writeSave } from '../persistence/gameSave';
import { handState, testCatalog } from '../test/fixtures';

describe('mission UI', () => {
  it('shows setup first and defaults to a random seed without rendering the table', () => {
    render(<App result={validateCatalog(testCatalog())} />);
    expect(screen.getByRole('region', { name: 'Game setup' })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Random seed' })).toBeChecked();
    expect(screen.queryByRole('textbox', { name: 'Game seed' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Fourteen-space pursuit track' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Your hand' })).toBeNull();
  });
  it('generates a new seed on each mission and returns to setup before starting again', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    vi.spyOn(crypto, 'randomUUID').mockImplementation(() => {
      throw new Error('Secure context required');
    });
    vi.spyOn(crypto, 'getRandomValues')
      .mockReturnValueOnce(new Uint32Array(4).fill(0x11111111))
      .mockReturnValueOnce(new Uint32Array(4).fill(0x22222222));
    render(<App result={validateCatalog(catalog)} />);
    await user.click(screen.getByRole('button', { name: 'Start mission' }));
    expect(readSave(catalog)?.state.seed).toBe('1'.repeat(32));
    expect(screen.queryByRole('region', { name: 'Game setup' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Bot difficulty' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'New mission' }));
    await user.click(screen.getByRole('button', { name: 'Go to setup' }));
    expect(screen.getByRole('region', { name: 'Game setup' })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Random seed' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Start mission' }));
    expect(readSave(catalog)?.state.seed).toBe('2'.repeat(32));
  });
  it('validates custom seeds and uses them for reproducible setup', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    render(<App result={validateCatalog(catalog)} />);
    await user.click(screen.getByRole('radio', { name: 'Custom seed' }));
    const input = screen.getByRole('textbox', { name: 'Game seed' });
    await user.clear(input);
    await user.click(screen.getByRole('button', { name: 'Start mission' }));
    expect(screen.getByText('Enter a game seed.')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Your hand' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Random seed' }));
    expect(screen.queryByText('Enter a game seed.')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Custom seed' }));
    await user.type(screen.getByRole('textbox', { name: 'Game seed' }), 'replay-42');
    await user.click(screen.getByRole('button', { name: 'Start mission' }));
    expect(readSave(catalog)?.state.players.HUMAN.hand).toEqual(
      createGame(catalog, 'replay-42').players.HUMAN.hand,
    );
    await user.click(screen.getByRole('button', { name: 'Mission details' }));
    await waitFor(() => expect(screen.getByText('replay-42')).toBeVisible());
  });
  it('enlarges a hand card for reading without selecting or recruiting it', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    const state = handState(catalog);
    writeSave(state, 'Medium', catalog);
    render(<App result={validateCatalog(catalog)} />);
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    const hand = screen.getByRole('region', { name: 'Your hand' });
    expect(within(hand).getAllByRole('button', { name: /^Select / })).toHaveLength(4);
    await user.click(
      screen.getByRole('button', { name: `Inspect Test Agent 0, copy ${state.players.HUMAN.hand[0].uid}` }),
    );
    await waitFor(() =>
      expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Test Agent 0' })).toBeVisible(),
    );
    const details = screen.getByRole('dialog');
    for (const label of ['1st', '2nd', '3rd+']) expect(within(details).getByText(label)).toBeVisible();
    expect(readSave(catalog)?.state).toEqual(state);
    await user.click(screen.getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Choose a face-up agent.'));
  });
  it('offers keyboard/touch selection guidance and confirms the reviewed visibility assignments', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    const state = handState(catalog);
    writeSave(state, 'Medium', catalog);
    render(<App result={validateCatalog(catalog)} />);
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.getByRole('status')).toHaveTextContent('Choose a face-up agent.');
    const first = screen.getByRole('button', {
      name: `Select Test Agent 0, copy ${state.players.HUMAN.hand[0].uid}`,
    });
    first.focus();
    await user.keyboard(' ');
    expect(screen.getByRole('status')).toHaveTextContent('Choose a differently named face-down agent.');
    await user.click(
      screen.getByRole('button', { name: `Select Test Agent 1, copy ${state.players.HUMAN.hand[1].uid}` }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('Offer ready.');
    await user.click(screen.getByRole('button', { name: 'Swap visibility' }));
    const offer = screen.getByRole('region', { name: 'Current offer' });
    expect(within(offer).getByText('Face up').parentElement).toHaveTextContent('Test Agent 1');
    expect(within(offer).getByText('Face down').parentElement).toHaveTextContent('Test Agent 0');
    await user.click(screen.getByRole('button', { name: 'Confirm offer' }));
    const saved = readSave(catalog)?.state;
    if (saved?.phase.kind !== 'draft') throw new Error('Expected a confirmed draft offer.');
    expect(saved.phase.offer.up.uid).toBe(state.players.HUMAN.hand[1].uid);
    expect(saved.phase.offer.down.uid).toBe(state.players.HUMAN.hand[0].uid);
  });
  it('connects mobile section navigation to the live game table without duplicate actions', async () => {
    const user = userEvent.setup();
    render(<App result={validateCatalog(testCatalog())} />);
    await user.click(screen.getByRole('button', { name: 'Start mission' }));
    const navigation = screen.getByRole('navigation', { name: 'Game table sections' });
    for (const link of within(navigation).getAllByRole('link')) {
      const href = link.getAttribute('href');
      expect(href).toMatch(/^#/);
      expect(document.getElementById(href?.slice(1) ?? '')).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button', { name: 'New mission' })).toHaveLength(1);
  });
  it('blocks both modes until the production catalog is configured', async () => {
    const user = userEvent.setup();
    render(
      <App result={validateCatalog(testCatalog().map((card) => ({ ...card, name: '', quantity: 0 })))} />,
    );
    expect(screen.getByRole('button', { name: 'Start mission' })).toBeDisabled();
    await user.click(screen.getByRole('tab', { name: 'Bot laboratory' }));
    expect(screen.getByRole('button', { name: 'Run batch' })).toBeDisabled();
  });
  it('accepts a human offer and automatically drafts and offers as the bot', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    const initial = createGame(catalog, 'avenue-1');
    const up = initial.players.HUMAN.hand[0];
    const down = initial.players.HUMAN.hand.find((copy) => copy.cardId !== up.cardId);
    if (!down) throw new Error('Expected two differently named cards.');
    render(<App result={validateCatalog(catalog)} />);
    await user.click(screen.getByRole('radio', { name: 'Custom seed' }));
    await user.click(screen.getByRole('button', { name: 'Start mission' }));
    await user.click(
      screen.getByRole('button', {
        name: `Select ${catalog.find((card) => card.id === up.cardId)?.name}, copy ${up.uid}`,
      }),
    );
    await user.click(
      screen.getByRole('button', {
        name: `Select ${catalog.find((card) => card.id === down.cardId)?.name}, copy ${down.uid}`,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Confirm offer' }));
    expect(screen.getByRole('heading', { name: 'Bot is choosing an agent...' })).toBeVisible();
    const recap = await screen.findByRole('dialog', { name: 'Turn 1 resolved' }, { timeout: 3000 });
    await user.click(within(recap).getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Choose face-up card' })).toBeEnabled(), {
      timeout: 4000,
    });
    await user.click(screen.getByRole('button', { name: 'Mission log (1 turns)' }));
    expect(screen.getByRole('region', { name: 'Last turn reveal' })).toHaveTextContent('Turn 1');
    expect(
      within(screen.getByRole('button', { name: 'Choose face-down card' })).queryByRole('heading'),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Choose face-down card' }));
    expect(readSave(catalog)?.state.history).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Your offer: choose two different agents' })).toBeVisible();
  }, 10000);
  it('resumes a bot offer without putting the concealed card text into its button', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    const state = handState(catalog);
    state.activePlayer = 'BOT';
    const up = state.players.BOT.hand[0];
    const down = state.players.BOT.hand[1];
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'BOT',
      upUid: up.uid,
      downUid: down.uid,
    });
    writeSave(offered, 'Medium', catalog);
    render(<App result={validateCatalog(catalog)} />);
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    const concealed = screen.getByRole('button', { name: 'Choose face-down card' });
    expect(within(concealed).queryByRole('heading')).toBeNull();
    await user.click(concealed);
    expect(readSave(catalog)?.state.players.HUMAN.recruited[0]).toEqual(down);
  });
  it('reports a terminal result and cancels stale bot work when restarting', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    const state = handState(catalog);
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'HUMAN',
      upUid: state.players.HUMAN.hand[0].uid,
      downUid: state.players.HUMAN.hand[1].uid,
    });
    writeSave(offered, 'Medium', catalog);
    render(<App result={validateCatalog(catalog)} />);
    // Fire the restart synchronously before the 750ms pending bot action.
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    fireEvent.click(screen.getByRole('button', { name: 'New mission' }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to setup' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 850));
    });
    expect(readSave(catalog)?.state).toEqual(offered);
    expect(screen.getByRole('region', { name: 'Game setup' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Start mission' }));
    expect(readSave(catalog)?.state.history).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Your offer: choose two different agents' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'New mission' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
  });
  it('shows terminal outcomes from resumed games', async () => {
    const user = userEvent.setup();
    const catalog = testCatalog();
    catalog.forEach((card) => {
      card.values = ['WIN', 'WIN', 'WIN'];
    });
    const state = handState(catalog);
    const pending = transition(state, catalog, {
      type: 'offer',
      player: 'HUMAN',
      upUid: state.players.HUMAN.hand[0].uid,
      downUid: state.players.HUMAN.hand[1].uid,
    });
    const terminal = transition(pending, catalog, { type: 'draft', player: 'BOT', choice: 'up' });
    writeSave(terminal, 'Medium', catalog);
    render(<App result={validateCatalog(catalog)} />);
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('You won the pursuit.');
    await user.click(screen.getByRole('button', { name: 'Inspect the table' }));
    await user.click(screen.getByRole('button', { name: 'Mission log (1 turns)' }));
    const reveal = screen.getByRole('region', { name: 'Last turn reveal' });
    expect(reveal).toHaveTextContent('You recruited Test Agent 1: WIN.');
    expect(reveal).toHaveTextContent('Bot recruited Test Agent 0: WIN.');
  });
});
