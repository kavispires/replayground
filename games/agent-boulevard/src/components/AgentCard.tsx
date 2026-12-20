import { getTdImageConfig, type TdImageConfig, tdCardBackUrl, useTdImage } from '@shared/tdImages';
import clsx from 'clsx';
import { motion } from 'motion/react';
import type { CSSProperties } from 'react';
import type { CardDefinition, CardValue } from '../game/types';

export const formatValue = (value: CardValue): string =>
  typeof value === 'number' ? (value > 0 ? `+${value}` : String(value)) : value;

function Artwork({
  imageId,
  fallbackId,
  config,
}: {
  imageId: string | undefined;
  fallbackId?: string;
  config: TdImageConfig;
}) {
  const { src, status, usingFallback, onLoad, onError } = useTdImage(imageId, { fallbackId, config });
  return (
    <>
      {src ? (
        <img className="agent-card__art" src={src} alt="" onLoad={onLoad} onError={onError} />
      ) : (
        <span className="agent-card__art-status">
          {status === 'unconfigured' ? 'No artwork configured' : 'Artwork unavailable'}
        </span>
      )}
      {usingFallback && <span className="agent-card__art-status">Artwork failed; showing card back</span>}
    </>
  );
}

type AgentCardProps = {
  selected?: boolean;
  tier?: number;
  compact?: boolean;
  config?: TdImageConfig;
} & ({ hidden: true; card?: never } | { hidden?: false; card: CardDefinition });

export function AgentCard(props: AgentCardProps) {
  const config = props.config ?? getTdImageConfig();
  if (props.hidden) {
    const back = tdCardBackUrl(config);
    return (
      <div
        className={clsx('agent-card', 'agent-card--back', props.compact && 'agent-card--compact')}
        role="img"
        aria-label="Face-down card"
      >
        {back && <Artwork key={back} imageId="back-default" config={config} />}
        <span className="agent-card__seal" aria-hidden="true">
          AB
        </span>
        <span className="agent-card__back-label">CLASSIFIED</span>
      </div>
    );
  }
  const values = props.card.values.slice(0, Math.min(Math.max(props.card.quantity, 1), 3));
  const cardStyle: CSSProperties & { '--card-color': string } = {
    '--card-color': props.card.color,
  };
  const tierStyle: CSSProperties & { '--card-tier-count': number } = {
    '--card-tier-count': values.length,
  };
  return (
    <motion.div
      layout
      style={cardStyle}
      className={clsx(
        'agent-card',
        props.selected && 'agent-card--selected',
        props.compact && 'agent-card--compact',
      )}
    >
      <Artwork
        key={`${props.card.imageId ?? ''}:${tdCardBackUrl(config) ?? ''}`}
        imageId={props.card.imageId}
        fallbackId="back-default"
        config={config}
      />
      <h3 className="agent-card__name">{props.card.name}</h3>
      <div className="agent-card__tiers" style={tierStyle}>
        {values.map((value, index) => (
          <div
            key={['first', 'second', 'third'][index]}
            className={clsx('agent-card__tier', props.tier === index && 'agent-card__tier--active')}
          >
            <span>{['1st', '2nd', '3rd+'][index]}</span>
            <strong>{formatValue(value)}</strong>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
