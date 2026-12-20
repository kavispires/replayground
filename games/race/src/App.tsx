import { Volume2, VolumeX } from 'lucide-react';
import DecisionModal from './components/DecisionModal';
import DraftScreen from './components/DraftScreen';
import FinalScreen from './components/FinalScreen';
import RaceResultScreen from './components/RaceResultScreen';
import RaceScreen from './components/RaceScreen';
import RevealScreen from './components/RevealScreen';
import SecretSelectScreen from './components/SecretSelectScreen';
import SetupScreen from './components/SetupScreen';
import { Button } from './components/ui/Button';
import { Popconfirm } from './components/ui/Popconfirm';
import { isNarrationSupported } from './narration/narrator';
import { useGameStore } from './store/gameStore';
import './App.css';

function App() {
  const phase = useGameStore((s) => s.phase);
  const restart = useGameStore((s) => s.restart);
  const narrationEnabled = useGameStore((s) => s.narrationEnabled);
  const toggleNarration = useGameStore((s) => s.toggleNarration);

  return (
    <div className="app-shell">
      {phase !== 'setup' && phase !== 'final' && (
        <div className="fixed top-3 right-3 z-[1000] flex gap-2">
          {isNarrationSupported() && (
            <Button
              size="small"
              variant={narrationEnabled ? 'primary' : 'default'}
              onClick={() => toggleNarration()}
              title="Narrate the race aloud"
            >
              {narrationEnabled ? (
                <>
                  <Volume2 className="size-3.5" aria-hidden /> Narration on
                </>
              ) : (
                <>
                  <VolumeX className="size-3.5" aria-hidden /> Narration off
                </>
              )}
            </Button>
          )}
          <Popconfirm
            title="Reset game?"
            description="This will end the current game and return to the home screen."
            onConfirm={() => restart()}
            okText="Reset"
            cancelText="Cancel"
          >
            {(triggerProps) => (
              <Button danger size="small" {...triggerProps}>
                Reset
              </Button>
            )}
          </Popconfirm>
        </div>
      )}
      {phase === 'setup' && <SetupScreen />}
      {phase === 'draft' && <DraftScreen />}
      {phase === 'secret-select' && <SecretSelectScreen />}
      {phase === 'reveal' && <RevealScreen />}
      {phase === 'race' && <RaceScreen />}
      {phase === 'race-result' && <RaceResultScreen />}
      {phase === 'final' && <FinalScreen />}
      <DecisionModal />
    </div>
  );
}

export default App;
