import clsx from 'clsx';
import { RotateCw, ShieldCheck } from 'lucide-react';
import { useId, useState } from 'react';
import type { CatalogResult } from '../data/cards';
import { type CardCopy, countRecruited, DIFFICULTIES, definition, type Outcome } from '../game/types';
import { useGame } from '../hooks/useGame';
import { Accordion } from '../ui/Accordion';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { RadioGroup, Select, TextInput } from '../ui/fields';
import { Modal } from '../ui/Modal';
import { Tag } from '../ui/Tag';
import { AgentCard, formatValue } from './AgentCard';
import { PlayerTableau } from './PlayerTableau';
import { TrackBoard } from './TrackBoard';

export function GameScreen({ result }: { result: CatalogResult }) {
  const controlsId = useId();
  const enabled = result.errors.length === 0;
  const controller = useGame(result.cards, enabled);
  const { game, difficulty } = controller;
  const [upUid, setUpUid] = useState<string | null>(null);
  const [downUid, setDownUid] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [dismissedOutcome, setDismissedOutcome] = useState<Outcome | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [inspectedCardId, setInspectedCardId] = useState<string | null>(null);
  const inspectedCard = result.cards.find((card) => card.id === inspectedCardId);

  const offering = game?.phase.kind === 'offer' && game.activePlayer === 'HUMAN';
  const drafting = game?.phase.kind === 'draft' && game.activePlayer === 'BOT';
  const selectedUp = game?.players.HUMAN.hand.find((card) => card.uid === upUid);
  const selectedDown = game?.players.HUMAN.hand.find((card) => card.uid === downUid);
  const upName = selectedUp ? definition(result.cards, selectedUp).name : 'Not selected';
  const downName = selectedDown ? definition(result.cards, selectedDown).name : 'Not selected';
  const selectionStatus = !selectedUp
    ? 'Choose a face-up agent.'
    : !selectedDown
      ? 'Choose a differently named face-down agent.'
      : 'Offer ready. Review visibility, then confirm.';
  const select = (card: CardCopy) => {
    if (!offering) return;
    setSelectionError(null);
    if (card.uid === upUid) {
      setUpUid(downUid);
      setDownUid(null);
      return;
    }
    if (card.uid === downUid) {
      setDownUid(null);
      return;
    }
    if (upUid) {
      const up = game?.players.HUMAN.hand.find((copy) => copy.uid === upUid);
      if (up?.cardId === card.cardId) {
        setSelectionError('Choose two differently named cards.');
        return;
      }
      setDownUid(card.uid);
    } else setUpUid(card.uid);
  };
  const start = () => {
    setDismissedOutcome(null);
    setUpUid(null);
    setDownUid(null);
    setSelectionError(null);
    setInspectedCardId(null);
    controller.start();
    setConfirmRestart(false);
  };
  const backToSetup = () => {
    controller.backToSetup();
    setConfirmRestart(false);
    setUpUid(null);
    setDownUid(null);
    setInspectedCardId(null);
    setSelectionError(null);
    setDismissedOutcome(null);
  };
  const status = !game
    ? 'Prepare your mission'
    : game.outcome
      ? 'Mission complete'
      : offering
        ? 'Your offer: choose two different agents'
        : drafting
          ? 'Your choice: known agent or mystery?'
          : game.phase.kind === 'offer'
            ? 'Bot is preparing an offer...'
            : 'Bot is choosing an agent...';
  const outcomeText = game?.outcome
    ? game.outcome.winner === 'HUMAN'
      ? 'You won the pursuit.'
      : game.outcome.winner === 'BOT'
        ? 'The bot won the pursuit.'
        : 'This mission is a draw.'
    : '';
  const latest = game?.history.at(-1);
  const storageWarning = controller.storageError && (
    <Alert
      type="warning"
      title="Save unavailable"
      description={controller.storageError}
      action={<Button onClick={controller.discard}>Discard save</Button>}
    />
  );
  const actionError = controller.error && (
    <Alert
      type="error"
      title="Game action failed"
      description={controller.error}
      action={game ? <Button onClick={controller.retryBot}>Retry</Button> : undefined}
    />
  );
  if (!game) {
    return (
      <section className="mx-auto my-6 grid w-full max-w-[640px] gap-6" aria-label="Game setup">
        <div>
          <span className="eyebrow">YOUR NEXT MISSION</span>
          <h2 className="mt-2 mb-3 font-serif text-[clamp(28px,4vw,40px)]">Start a mission.</h2>
          <p className="leading-[1.7] text-mist">
            Choose your opponent and shuffle. The pursuit begins when you are ready.
          </p>
        </div>
        <form
          className="panel grid gap-[18px] rounded-2xl p-6"
          onSubmit={(event) => {
            event.preventDefault();
            start();
          }}
        >
          <label className="control-label" htmlFor={`${controlsId}-difficulty`}>
            Opponent
            <Select
              id={`${controlsId}-difficulty`}
              aria-label="Bot difficulty"
              value={difficulty}
              options={DIFFICULTIES.map((value) => ({ value, label: `${value} bot` }))}
              onChange={controller.setDifficulty}
            />
          </label>
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 text-xs text-[#b4c0b8]">Shuffle seed</legend>
            <RadioGroup
              name={`${controlsId}-seed-mode`}
              value={controller.seedMode}
              options={[
                { value: 'random', label: 'Random seed' },
                { value: 'custom', label: 'Custom seed' },
              ]}
              onChange={controller.setSeedMode}
            />
          </fieldset>
          {controller.seedMode === 'custom' && (
            <label className="control-label" htmlFor={`${controlsId}-seed`}>
              Seed
              <TextInput
                id={`${controlsId}-seed`}
                aria-label="Game seed"
                value={controller.seed}
                aria-describedby={`${controlsId}-seed-help`}
                onChange={(event) => controller.setSeed(event.target.value)}
              />
            </label>
          )}
          <p id={`${controlsId}-seed-help`} className="muted mb-0">
            {controller.seedMode === 'random'
              ? 'Generate a fresh seed for every new mission.'
              : 'The same seed, card data and decisions reproduce the same mission.'}
          </p>
          {actionError}
          <Button
            variant="primary"
            type="submit"
            icon={<RotateCw aria-hidden="true" className="size-3.5" />}
            disabled={!enabled}
          >
            Start mission
          </Button>
        </form>
        {controller.saved && (
          <Alert
            type="info"
            title="A saved mission is available"
            description="Resume the existing mission, or start a new one with the settings above."
            action={
              <>
                <Button
                  disabled={!enabled}
                  onClick={() => {
                    setUpUid(null);
                    setDownUid(null);
                    setSelectionError(null);
                    setInspectedCardId(null);
                    controller.resume();
                  }}
                >
                  Resume
                </Button>
                <Button onClick={controller.discard}>Discard</Button>
              </>
            }
          />
        )}
        {storageWarning}
      </section>
    );
  }
  return (
    <div className="game-screen game-screen--playing grid gap-[18px]">
      <div className="mission-toolbar panel flex items-center justify-between gap-4 px-[18px] py-3.5">
        <div className="grid">
          <span className="eyebrow">YOUR OPPONENT</span>
          <strong>{difficulty} agent</strong>
        </div>
        <Button
          icon={<RotateCw aria-hidden="true" className="size-3.5" />}
          onClick={() => (game.outcome ? backToSetup() : setConfirmRestart(true))}
        >
          New mission
        </Button>
      </div>
      <nav className="table-navigation" aria-label="Game table sections">
        <a href={`#${controlsId}-hand`}>Your hand</a>
        <a href={`#${controlsId}-offer`}>The offer</a>
        <a href={`#${controlsId}-track`}>Track</a>
        <a href={`#${controlsId}-recruits`}>Recruits</a>
      </nav>
      {storageWarning}
      {actionError}
      <div
        className={clsx(
          'game-layout',
          offering && 'game-layout--offering',
          drafting && 'game-layout--drafting',
        )}
      >
        <div className="game-layout__main">
          <div className="mission-status panel" aria-live="polite">
            <ShieldCheck aria-hidden="true" className="size-7 shrink-0 text-lime" strokeWidth={1.5} />
            <div className="min-w-0 flex-1">
              <span className="eyebrow">{game ? `TURN ${game.turn}` : 'STANDARD MODE'}</span>
              <h2>{status}</h2>
            </div>
            <div className="pile-counts">
              <Tag>
                Deck {game?.deck.length ?? result.cards.reduce((sum, card) => sum + card.quantity, 0)}
              </Tag>
              <Tag>Discard {game?.discard.length ?? 0}</Tag>
            </div>
          </div>
          {game?.outcome && (
            <Alert
              className="game-result"
              type={game.outcome.winner === 'HUMAN' ? 'success' : 'info'}
              title={outcomeText}
              description={`Result: ${game.outcome.reason}.`}
            />
          )}
          <div className="game-table">
            <div className="track-area" id={`${controlsId}-track`}>
              <TrackBoard state={game} />
            </div>
            <section className="offer-area panel p-5" id={`${controlsId}-offer`} aria-label="Current offer">
              <div className="section-heading">
                <h2>The offer</h2>
                <span>One revealed. One concealed.</span>
              </div>
              {game?.phase.kind === 'draft' ? (
                <div className="offer-area__cards">
                  {(['up', 'down'] as const).map((side) => {
                    const offer = game.phase.kind === 'draft' ? game.phase.offer : null;
                    if (!offer) return null;
                    return (
                      <div key={side} className="offer-area__slot">
                        <span className="eyebrow">{side === 'up' ? 'FACE UP' : 'FACE DOWN'}</span>
                        <button
                          type="button"
                          className="card-button"
                          disabled={!drafting}
                          aria-label={`Choose face-${side} card`}
                          onClick={() => controller.act({ type: 'draft', player: 'HUMAN', choice: side })}
                        >
                          {side === 'down' ? (
                            <AgentCard hidden />
                          ) : (
                            <AgentCard card={definition(result.cards, offer.up)} />
                          )}
                        </button>
                        {drafting && <span>Choose this agent</span>}
                      </div>
                    );
                  })}
                </div>
              ) : offering ? (
                <div className="offer-area__selection">
                  <p>{selectionStatus}</p>
                  <dl className="offer-selection">
                    <div>
                      <dt>Face up</dt>
                      <dd>{upName}</dd>
                    </div>
                    <div>
                      <dt>Face down</dt>
                      <dd>{downName}</dd>
                    </div>
                  </dl>
                  <p className="muted">
                    Your opponent sees only the face-up agent. You recruit the card they leave behind.
                  </p>
                </div>
              ) : (
                <div className="offer-area__empty">The next offer will appear here.</div>
              )}
            </section>
          </div>
          <section className="human-hand panel p-5" id={`${controlsId}-hand`} aria-label="Your hand">
            <div className="section-heading">
              <h2>Your hand</h2>
              <span>
                {offering ? 'First pick is face-up' : `${game?.players.HUMAN.hand.length ?? 0} cards`}
              </span>
            </div>
            {selectionError && <Alert type="warning" title={selectionError} />}
            <div className="hand-cards">
              {game?.players.HUMAN.hand.map((copy) => {
                const card = definition(result.cards, copy);
                const selected = copy.uid === upUid || copy.uid === downUid;
                return (
                  <div className="hand-card" key={copy.uid}>
                    <button
                      type="button"
                      className="card-button"
                      disabled={!offering}
                      aria-label={`Select ${card.name}, copy ${copy.uid}`}
                      aria-pressed={selected}
                      onClick={() => select(copy)}
                    >
                      <AgentCard
                        card={card}
                        selected={selected}
                        tier={Math.min(countRecruited(game.players.HUMAN, card.id), 2)}
                      />
                    </button>
                    <span
                      className={clsx('hand-card__assignment', selected && 'hand-card__assignment--selected')}
                    >
                      {copy.uid === upUid ? 'FACE UP' : copy.uid === downUid ? 'FACE DOWN' : ' '}
                    </span>
                    <button
                      type="button"
                      className="hand-card__inspect"
                      aria-label={`Inspect ${card.name}, copy ${copy.uid}`}
                      onClick={() => setInspectedCardId(card.id)}
                    >
                      Details
                    </button>
                  </div>
                );
              })}
              {!game && <p className="muted">Start a mission to deal your four-card hand.</p>}
            </div>
            {offering && (
              <div className="offer-actions">
                <div className="offer-actions__summary">
                  <p role="status">{selectionStatus}</p>
                  <span>
                    Face up: <strong>{upName}</strong> · Face down: <strong>{downName}</strong>
                  </span>
                </div>
                <div className="offer-actions__buttons">
                  <Button
                    disabled={!upUid || !downUid}
                    onClick={() => {
                      setUpUid(downUid);
                      setDownUid(upUid);
                    }}
                  >
                    Swap visibility
                  </Button>
                  <Button
                    variant="primary"
                    disabled={!upUid || !downUid}
                    onClick={() => {
                      if (upUid && downUid)
                        controller.act({ type: 'offer', player: 'HUMAN', upUid, downUid });
                      setUpUid(null);
                      setDownUid(null);
                    }}
                  >
                    Confirm offer
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
        <aside
          className="game-sidebar"
          id={`${controlsId}-recruits`}
          aria-label="Recruits and mission intelligence"
        >
          <PlayerTableau player={game?.players.BOT ?? null} catalog={result.cards} label="Bot" />
          <PlayerTableau player={game?.players.HUMAN ?? null} catalog={result.cards} label="Your" />
        </aside>
      </div>
      <Accordion
        className="game-manual"
        items={[
          {
            key: 'history',
            label: `Mission log (${game.history.length} turns)`,
            children: latest ? (
              <>
                <section className="last-turn panel p-5" aria-label="Last turn reveal">
                  <div className="section-heading">
                    <h2>Last reveal</h2>
                    <Tag>Turn {latest.turn}</Tag>
                  </div>
                  <div className="last-turn__cards">
                    {[latest.offer.up, latest.offer.down].map((copy) => (
                      <AgentCard key={copy.uid} card={definition(result.cards, copy)} compact />
                    ))}
                  </div>
                  <p>
                    {latest.activePlayer === 'HUMAN' ? 'Bot' : 'You'} chose face-{latest.choice}.
                  </p>
                  {latest.recruitments.map((record) => (
                    <p key={record.player}>
                      {record.player === 'HUMAN' ? 'You' : 'Bot'} recruited{' '}
                      {definition(result.cards, record.card).name}: {formatValue(record.value)}.
                    </p>
                  ))}
                </section>
                <ol className="mission-log list-decimal pl-10">
                  {game.history.map((record) => (
                    <li key={record.turn}>
                      Turn {record.turn}:{' '}
                      {record.recruitments
                        .map(
                          (recruitment) =>
                            `${recruitment.player === 'HUMAN' ? 'You' : 'Bot'} recruited ${definition(result.cards, recruitment.card).name} (${formatValue(recruitment.value)})`,
                        )
                        .join('; ')}
                      .
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              'No completed turns yet.'
            ),
          },
          {
            key: 'settings',
            label: 'Mission details',
            children: (
              <>
                <dl className="mission-details">
                  <dt>Opponent</dt>
                  <dd>{difficulty}</dd>
                  <dt>Seed</dt>
                  <dd>{game.seed}</dd>
                </dl>
                <p>No peeking. Decisions use public information and the bot's own hand.</p>
                <section className="bot-hand" aria-label="Opponent hand">
                  {['first', 'second', 'third', 'fourth']
                    .slice(0, game.players.BOT.hand.length)
                    .map((slot) => (
                      <div key={slot}>
                        <AgentCard hidden compact />
                      </div>
                    ))}
                </section>
              </>
            ),
          },
          {
            key: 'rules',
            label: 'Field manual: how to play',
            children: (
              <div className="field-manual">
                <p>
                  Start opposite each other on a 14-space track. Offer two differently named agents: one
                  face-up and one face-down. Your opponent takes one, and you recruit the other.
                </p>
                <p>
                  The number of copies already recruited determines the effect: 1st, 2nd, or 3rd+ tier.
                  Positive movement chases the opponent; negative movement goes backward. Catching an opponent
                  wins. WIN and LOSE effects take priority over catches.
                </p>
                <p>
                  Both cards are recruited together. Apply both movements, then check for a catch. Conflicting
                  WIN/LOSE effects use the offerer's card first. Refill hands to four, then alternate turns.
                  Four identical cards are discarded and redrawn. Only discards are reshuffled; an incomplete
                  refill or impossible offer ends in a draw.
                </p>
                <p>
                  Artwork is illustrative only. Names and values on top of each image are the rules from your
                  card catalog.
                </p>
              </div>
            ),
          },
        ]}
      />
      <Modal
        open={confirmRestart}
        title="Return to setup?"
        onClose={() => setConfirmRestart(false)}
        footer={
          <>
            <Button onClick={() => setConfirmRestart(false)}>Cancel</Button>
            <Button variant="primary" onClick={backToSetup}>
              Go to setup
            </Button>
          </>
        }
      >
        Your current mission remains available to resume until you start a new one. Pending bot actions will
        be cancelled.
      </Modal>
      <Modal
        open={!!inspectedCard}
        title={inspectedCard?.name}
        onClose={() => setInspectedCardId(null)}
        footer={<Button onClick={() => setInspectedCardId(null)}>Close details</Button>}
      >
        {inspectedCard && (
          <div className="card-inspector">
            <AgentCard
              card={inspectedCard}
              tier={Math.min(countRecruited(game.players.HUMAN, inspectedCard.id), 2)}
            />
            <p>
              You have recruited {countRecruited(game.players.HUMAN, inspectedCard.id)} copies. The
              highlighted tier applies to your next recruitment.
            </p>
          </div>
        )}
      </Modal>
      <Modal
        open={!!controller.turnRecap}
        title={`Turn ${controller.turnRecap?.turn ?? ''} resolved`}
        onClose={controller.dismissTurnRecap}
        footer={<Button onClick={controller.dismissTurnRecap}>Continue</Button>}
      >
        {controller.turnRecap && (
          <div className="turn-recap" aria-live="polite">
            <p>
              {controller.turnRecap.activePlayer === 'HUMAN' ? 'Bot' : 'You'} chose the face-
              {controller.turnRecap.choice} card.
            </p>
            <div className="turn-recap__cards">
              {(['up', 'down'] as const).map((side) => {
                const recap = controller.turnRecap;
                if (!recap) return null;
                const copy = recap.offer[side];
                const recruitment = recap.recruitments.find((record) => record.card.uid === copy.uid);
                return (
                  <div className="turn-recap__card" key={copy.uid}>
                    <span className="eyebrow">{recap.choice === side ? 'CHOSEN' : 'LEFT BEHIND'}</span>
                    <AgentCard
                      card={definition(result.cards, copy)}
                      tier={recruitment ? Math.min(recruitment.count - 1, 2) : undefined}
                    />
                    <strong>
                      {recruitment
                        ? `${recruitment.player === 'HUMAN' ? 'You' : 'Bot'} · ${formatValue(recruitment.value)}`
                        : 'Not recruited'}
                    </strong>
                  </div>
                );
              })}
            </div>
            {game.outcome && <p>{outcomeText}</p>}
            <p className="muted">Closes in 5 seconds.</p>
          </div>
        )}
      </Modal>
      <Modal
        open={!!game?.outcome && !controller.turnRecap && dismissedOutcome !== game?.outcome}
        title={outcomeText}
        onClose={() => setDismissedOutcome(game?.outcome ?? null)}
        footer={
          <Button variant="primary" onClick={() => setDismissedOutcome(game?.outcome ?? null)}>
            Inspect the table
          </Button>
        }
      >
        <p>Result: {game?.outcome?.reason}. Start a new mission when you are ready.</p>
      </Modal>
    </div>
  );
}
