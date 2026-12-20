import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { validateCatalog } from '../data/cards';
import { transition } from '../game/engine';
import { writeSave } from '../persistence/gameSave';
import { createGameStore } from '../store/gameStore';
import { handState, testCatalog } from '../test/fixtures';

afterEach(() => vi.useRealTimers());

const renderApp = (catalog: ReturnType<typeof testCatalog>) =>
  render(<App result={validateCatalog(catalog)} />);

describe('turn recap', () => {
  it('explains a human draft, closes automatically, and does not replay on resume', () => {
    vi.useFakeTimers();
    const catalog = testCatalog().map((card) => ({ ...card, imageId: 'test-art' }));
    const state = handState(catalog);
    state.activePlayer = 'BOT';
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'BOT',
      upUid: state.players.BOT.hand[0].uid,
      downUid: state.players.BOT.hand[1].uid,
    });
    writeSave(offered, 'Medium', catalog);
    const view = renderApp(catalog);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Choose face-down card' }));
    const recap = screen.getByRole('dialog', { name: 'Turn 1 resolved' });
    expect(recap).toHaveTextContent('You chose the face-down card.');
    expect(recap).toHaveTextContent('Bot · +1');
    expect(recap).toHaveTextContent('You · +1');
    expect(within(recap).getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(recap.querySelectorAll('img')).toHaveLength(2);
    expect(within(recap).getByText('CHOSEN').parentElement).toHaveTextContent('Test Agent 5');
    act(() => vi.advanceTimersByTime(4999));
    expect(screen.getByRole('dialog', { name: 'Turn 1 resolved' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('dialog', { name: 'Turn 1 resolved' })).toBeNull();
    view.unmount();
    renderApp(catalog);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('pauses bot actions during its recap and cancels the recap when leaving the game', () => {
    vi.useFakeTimers();
    const catalog = testCatalog();
    const state = handState(catalog);
    writeSave(state, 'Medium', catalog);
    const store = createGameStore(catalog, true);
    const disconnect = store.getState().connect();
    store.getState().resume();
    store.getState().act({
      type: 'offer',
      player: 'HUMAN',
      upUid: state.players.HUMAN.hand[0].uid,
      downUid: state.players.HUMAN.hand[1].uid,
    });
    vi.advanceTimersByTime(750);
    expect(store.getState().turnRecap?.activePlayer).toBe('HUMAN');
    expect(store.getState().game?.history).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(store.getState().game?.phase.kind).toBe('offer');
    store.getState().dismissTurnRecap();
    vi.advanceTimersByTime(750);
    expect(store.getState().game?.phase.kind).toBe('draft');
    store.getState().backToSetup();
    vi.advanceTimersByTime(5000);
    expect(store.getState().game).toBeNull();
    expect(store.getState().turnRecap).toBeNull();
    disconnect();
  });

  it('shows both recruitment effects on victory and opens the result dialog after dismissal', () => {
    vi.useFakeTimers();
    const catalog = testCatalog();
    catalog[4].values = ['WIN', 'WIN', 'WIN'];
    const state = handState(catalog);
    state.activePlayer = 'BOT';
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'BOT',
      upUid: state.players.BOT.hand[0].uid,
      downUid: state.players.BOT.hand[1].uid,
    });
    writeSave(offered, 'Medium', catalog);
    renderApp(catalog);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose face-down card' }));
    const recap = screen.getByRole('dialog', { name: 'Turn 1 resolved' });
    expect(recap).toHaveTextContent('Bot · WIN');
    expect(recap).toHaveTextContent('You · +1');
    expect(recap).not.toHaveTextContent('Not recruited');
    expect(recap).toHaveTextContent('The bot won the pursuit.');
    expect(recap).not.toHaveTextContent('You recruited');
    expect(screen.queryByRole('dialog', { name: 'The bot won the pursuit.' })).toBeNull();
    fireEvent.click(within(recap).getByRole('button', { name: 'Continue' }));
    act(() => vi.advanceTimersByTime(1000));
    const outcome = screen.getByRole('dialog', { name: 'The bot won the pursuit.' });
    expect(outcome).toHaveTextContent('The bot won the pursuit.');
    expect(within(outcome).getByRole('button', { name: 'Inspect the table' })).toBeInTheDocument();
  });

  it('keeps opponent information in Mission details, outside the recruit sidebar', () => {
    const catalog = testCatalog();
    writeSave(handState(catalog), 'Medium', catalog);
    renderApp(catalog);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    const sidebar = screen.getByRole('complementary', { name: 'Recruits and mission intelligence' });
    expect(within(sidebar).getByRole('heading', { name: 'Bot recruits' })).toBeVisible();
    expect(within(sidebar).getByRole('heading', { name: 'Your recruits' })).toBeVisible();
    expect(within(sidebar).queryByText(/No peeking/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mission details' }));
    expect(screen.getByText(/No peeking/)).toBeInTheDocument();
    const hand = screen.getByLabelText('Opponent hand');
    expect(within(hand).getAllByRole('img', { name: 'Face-down card' })).toHaveLength(4);
    expect(within(hand).queryByRole('heading')).toBeNull();
  });

  it('puts the latest reveal inside Mission log as the first collapsible', () => {
    const catalog = testCatalog();
    const state = handState(catalog);
    state.activePlayer = 'BOT';
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'BOT',
      upUid: state.players.BOT.hand[0].uid,
      downUid: state.players.BOT.hand[1].uid,
    });
    const resolved = transition(offered, catalog, { type: 'draft', player: 'HUMAN', choice: 'down' });
    writeSave(resolved, 'Medium', catalog);
    renderApp(catalog);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    const log = screen.getByRole('button', { name: 'Mission log (1 turns)' });
    const details = screen.getByRole('button', { name: 'Mission details' });
    const rules = screen.getByRole('button', { name: 'Field manual: how to play' });
    expect(log.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(log.compareDocumentPosition(rules) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const sidebar = screen.getByRole('complementary', { name: 'Recruits and mission intelligence' });
    expect(within(sidebar).queryByRole('region', { name: 'Last turn reveal' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Last turn reveal' })).toBeNull();
    fireEvent.click(log);
    const reveal = screen.getByRole('region', { name: 'Last turn reveal' });
    expect(reveal).toHaveTextContent('Turn 1');
    expect(within(reveal).getAllByRole('heading', { level: 3 })).toHaveLength(2);
    const panel = log.closest('.accordion-item');
    if (!(panel instanceof HTMLElement)) throw new Error('Expected the Mission log panel.');
    expect(panel).toContainElement(reveal);
    expect(within(panel).getByRole('list')).toHaveTextContent('You recruited Test Agent 5');
  });
});
