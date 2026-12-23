import { HubLink } from '@shared/HubLink';
import { RotateCw, X } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CustomPizzaContext } from './art/ToppingIcon';
import { sound } from './audio/soundEngine';
import { CITIES } from './engine/cities';
import { MASTER_CHEF_BONUS } from './engine/constants';
import { unlockChoices } from './engine/progression';
import type { DaySetup } from './engine/simulation';
import { CUSTOM_PREFIX, clampLevel } from './engine/toppings';
import type { CustomPizza, ToppingLevel } from './engine/types';
import { designerUnlocked, useSaveStore } from './state/useSaveStore';
import { useSessionStore } from './state/useSessionStore';
import { BonusDecorate } from './ui/BonusDecorate';
import { GameStage } from './ui/GameStage';
import {
  CityMap,
  DailyReport,
  DayFailed,
  HowToPlay,
  KitchenSetup,
  TitleScreen,
  UnlockScreen,
} from './ui/Menus';
import { defaultCustomPizza, PizzaDesigner } from './ui/PizzaDesigner';

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

interface UnlockInfo {
  options: string[];
  masterChef: boolean;
  cityTotal: number;
  isRecord: boolean;
}

function defaultAssignment(count: number, saved: string[] | undefined, options: string[]): string[] {
  const result: string[] = [];
  for (const id of saved ?? []) {
    if (result.length < count && options.includes(id) && !result.includes(id)) result.push(id);
  }
  for (const id of options) {
    if (result.length >= count) break;
    if (!result.includes(id)) result.push(id);
  }
  return result;
}

