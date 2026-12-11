import { useEffect, useRef } from 'preact/hooks';
import { BODY } from '../data/bodies';
import { SCENES, type Scene } from '../data/scenes';

/** Diameter of a body in the chip preview: logarithmic in the true radius. */
function dotSize(id: string) {
  const b = BODY.get(id)!;
  if (b.kind === 'star') return 24;
  const t = (Math.log(b.radius) - Math.log(150)) / (Math.log(72_000) - Math.log(150));
  return Math.round(4 + 16 * Math.max(0, Math.min(1, t)));
}

/** The scenes as a scrolling row of chips, each with a small sketch of its bodies. */
export function SceneStrip({ current, onPick }: { current: string; onPick: (s: Scene) => void }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [current]);
  return (
    <nav class="sol-strip" aria-label="Szenen" ref={row}>
      {SCENES.map((s) => (
        <button key={s.id} type="button" class="sol-chip" aria-current={s.id === current} onClick={() => onPick(s)}>
          <span class="sol-chip-art" aria-hidden="true">
            {s.chip.map((id) => (
              <i key={id} style={{ '--c': BODY.get(id)!.color, '--s': `${dotSize(id)}px` }} data-ring={BODY.get(id)!.ring ? '' : undefined} data-star={BODY.get(id)!.kind === 'star' ? '' : undefined} />
            ))}
          </span>
          <span class="sol-chip-name">{s.name}</span>
        </button>
      ))}
    </nav>
  );
}
