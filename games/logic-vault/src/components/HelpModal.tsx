import { Modal } from './Modal';
import { ShapeText } from './Shape';

export function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} wide title="How to play" onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm leading-relaxed">
        <p>
          <ShapeText text="Find the secret three-digit code ▲ ■ ●, each digit from 1 to 5." /> Each verifier
          secretly checks <strong>one</strong> rule from its card. The rules together have exactly one
          solution, and every verifier is needed to reach it.
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Pick a proposal code.</li>
          <li>
            Ask up to <strong>three</strong> verifiers. A verifier says ✓ if your proposal passes its hidden
            rule, ✗ if not — it does not compare it with the secret code. Asking locks your proposal for the
            round.
          </li>
          <li>Cross out rules and digits on the board and note sheet, then end the round.</li>
          <li>Guess the code whenever you are sure. One wrong guess ends the game.</li>
        </ol>
        <p>Score: fewest rounds, then fewest questions. Beat the Machine's par to win against it.</p>
        <p className="text-navy/60">
          Cards marked <em>overlaps</em> can pass several rules at once, so a ✓ does not rule out the others.
          Logic Vault is a fan-made remake inspired by Turing Machine (Le Scorpion Masqué).
        </p>
      </div>
    </Modal>
  );
}
