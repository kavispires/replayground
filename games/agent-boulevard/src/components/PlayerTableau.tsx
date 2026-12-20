import { type CardDefinition, countRecruited, type PlayerState } from '../game/types';
import { Empty } from '../ui/Empty';
import { Tag } from '../ui/Tag';
import { AgentCard } from './AgentCard';

export function PlayerTableau({
  player,
  catalog,
  label,
}: {
  player: PlayerState | null;
  catalog: CardDefinition[];
  label: string;
}) {
  const entries = catalog.filter((card) => player && countRecruited(player, card.id) > 0);
  return (
    <section className="tableau panel p-5">
      <div className="section-heading">
        <h2>{label} recruits</h2>
        <Tag>{player?.recruited.length ?? 0} agents</Tag>
      </div>
      {entries.length ? (
        <div className="grid grid-cols-4 gap-1.5">
          {entries.map((card) => {
            const count = player ? countRecruited(player, card.id) : 0;
            return (
              <div className="tableau__entry" key={card.id}>
                <AgentCard card={card} compact tier={Math.min(count - 1, 2)} />
                <span className="text-[10px] text-[#c1cdbd]">{count} recruited</span>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty description="No agents recruited yet" />
      )}
    </section>
  );
}
