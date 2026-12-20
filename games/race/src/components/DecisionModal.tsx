import { getCharacter } from '../data/characters';
import { useGameStore } from '../store/gameStore';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

export default function DecisionModal() {
  const pendingDecision = useGameStore((s) => s.pendingDecision);
  const resolveDecision = useGameStore((s) => s.resolveDecision);

  if (!pendingDecision) return null;
  const characterName = getCharacter(pendingDecision.characterId)?.name ?? pendingDecision.characterId;

  return (
    <Modal title={`${characterName}'s decision`}>
      <p className="mb-4">{pendingDecision.message}</p>
      <div className="flex w-full flex-col gap-2">
        {pendingDecision.options.map((opt) => (
          <Button
            key={opt.value}
            variant="primary"
            block
            multiline
            onClick={() => resolveDecision(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>
    </Modal>
  );
}
