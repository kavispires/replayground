import { useEffect, useState } from 'react';
import { Button } from './components/Button';
import { CompactProposalBar } from './components/CompactProposalBar';
import { EndGameModal } from './components/EndGameModal';
import { FinalGuessModal } from './components/FinalGuessModal';
import { HeaderBar } from './components/HeaderBar';
import { HelpModal } from './components/HelpModal';
import { HistoryTable } from './components/HistoryTable';
import { MachineHub } from './components/MachineHub';
import { Modal } from './components/Modal';
import { NewGameModal } from './components/NewGameModal';
import { NoteSheet } from './components/NoteSheet';
import { ProposalPicker } from './components/ProposalPicker';
import { StatsModal } from './components/StatsModal';
import { VerifierBoard } from './components/VerifierBoard';
import { handicapSlots, MAX_QUESTIONS_PER_ROUND, questionsLeft } from './state/gameReducer';
import { todayKey, useGameStore } from './state/useGameStore';
import { useParScore } from './state/useParScore';

type Dialog = 'new' | 'guess' | 'end' | 'stats' | 'help' | 'empty-round' | null;
type Tab = 'history' | 'notes';

export function App() {
  const game = useGameStore((store) => store.game);
  const stats = useGameStore((store) => store.stats);
  const dispatch = useGameStore((store) => store.dispatch);
  const newGame = useGameStore((store) => store.newGame);
  const parError = useParScore(game.puzzle, dispatch);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [tab, setTab] = useState<Tab>('history');
  const today = todayKey();

  useEffect(() => {
    if (game.status !== 'playing') setDialog('end');
  }, [game.status]);

  const close = () => setDialog(null);
  const slotsTotal = MAX_QUESTIONS_PER_ROUND - handicapSlots(game);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1400px] flex-col gap-5 px-3 pt-4 pb-36 sm:px-6 lg:pb-16">
      <HeaderBar
        game={game}
        parError={parError}
        onToggleAssist={() => dispatch({ type: 'TOGGLE_AUTO_ASSIST' })}
        onNewGame={() => setDialog('new')}
        onStats={() => setDialog('stats')}
        onHelp={() => setDialog('help')}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <VerifierBoard game={game} dispatch={dispatch} />
        <aside className="flex flex-col gap-4">
          <MachineHub
            active={game.puzzle.verifiers.map((v) => v.label)}
            answers={game.currentRoundQuestions}
            slotsLeft={Math.max(0, questionsLeft(game))}
            slotsTotal={slotsTotal}
          />
          <div className="hidden lg:block">
            <ProposalPicker
              game={game}
              dispatch={dispatch}
              onEndEmptyRound={() => setDialog('empty-round')}
              onGuess={() => setDialog('guess')}
            />
          </div>
          <div
            className="flex gap-1 rounded-xl bg-black/20 p-1 lg:hidden"
            role="tablist"
            aria-label="Board panels"
          >
            {(['history', 'notes'] as Tab[]).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold capitalize ${tab === value ? 'bg-paper text-navy' : 'text-white'}`}
              >
                {value === 'notes' ? 'Note sheet' : 'History'}
              </button>
            ))}
          </div>
          <div className={tab === 'history' ? '' : 'hidden lg:block'}>
            <HistoryTable game={game} />
          </div>
          <div className={tab === 'notes' ? '' : 'hidden lg:block'}>
            <NoteSheet game={game} dispatch={dispatch} />
          </div>
        </aside>
      </div>

      <CompactProposalBar
        game={game}
        dispatch={dispatch}
        onEndEmptyRound={() => setDialog('empty-round')}
        onGuess={() => setDialog('guess')}
      />
      <NewGameModal
        open={dialog === 'new'}
        dailyDone={!!stats.daily[today]}
        onClose={close}
        onStart={(options) => {
          newGame(options);
          close();
        }}
      />
      {dialog === 'guess' && (
        <FinalGuessModal
          open
          initial={game.currentProposal}
          digitEliminated={game.notes.digitEliminated}
          onCancel={close}
          onSubmit={(guess) => dispatch({ type: 'SUBMIT_GUESS', guess })}
        />
      )}
      <EndGameModal
        game={game}
        open={dialog === 'end' && game.status !== 'playing'}
        onClose={close}
        onNewGame={() => setDialog('new')}
      />
      <StatsModal open={dialog === 'stats'} stats={stats} today={today} onClose={close} />
      <HelpModal open={dialog === 'help'} onClose={close} />
      <Modal
        open={dialog === 'empty-round'}
        title="End a round without questions?"
        onClose={close}
        footer={
          <>
            <Button onClick={close}>Keep this round</Button>
            <Button
              variant="primary"
              onClick={() => {
                dispatch({ type: 'END_ROUND', force: true });
                close();
              }}
            >
              End round
            </Button>
          </>
        }
      >
        <p className="text-sm">
          You haven't asked any verifier this round. Ending it still counts as a round.
        </p>
      </Modal>
    </main>
  );
}
