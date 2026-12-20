import { useGameStore } from '../store/gameStore';
import { Button } from './ui/Button';
import { type Column, Table } from './ui/Table';
import { Title } from './ui/Typography';

interface FinalRow {
  id: string;
  rank: number;
  name: string;
  score: number;
}

const COLUMNS: Column<FinalRow>[] = [
  { key: 'rank', title: 'Rank', render: (r) => r.rank },
  { key: 'name', title: 'Player', render: (r) => r.name },
  { key: 'score', title: 'Final Score', render: (r) => r.score },
];

export default function FinalScreen() {
  const players = useGameStore((s) => s.players); // already sorted by score desc
  const restart = useGameStore((s) => s.restart);

  const data = players.map((p, i) => ({ id: p.id, rank: i + 1, name: p.name, score: p.score }));

  return (
    <div className="screen-center">
      <Title level={2}>🏆 {players[0]?.name} wins Crazy Race!</Title>
      <Table columns={COLUMNS} data={data} rowKey={(r) => r.id} />
      <Button variant="primary" size="large" className="mt-4" onClick={() => restart()}>
        Play Again
      </Button>
    </div>
  );
}
