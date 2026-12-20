import { useState } from 'react';
import { CHARACTERS } from '../data/characters';
import { buildTracks, DEFAULT_TRACK_LENGTH, TRACK_LENGTH_OPTIONS } from '../data/tracks';
import { useGameStore } from '../store/gameStore';
import CharacterIcon from './CharacterIcon';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Field, inputClasses, Segmented } from './ui/Form';
import { Tag } from './ui/Tag';
import { Tooltip } from './ui/Tooltip';
import { Paragraph, Space, Title } from './ui/Typography';

const MAX_AI_OPPONENTS = 11; // + the human player = 12 total

export default function SetupScreen() {
  const startGame = useGameStore((s) => s.startGame);
  const [humanName, setHumanName] = useState('You');
  const [aiCount, setAiCount] = useState(3);
  const [trackLength, setTrackLength] = useState<number>(DEFAULT_TRACK_LENGTH);

  const previewTracks = buildTracks(trackLength);

  return (
    <div className="screen-center">
      <Card className="w-full max-w-[640px]">
        <Title level={2}>Crazy Race</Title>
        <Paragraph>
          Draft racers, keep their abilities secret, and win chips across four races. Set up your solo game
          against AI opponents below.
        </Paragraph>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startGame(humanName, aiCount, trackLength);
          }}
        >
          <Field label="Your name" htmlFor="race-human-name">
            <input
              id="race-human-name"
              className={inputClasses}
              value={humanName}
              onChange={(e) => setHumanName(e.target.value)}
              maxLength={20}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field
              label="Number of AI opponents"
              htmlFor="race-ai-count"
              extra={`Up to ${MAX_AI_OPPONENTS} opponents (${MAX_AI_OPPONENTS + 1} players total).`}
            >
              <input
                id="race-ai-count"
                type="number"
                className={inputClasses}
                min={1}
                max={MAX_AI_OPPONENTS}
                value={aiCount}
                onChange={(e) =>
                  setAiCount(Math.min(MAX_AI_OPPONENTS, Math.max(1, Math.trunc(Number(e.target.value)) || 1)))
                }
              />
            </Field>
            <Field label="Track length" extra="How many spaces each race's track has.">
              <Segmented<number>
                ariaLabel="Track length"
                options={TRACK_LENGTH_OPTIONS}
                value={trackLength}
                onChange={(v) => setTrackLength(v)}
              />
            </Field>
          </div>
          <Button type="submit" variant="primary" block size="large">
            Start Game
          </Button>
        </form>

        <Title level={4} className="mt-8">
          Races in this game
        </Title>
        <ul className="text-sm text-black/88">
          {previewTracks.map((track, i) => (
            <li key={track.id} className="border-b border-[#f0f0f0] px-4 py-2 text-left last:border-b-0">
              <Space>
                <Tag>{`Race ${i + 1}`}</Tag>
                <span>{track.name}</span>
                <Tag>{`${track.length} spaces`}</Tag>
                {track.hazardous ? <Tag color="volcano">Hazards</Tag> : <Tag color="green">Calm</Tag>}
              </Space>
            </li>
          ))}
        </ul>

        <Title level={4} className="mt-8">
          Racers in this game ({CHARACTERS.length})
        </Title>
        <Paragraph secondary className="-mt-2">
          Hover a racer to see their ability. Everyone drafts from this roster and keeps their picks secret
          until each race starts.
        </Paragraph>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2">
          {[...CHARACTERS]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) => (
              <Tooltip key={c.id} title={`${c.name}: ${c.description}`}>
                <div className="flex cursor-help flex-col items-center gap-1">
                  <CharacterIcon characterId={c.id} size={40} />
                  <span className="text-center text-[11px] leading-[1.1] text-black/88">{c.name}</span>
                </div>
              </Tooltip>
            ))}
        </div>
      </Card>
    </div>
  );
}
