import { useMemo } from 'react';
import { getCharacter } from '../data/characters';
import { useGameStore } from '../store/gameStore';
import ActionLog from './ActionLog';
import { Button } from './ui/Button';
import { type Column, Table } from './ui/Table';
import { Paragraph, Title } from './ui/Typography';

interface ResultRow {
  id: string;
  name: string;
  raceChips: string;
  raceChipsPoints: number;
  score: number;
}

const COLUMNS: Column<ResultRow>[] = [
  { key: 'name', title: 'Player', render: (r) => r.name, sorter: (a, b) => a.name.localeCompare(b.name) },
  {
    key: 'raceChips',
    title: 'Chips this race',
    render: (r) => r.raceChips,
    sorter: (a, b) => a.raceChipsPoints - b.raceChipsPoints,
    defaultSortOrder: 'descend',
  },
  { key: 'score', title: 'Total score', render: (r) => r.score, sorter: (a, b) => a.score - b.score },
];

export default function RaceResultScreen() {
  const lastRaceResult = useGameStore((s) => s.lastRaceResult);
  const players = useGameStore((s) => s.players);
  const raceIndex = useGameStore((s) => s.raceIndex);
  const actionLog = useGameStore((s) => s.actionLog);
  const proceedToNextRace = useGameStore((s) => s.proceedToNextRace);

  // The race-start marker log entry (pushed in startRace/reveal) tells us where this
  // race's portion of the cumulative action log begins, so we can show just its history here.
  const raceLogEntries = useMemo(() => {
    const marker = `Race ${raceIndex + 1} on`;
    const startIdx = actionLog.findIndex((e) => e.message.startsWith(marker));
    return startIdx === -1 ? actionLog : actionLog.slice(startIdx);
  }, [actionLog, raceIndex]);

  const data: ResultRow[] = players.map((p) => {
    const raceChips = p.chips.filter((c) => c.raceIndex === raceIndex);
    return {
      id: p.id,
      name: p.name,
      raceChips: raceChips.map((c) => `${c.type} (+${c.points})`).join(', ') || '—',
      raceChipsPoints: raceChips.reduce((a, c) => a + c.points, 0),
      score: p.score,
    };
  });

  return (
    <div className="screen-center">
      <Title level={3}>Race {raceIndex + 1} Results</Title>
      {lastRaceResult?.first && (
        <Paragraph>
          🥇 {getCharacter(lastRaceResult.first)?.name} takes gold!
          {lastRaceResult.second && <> 🥈 {getCharacter(lastRaceResult.second)?.name} takes silver.</>}
        </Paragraph>
      )}
      <Table columns={COLUMNS} data={data} rowKey={(r) => r.id} size="small" />
      <div className="mt-4">
        <ActionLog entries={raceLogEntries} title={`Race ${raceIndex + 1} Log`} />
      </div>
      <Button variant="primary" size="large" className="mt-4" onClick={() => proceedToNextRace()}>
        {raceIndex + 1 >= 4 ? 'See Final Results' : 'Next Race →'}
      </Button>
    </div>
  );
}
