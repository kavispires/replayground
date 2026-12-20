import { tdImageUrl, useTdImage } from '@shared/tdImages';
import { Anchor, Eye, Fish, Layers2, LockKeyhole, Shield, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CSSProperties } from 'react';
import { BACKGROUND_IMAGE_ID, CARD_ARTWORK_IDS } from '../data/artwork';
import { CARDS, definition } from '../data/seasons';
import type { CardInstance } from '../engine/types';

const animals: Record<string, string> = {
  Caterpillar: '🐛',
  Skunk: '🦨',
  Dragonfly: '🪰',
  Bee: '🐝',
  Snail: '🐌',
  Ostrich: '🪶',
  Eagle: '🦅',
  Donkey: '🫏',
  Butterfly: '🦋',
  Dog: '🐕',
  Goat: '🐐',
  Sheep: '🐑',
  Camel: '🐪',
  Rabbit: '🐇',
  Horse: '🐎',
  Snake: '🐍',
  Elephant: '🐘',
  Rooster: '🐓',
  Cat: '🐈',
  Alligator: '🐊',
  Lion: '🦁',
  Monkey: '🐒',
  Pig: '🐖',
  Peacock: '🦚',
  Turkey: '🦃',
  Bull: '🐂',
  Tiger: '🐅',
  Deer: '🦌',
  Bear: '🐻',
  Cow: '🐄',
  Mosquito: '🦟',
  Spider: '🕷️',
  Grasshopper: '🦗',
  Ladybug: '🐞',
  Salamander: '🦎',
  Groundhog: '🦫',
  Rat: '🐀',
  Goldfish: '🐠',
  Mole: '🐾',
  Hen: '🐔',
  Starfish: '⭐',
  Raccoon: '🦝',
  Panther: '🐈‍⬛',
  Opossum: '🐾',
  Mongoose: '🐾',
  Capybara: '🦫',
  Crow: '🐦‍⬛',
  Coyote: '🐺',
  Clownfish: '🐠',
  Fox: '🦊',
  Crab: '🦀',
  Swordfish: '🐟',
  Gorilla: '🦍',
  Vulture: '🪶',
  Zebra: '🦓',
  Shark: '🦈',
  Rhinoceros: '🦏',
  Hippopotamus: '🦛',
  Sloth: '🦥',
  Moth: '🦋',
  Beetle: '🪲',
  Cricket: '🦗',
  Mantis: '🦗',
  Wasp: '🐝',
  Squirrel: '🐿️',
  Frog: '🐸',
  Beaver: '🦫',
  Penguin: '🐧',
  Otter: '🦦',
  Puffin: '🐧',
  Owl: '🦉',
  Turtle: '🐢',
  Ram: '🐏',
  Flamingo: '🦩',
  Pelican: '🪿',
  Walrus: '🦭',
  Kangaroo: '🦘',
  Hedgehog: '🦔',
  Wombat: '🦫',
  Wolf: '🐺',
  Cheetah: '🐆',
  Narwhal: '🐳',
  Octopus: '🐙',
  Giraffe: '🦒',
  Hyena: '🐾',
  Orca: '🐋',
  Panda: '🐼',
  'Red Panda': '🦝',
  'Polar Bear': '🐻‍❄️',
  'Grizzly Bear': '🐻',
  Lemming: '🐭',
  Baboon: '🐒',
  Tarsier: '🐒',
  Dodo: '🦤',
  Whale: '🐋',
  Chameleon: '🦎',
  Axolotl: '🦎',
  Platypus: '🦫',
  Tapir: '🐾',
  'Tasmania Devil': '🐾',
};
const cardColors: Record<string, string> = {
  Dog: '#817089',
  Camel: '#777aa0',
  Cow: '#b07b83',
  Turkey: '#a66c78',
  Monkey: '#608775',
  Peacock: '#347e7c',
  Tiger: '#b25443',
};
const colorsByCard: Record<string, string> = Object.fromEntries(
  CARDS.filter((card) => !card.isStarter).map((card, index) => [
    card.id,
    cardColors[card.name] ?? `hsl(${(index * 137.508) % 360} 30% ${42 + (index % 3) * 3}%)`,
  ]),
);
interface Props {
  card: CardInstance;
  concealed?: boolean;
  selected?: boolean;
  eligible?: boolean;
  score?: number;
  showScore?: boolean;
  onClick?: () => void;
  onPeek?: () => void;
  reducedMotion?: boolean;
  stackLabel?: boolean;
}
export function ToonCard({
  card,
  concealed = false,
  selected,
  eligible,
  score,
  showScore,
  onClick,
  onPeek,
  reducedMotion,
  stackLabel,
}: Props) {
  const data = definition(card);
  const artworkId = CARD_ARTWORK_IDS[data.imageId];
  const artworkUrl = tdImageUrl(artworkId);
  const {
    src: imageUrl,
    status: imageStatus,
    onLoad: onImageLoad,
    onError: onImageError,
  } = useTdImage(artworkId || BACKGROUND_IMAGE_ID);
  const imageFailed = imageStatus === 'error' || imageStatus === 'unconfigured';
  const faceUp = card.faceUp && !concealed;
  const bonus = data.ability?.params.bonus;
  const copyCard = data.ability?.type.startsWith('COPY_');
  const hasBonus =
    typeof bonus === 'number' && bonus > 0 && data.ability?.trigger === 'CHECK_FAME' && !copyCard;
  const displayedAbility = data.shortAbilityText ?? data.abilityText;
  const abilityText = hasBonus ? displayedAbility?.replace(/^\+\d+\s*/, '') : displayedAbility;
  const cardStyle: CSSProperties & { '--card-color': string } = {
    '--card-color': data.isStarter ? '#7b7b7b' : colorsByCard[data.id],
  };
  return (
    <motion.div
      layout
      layoutId={card.instanceId}
      className={`toon-card ${data.isStarter ? `starter-pack-${data.starterPack}` : data.isButtonCard ? 'button-card' : `season-${data.season}`} ${selected ? 'selected' : ''} ${eligible ? 'eligible' : ''}`}
      style={cardStyle}
      initial={reducedMotion ? false : { opacity: 0, y: 45, rotate: -5 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      exit={{ opacity: 0, y: -25, scale: 0.88, rotate: 6 }}
      transition={
        reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 24, mass: 0.85 }
      }
      whileHover={onClick && !reducedMotion ? { y: -7, scale: 1.035 } : undefined}
    >
      <motion.button
        type="button"
        className="card-flipper"
        onClick={onClick}
        disabled={!onClick}
        aria-label={
          faceUp
            ? `${data.name}, rank ${data.rank}, base fame ${copyCard ? 'copied' : data.baseFame}${eligible ? ', selectable target' : ''}`
            : 'Face-down card'
        }
        aria-pressed={onClick && eligible ? !!selected : undefined}
        initial={reducedMotion ? false : { rotateY: 180 }}
        animate={{ rotateY: faceUp ? 0 : 180 }}
        transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 130, damping: 19 }}
      >
        <span className="card-face card-front" aria-hidden={!faceUp}>
          <span className="card-art">
            {faceUp && imageUrl && !imageFailed && (
              <img
                className="card-background"
                src={imageUrl}
                alt=""
                onLoad={onImageLoad}
                onError={onImageError}
              />
            )}
            {stackLabel && <span className="stack-label">{data.name}</span>}
            {(!artworkUrl || imageFailed) && (
              <span className="portrait-ring">
                <span className="animal">{animals[data.name] ?? '✨'}</span>
              </span>
            )}
            {imageFailed && (
              <span
                className="art-status"
                title={
                  artworkUrl
                    ? `Artwork unavailable: ${artworkUrl}`
                    : imageStatus === 'unconfigured'
                      ? 'Set VITE__TD_BASE_URL and VITE__TD_IMAGES to load artwork'
                      : 'Default background unavailable; showing styled fallback'
                }
              >
                {artworkUrl ? 'Image unavailable' : 'Styled fallback'}
              </span>
            )}
            <span className="portrait-caption">
              <span className="rank">{data.rank}</span>
              <strong>{data.name}</strong>
              <span className="copy-count" title="Copies in the solo card set">
                <Layers2 size={9} />
                {data.isStarter ? (data.soloCount ?? data.count) : data.count}
              </span>
            </span>
          </span>
          {data.specialEffectText && (
            <span className="special-banner">
              <span className="keywords">
                {data.flags.cannotBeMoved && <Anchor size={12} aria-label="Cannot be moved" />}
                {data.flags.cannotBeFlipped && <Shield size={12} aria-label="Cannot be flipped" />}
                {data.flags.cannotBeDismissed && <LockKeyhole size={12} aria-label="Cannot be dismissed" />}
                {data.flags.cannotBeReturned && <span title="Cannot be returned">↩̸</span>}
                {data.tags.includes('FISH') && <Fish size={12} aria-label="Fish" />}
              </span>
              <span>{data.specialEffectText}</span>
            </span>
          )}
          <span className={`card-rules ${abilityText ? '' : 'score-only'}`}>
            <span className="base-fame" title={`Base fame: ${copyCard ? 'copied' : data.baseFame}`}>
              {copyCard ? '=' : data.baseFame}
            </span>
            {abilityText && (
              <span className="ability-copy">
                {hasBonus && <span className="bonus-fame">+{bonus}</span>}
                {abilityText.split(/(\bIF\b|\bPER\b)/).map((part, index) =>
                  part === 'IF' || part === 'PER' ? (
                    <strong key={index} className={`rule-keyword ${part.toLowerCase()}`}>
                      {part}
                    </strong>
                  ) : (
                    <span key={index}>{part}</span>
                  ),
                )}
              </span>
            )}
          </span>
          <span className="card-season">
            {data.isStarter
              ? `Starting Pack ${data.starterPack}`
              : data.isButtonCard
                ? 'Button'
                : data.isCameo
                  ? `Legendary · S${data.season}`
                  : `S${data.season}`}
          </span>
        </span>
        <span className="card-face card-back" aria-hidden={faceUp}>
          <span className="back-orbit">✦</span>
          <strong>
            CAST
            <br />
            TOONS
          </strong>
          <span>SOLO STUDIO</span>
        </span>
      </motion.button>
      <AnimatePresence initial={false}>
        {!faceUp && !concealed && onPeek && (
          <motion.button
            type="button"
            className="icon-button peek-button"
            aria-label="Peek at face-down card"
            title="Peek without waking this card"
            onClick={onPeek}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
          >
            <Eye size={16} />
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showScore && faceUp && (
          <motion.span
            className="fame-popup"
            initial={{ opacity: 0, y: 15, scale: 0.5 }}
            animate={{ opacity: 1, y: -12, scale: 1 }}
            exit={{ opacity: 0, y: -30 }}
            transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 250, damping: 18 }}
          >
            {(score ?? 0) >= 0 ? '+' : ''}
            {score ?? 0} <Star size={12} fill="currentColor" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
