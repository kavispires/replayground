/**
 * Main App component for Got Five! game
 */

import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useState } from 'react';
import GameTable from './components/board/GameTable';
import { Button } from './components/common/Button';
import { Card } from './components/common/Card';
import { ConfirmDialog } from './components/common/ConfirmDialog';
import { Toaster } from './components/common/Toaster';
import { message } from './components/common/toast';
import DeductionSheet from './components/ui/DeductionSheet';
import GameLog from './components/ui/GameLog';
import { getDotCountForTileNumber } from './engine/bots/deduction';
import { useGameStore } from './engine/store';
import { Color, GamePhase, TurnStage } from './engine/types';

function App() {
  const gameState = useGameStore();
  const [gameStarted, setGameStarted] = useState(gameState.gamePhase !== GamePhase.SETUP);
  const [guessMode, setGuessMode] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const handleStartGame = () => {
    gameState.initGame();
    setGuessMode(false);
    setGameStarted(true);
    message.success('Game started!');
  };

  const handleEndRound = () => {
    gameState.initGame();
    setGuessMode(false);
  };

  const handleResetGame = () => {
    setResetConfirmOpen(true);
  };

  const handleConfirmReset = () => {
    setResetConfirmOpen(false);
    gameState.resetGame();
    setGameStarted(false);
    setGuessMode(false);
    message.success('Game reset');
  };

  const handleGuessSubmit = (numbers: number[]) => {
    gameState.submitGuess(
      'player-human',
      numbers.map((number) => ({
        id: `guess-${number}`,
        number,
        color: Color.RED,
        dotCount: getDotCountForTileNumber(number),
      })),
    );
    setGuessMode(false);
  };

  const humanPlayer = gameState.players.find((player) => !player.isBot);
  const canStartGuess =
    gameState.currentPlayerId === humanPlayer?.id &&
    gameState.gamePhase === GamePhase.PLAYING &&
    gameState.turnStage === TurnStage.REVEAL;

  // Game Start Screen
  if (!gameStarted) {
    return (
      <AppLayout
        header={
          <>
            <h1 className={TITLE_CLASS}>Got Five!</h1>
            <p className="mt-1 text-sm text-white/80">A Deduction Board Game</p>
          </>
        }
        footer="Got Five! © 2024 | A Digital Adaptation"
      >
        <Card className="mx-auto my-[60px] max-w-[500px] rounded-xl p-10 text-center shadow-[0_4px_12px_rgba(0,0,0,0.15)] max-md:my-6 max-md:p-6">
          <h2 className="mb-3 font-bold text-[#333] text-[28px] max-md:text-xl">Welcome to Got Five!</h2>
          <p className="mb-6 text-[#666] text-base">
            Deduce your 5 hidden tiles by asking strategic questions against 3 AI opponents.
          </p>

          <Button variant="primary" size="large" block onClick={handleStartGame} className="mt-6">
            Start Game
          </Button>

          <div className="mt-8 text-left text-[#666] text-xs">
            <h4 className="mb-3 font-semibold text-[#333] text-sm">How to Play:</h4>
            <ul className="list-none p-0">
              {HOW_TO_PLAY.map((rule) => (
                <li
                  key={rule}
                  className="relative my-2 pl-5 leading-[1.6] before:absolute before:left-0 before:font-bold before:text-[#52c41a] before:content-['✓']"
                >
                  {rule}
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </AppLayout>
    );
  }

  // Main Game Screen
  return (
    <AppLayout
      game
      header={
        <>
          <h1 className={TITLE_CLASS}>Got Five!</h1>
          <Button variant="danger-ghost" onClick={handleResetGame}>
            Reset Game
          </Button>
        </>
      }
      footer="Got Five! © 2024 | Deduction • Strategy • Competition"
    >
      <div className="grid h-full w-full min-w-0 grid-cols-[minmax(0,1fr)_minmax(360px,420px)] gap-4 max-md:grid-cols-1 [&>*]:min-w-0">
        {/* Main game board */}
        <div>
          <GameTable
            onGameEnd={handleEndRound}
            guessMode={guessMode && canStartGuess}
            onGuessModeChange={(active) => setGuessMode(active && canStartGuess)}
          />
        </div>

        {/* Sidebar: Deduction sheet + history */}
        <div className="flex flex-col gap-4 overflow-y-auto">
          <DeductionSheet
            key={guessMode ? 'guess-mode' : 'deduction-mode'}
            matrix={gameState.getHumanDeductionMatrix()}
            turns={gameState.currentRound.turns}
            slotColors={humanPlayer?.rack.map((tile) => tile.color)}
            guessMode={guessMode && canStartGuess}
            onGuessSubmit={handleGuessSubmit}
            onMatrixChange={(newMatrix) => {
              gameState.updateHumanDeductionMatrix(newMatrix);
            }}
          />

          <GameLog rounds={gameState.roundHistory} currentRound={gameState.currentRound} />
        </div>
      </div>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset game?"
        content="This clears the saved game and starts over. This cannot be undone."
        okText="Reset"
        cancelText="Cancel"
        danger
        onOk={handleConfirmReset}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </AppLayout>
  );
}

const TITLE_CLASS =
  'm-0 font-bold text-[32px] text-white tracking-[-1.68px] max-[1200px]:text-2xl max-md:text-xl';

const HOW_TO_PLAY = [
  "You have 5 hidden tiles on your rack that you can't see",
  'Other players can see your tiles (and you can see theirs)',
  'On your turn, ask about a face-up tile in the center pool',
  'Ask to SORT: Where does this tile fit in your rack?',
  'Or ask to COMPARE: Does your tile in slot X have the same dot count?',
  'Use the answers to deduce your tiles and shout "Got Five!" when ready',
  'First person to guess correctly wins!',
];

interface AppLayoutProps {
  header: ReactNode;
  footer: ReactNode;
  game?: boolean;
  children: ReactNode;
}

function AppLayout({ header, footer, game = false, children }: AppLayoutProps) {
  return (
    <div
      className={clsx(
        'flex min-h-screen flex-col text-black/88 text-sm leading-[1.5714] [color-scheme:light] max-md:min-h-0',
        game ? 'bg-[#f0f2f5]' : 'bg-linear-135 from-[#f5f7fa] to-[#c3cfe2]',
      )}
    >
      <header
        className={clsx(
          'flex h-16 items-center justify-between bg-linear-135 from-[#667eea] to-[#764ba2] px-12 text-white shadow-[0_4px_12px_rgba(0,0,0,0.15)]',
          'max-[1200px]:px-6 max-md:h-auto max-md:flex-col max-md:items-start max-md:gap-2 max-md:px-4 max-md:py-3',
          game && 'rounded border-[#1890ff] border-b-2',
        )}
      >
        {header}
      </header>
      <main className={clsx('w-full flex-1 overflow-auto', game ? 'p-4' : 'p-6 max-[1200px]:p-4 max-md:p-3')}>
        {children}
      </main>
      <footer className="bg-black/65 px-6 py-4 text-center text-sm text-white/65">{footer}</footer>
      <Toaster />
    </div>
  );
}

export default App;
