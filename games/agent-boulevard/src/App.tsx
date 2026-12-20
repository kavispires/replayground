import { FlaskConical, ShieldCheck } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { ConfigurationStatus } from './components/ConfigurationStatus';
import { GameScreen } from './components/GameScreen';
import { SimulationScreen } from './components/SimulationScreen';
import { type CatalogResult, catalogResult } from './data/cards';
import { Tabs } from './ui/Tabs';

export default function App({ result = catalogResult }: { result?: CatalogResult }) {
  return (
    <MotionConfig reducedMotion="user">
      <main className="app-shell mx-auto max-w-[1480px] text-sm/[1.5715] text-ink-soft">
        <header className="app-header flex items-center gap-5 pb-[30px]">
          <div
            className="brand-mark grid size-16 shrink-0 -rotate-8 place-items-center rounded-full border border-[#879f7f] font-serif text-[23px] text-focus"
            aria-hidden="true"
          >
            AB
          </div>
          <div>
            <span className="eyebrow">A GAME OF BLUFFS & PURSUIT</span>
            <h1 className="mt-[5px] mb-0 font-serif text-[clamp(30px,4vw,50px)] tracking-[-2px]">
              Agent Boulevard<span className="text-lime">.</span>
            </h1>
          </div>
          <span className="edition-label ml-auto text-right text-[10px]/[1.8] tracking-[2px] text-[#a4b5aa]">
            STANDARD MODE
            <br />
            LOCAL OPERATIONS
          </span>
        </header>
        <ConfigurationStatus result={result} />
        <Tabs
          items={[
            {
              key: 'game',
              label: (
                <>
                  <ShieldCheck aria-hidden="true" className="size-3.5" /> Play a mission
                </>
              ),
              children: <GameScreen result={result} />,
            },
            {
              key: 'simulation',
              label: (
                <>
                  <FlaskConical aria-hidden="true" className="size-3.5" /> Bot laboratory
                </>
              ),
              children: <SimulationScreen result={result} />,
            },
          ]}
        />
        <footer className="mt-10 border-t border-panel-line px-0 pt-5 pb-1 text-center text-[11px] tracking-[0.5px] text-[#9eb0a3]">
          Your browser. Your cards. No hidden-information shortcuts.
        </footer>
      </main>
    </MotionConfig>
  );
}