export function App() {
  const session = useSessionStore();
  const save = useSaveStore();
  const [showHowTo, setShowHowTo] = useState(false);
  const [assignment, setAssignment] = useState<string[]>([]);
  const [unlockInfo, setUnlockInfo] = useState<UnlockInfo | null>(null);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const portraitPhone = useMediaQuery('(orientation: portrait) and (max-width: 760px)');

  const designerReady = designerUnlocked(save.ownedToppings);
  const customById = useMemo(
    () =>
      Object.fromEntries(save.customPizzas.map((p) => [`${CUSTOM_PREFIX}${p.id}`, p])) as Record<
        string,
        CustomPizza
      >,
    [save.customPizzas],
  );
  const customNames = useMemo(
    () => Object.fromEntries(Object.entries(customById).map(([id, p]) => [id, p.name])),
    [customById],
  );
  const kitchenOptions = useMemo(
    () => [...save.ownedToppings, ...(designerReady ? Object.keys(customById) : [])],
    [save.ownedToppings, customById, designerReady],
  );
  const levels = useMemo(() => {
    const result: Record<string, number> = {};
    for (const id of kitchenOptions) result[id] = clampLevel(save.toppingLevels[id]);
    return result;
  }, [kitchenOptions, save.toppingLevels]);

  const city = CITIES[session.cityIndex];

  useEffect(() => {
    if (designerReady && save.customPizzas.length === 0) save.saveCustomPizza(defaultCustomPizza());
  }, [designerReady, save]);

  useEffect(() => {
    sound.muted = save.muted;
  }, [save.muted]);

  useEffect(() => {
    if (session.screen !== 'kitchen_setup') return;
    setAssignment(defaultAssignment(city.kitchenSlots.length, save.kitchenSetups[city.id], kitchenOptions));
  }, [session.screen, city, kitchenOptions, save.kitchenSetups]);

  const assign = (slot: number, id: string) => {
    const next = [...assignment];
    const other = next.indexOf(id);
    if (other >= 0) next[other] = next[slot];
    next[slot] = id;
    setAssignment(next);
    save.saveKitchenSetup(city.id, next);
  };

  const daySetup: DaySetup = {
    mode: session.mode,
    cityIndex: session.cityIndex,
    dayNumber: session.dayNumber,
    kitchenToppings: assignment,
    toppingLevels: Object.fromEntries(
      assignment.map((id) => [id, clampLevel(save.toppingLevels[id]) as ToppingLevel]),
    ),
    toppingColors: Object.fromEntries(Object.keys(customById).map((id) => [id, '#E8553D'])),
  };

  const finishBonus = (score: number) => {
    const options = unlockChoices(session.cityIndex, save.ownedToppings);
    const masterChef = options.length === 0;
    const cityTotal =
      session.dayResults.reduce((sum, r) => sum + r.total, 0) + score + (masterChef ? MASTER_CHEF_BONUS : 0);
    const isRecord = save.recordCity(session.mode, city.id, session.cityIndex, cityTotal);
    setUnlockInfo({ options, masterChef, cityTotal, isRecord });
    session.finishBonus(score);
  };

  const inStage = session.screen === 'playing' || session.screen === 'bonus';
  let content: React.ReactNode = null;
  switch (session.screen) {
    case 'title':
      content = (
        <TitleScreen
          ownedCount={save.ownedToppings.length}
          unlockedCity={save.unlockedCity}
          designerReady={designerReady}
          onMode={session.chooseMode}
          onHowTo={() => setShowHowTo(true)}
          onDesigner={session.openDesigner}
          onReset={() => {
            save.resetProgress();
            session.go('title');
          }}
        />
      );
      break;
    case 'city_map':
      content = (
        <CityMap
          mode={session.mode}
          unlockedCity={save.unlockedCity}
          bestScores={save.bestCityScores[session.mode]}
          onMode={session.chooseMode}
          onCity={session.startCity}
          onBack={() => session.go('title')}
        />
      );
      break;
    case 'kitchen_setup':
      content = (
        <KitchenSetup
          mode={session.mode}
          cityIndex={session.cityIndex}
          dayNumber={session.dayNumber}
          assignment={assignment}
          options={kitchenOptions}
          levels={levels}
          customNames={customNames}
          designerReady={designerReady}
          onAssign={assign}
          onStart={session.startDay}
          onBack={() => session.go('city_map')}
          onDesigner={session.openDesigner}
        />
      );
      break;
    case 'playing':
      content = (
        <GameStage
          key={session.runKey}
          setup={daySetup}
          customNames={customNames}
          muted={save.muted}
          coach={session.mode === 'speed' && session.cityIndex === 0 && session.dayNumber === 1}
          onToggleMute={save.toggleMute}
          onFinish={(result, outcome) => {
            save.applyDayResult(result);
            session.finishDay(result, outcome);
          }}
          onQuit={() => session.go('kitchen_setup')}
        />
      );
      break;
    case 'report':
      content = session.lastResult && (
        <DailyReport result={session.lastResult} customNames={customNames} onNext={session.nextDay} />
      );
      break;
    case 'failed':
      content = session.lastResult && (
        <DayFailed
          result={session.lastResult}
          onRetry={() => session.go('kitchen_setup')}
          onTowns={() => session.go('city_map')}
        />
      );
      break;
    case 'bonus':
      content = (
        <BonusDecorate cityIndex={session.cityIndex} owned={save.ownedToppings} onDone={finishBonus} />
      );
      break;
    case 'unlock':
      content = unlockInfo && (
        <UnlockScreen
          cityIndex={session.cityIndex}
          dayTotals={session.dayResults.map((r) => r.total)}
          bonusScore={session.bonusScore}
          masterChef={unlockInfo.masterChef}
          cityTotal={unlockInfo.cityTotal}
          isRecord={unlockInfo.isRecord}
          options={unlockInfo.options}
          onPick={(id) => {
            if (id) save.unlockTopping(id);
            session.go('city_map');
          }}
        />
      );
      break;
    case 'designer':
      content = (
        <PizzaDesigner
          owned={save.ownedToppings}
          pizzas={save.customPizzas}
          onSave={save.saveCustomPizza}
          onDelete={save.deleteCustomPizza}
          onBack={() => session.go(session.designerReturn)}
        />
      );
      break;
  }

  return (
    <CustomPizzaContext.Provider value={customById}>
      <div onPointerDown={() => sound.unlock()}>
        {inStage ? (
          <main className="flex h-dvh flex-col items-center gap-2 overflow-hidden p-2 sm:p-4">
            {portraitPhone && !rotateDismissed && (
              <div className="flex w-full items-center gap-2 rounded-xl bg-cream/10 px-3 py-2 text-sm font-semibold">
                <RotateCw size={18} className="shrink-0 text-crust" />
                Rotate your phone for a bigger view.
                <button
                  type="button"
                  className="ml-auto grid h-7 w-7 place-items-center rounded-full hover:bg-cream/15"
                  onClick={() => setRotateDismissed(true)}
                  aria-label="Dismiss"
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {content}
          </main>
        ) : (
          content
        )}
        {(session.screen === 'title' || session.screen === 'city_map') && <HubLink />}
        {showHowTo && <HowToPlay onClose={() => setShowHowTo(false)} />}
      </div>
    </CustomPizzaContext.Provider>
  );
}
