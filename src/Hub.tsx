import { ArrowRight, Dices } from 'lucide-react';
import { ARCADEGROUND_URL, type GameEntry, games, gameUrl } from './games';

function GameCard({ game }: { game: GameEntry }) {
  return (
    <a
      href={gameUrl(game.id)}
      className="group relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-6 shadow-lg transition hover:-translate-y-1 hover:border-white/25 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      style={{ '--accent': game.accent } as React.CSSProperties}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-(--accent)" />
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{game.title}</h2>
        <p className="mt-1 text-xs tracking-widest text-white/50 uppercase">Inspired by {game.inspiredBy}</p>
      </div>
      <p className="flex-1 text-white/80">{game.tagline}</p>
      <ul className="flex flex-wrap gap-2" aria-label="Tags">
        {game.tags.map((tag) => (
          <li key={tag} className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/70">
            {tag}
          </li>
        ))}
      </ul>
      <span className="flex items-center gap-2 font-medium text-(--accent)">
        Play <ArrowRight aria-hidden="true" className="size-4 transition group-hover:translate-x-1" />
      </span>
    </a>
  );
}

export function Hub() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-10 px-6 py-12 font-sans">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Dices aria-hidden="true" className="size-10 text-violet-300" />
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Replayground</h1>
        </div>
        <p className="max-w-2xl text-lg text-white/70">
          Solo remakes of tabletop and card games, rebuilt with Copilot just for fun. Pick a game and play
          against the bots.
        </p>
      </header>
      <section aria-label="Games" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {games.map((game) => (
          <GameCard key={game.id} game={game} />
        ))}
      </section>
      <footer className="mt-auto flex flex-col gap-2 text-sm text-white/40">
        <p>
          Looking for arcade games?{' '}
          <a href={ARCADEGROUND_URL} className="text-white/70 underline hover:text-white">
            Visit Arcadeground
          </a>
          .
        </p>
        <p>
          Fan-made recreations for personal play. All original games belong to their designers and publishers.
        </p>
      </footer>
    </main>
  );
}
