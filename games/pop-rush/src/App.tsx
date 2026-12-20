import { HubLink } from '@shared/HubLink';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SoundEngine } from './audio/soundEngine';
import { STAGES } from './engine/stages';
import type { GameEvent, GameMode, HudSnapshot } from './engine/types';
import { useSaveStore } from './state/useSaveStore';
import { GameCanvas } from './ui/GameCanvas';
import { GameHud } from './ui/GameHud';
import { GameController, type SessionOptions } from './ui/gameController';
import { HowToPlay, PhaseOverlay, TitleScreen } from './ui/Menus';
import { TouchControls } from './ui/TouchControls';

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    list.addEventListener('change', update);
    update();
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

type Session = SessionOptions & { id: number };

export function App() {
  const save = useSaveStore();
  const [session, setSession] = useState<Session | null>(null);
  const [showHowTo, setShowHowTo] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [stageBonus, setStageBonus] = useState(0);
  const [newRecord, setNewRecord] = useState(false);
  const sessionCount = useRef(0);

  const sound = useMemo(() => new SoundEngine(), []);
  sound.muted = save.muted;
  useEffect(() => () => sound.dispose(), [sound]);

  const controller = useMemo(() => (session ? new GameController(session) : null), [session]);

  const coarsePointer = useMediaQuery('(pointer: coarse)');
  const shortLandscape = useMediaQuery('(orientation: landscape) and (max-height: 520px)');

  const start = useCallback(
    (mode: GameMode, stageIndex: number) => {
      sound.unlock();
      sessionCount.current += 1;
      setHud(null);
      setNewRecord(false);
      setSession({
        mode,
        stageIndex,
        seed: `${Date.now()}-${sessionCount.current}`,
        id: sessionCount.current,
      });
    },
    [sound],
  );

  const onEvents = useCallback(
    (events: GameEvent[]) => {
      if (!controller) return;
      const { state } = controller;
      const store = useSaveStore.getState();
      for (const event of events) {
        if (event.type === 'stage_clear') {
          setStageBonus(event.bonus);
          store.reachStage(Math.min(STAGES.length - 1, state.stageIndex + 1));
        } else if (event.type === 'game_over' || event.type === 'victory') {
          if (event.type === 'victory') store.completeTour();
          setNewRecord(store.recordRun(state.mode, state.score, state.panic.level));
        }
      }
    },
    [controller],
  );

  if (!session || !controller) {
    return (
      <>
        <TitleScreen
          save={save}
          onStart={start}
          onHowTo={() => setShowHowTo(true)}
          onToggleMute={() => {
            sound.unlock();
            save.toggleMute();
          }}
        />
        {showHowTo && <HowToPlay onClose={() => setShowHowTo(false)} />}
        <HubLink />
      </>
    );
  }

  /** A Tour game over continues from that stage with a fresh score; a victory starts over from stage 1. */
  const retry = () => {
    if (session.mode === 'panic' || hud?.phase === 'victory') start(session.mode, 0);
    else if (hud?.phase === 'game_over') start('tour', controller.state.stageIndex);
    else start('tour', session.stageIndex);
  };

  return (
    <main
      className={`flex h-dvh flex-col items-center gap-2 overflow-hidden p-2 sm:p-4 ${
        coarsePointer && shortLandscape ? 'pr-32! pl-52!' : ''
      }`}
      onPointerDown={() => sound.unlock()}
    >
      <GameCanvas
        key={session.id}
        controller={controller}
        sound={sound}
        onHud={setHud}
        onEvents={onEvents}
        footer={
          hud && (
            <GameHud
              hud={hud}
              highScore={save.highScores[session.mode]}
              muted={save.muted}
              onToggleMute={save.toggleMute}
              onPause={() => controller.pause()}
            />
          )
        }
      >
        {hud && (
          <PhaseOverlay
            hud={hud}
            stageHint={STAGES[hud.stageIndex].hint}
            stageBonus={stageBonus}
            newRecord={newRecord}
            onResume={() => controller.resume()}
            onRetry={retry}
            onMenu={() => setSession(null)}
          />
        )}
      </GameCanvas>
      {coarsePointer && (
        <TouchControls controller={controller} onPress={() => sound.unlock()} overlay={shortLandscape} />
      )}
    </main>
  );
}
