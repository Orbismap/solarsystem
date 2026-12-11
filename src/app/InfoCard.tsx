import { BODY, childrenOf } from '../data/bodies';
import type { Engine } from '../render/engine';
import { len, sub } from '../sim/math';
import { orbitPeriod } from '../sim/orbits';
import { Icon } from '../ui/icons/Icon';
import { fmtDistance, fmtDuration, fmtInt } from './format';

const KIND: Record<string, string> = { star: 'Stern', planet: 'Planet', dwarf: 'Zwergplanet', moon: 'Mond' };

/** Facts about the selected body; distances are live for the scene's time. */
export function InfoCard({ engine, id, onClose }: { engine: Engine; id: string; onClose: () => void }) {
  const b = BODY.get(id)!;
  const s = engine.state(id);
  const earth = engine.state('earth');
  const parent = b.parent ? BODY.get(b.parent) : undefined;
  const period = orbitPeriod(b.orbit);
  const facts: [string, string][] = [['Durchmesser', `${fmtInt(b.radius * 2)} km`]];
  if (s && b.kind !== 'star') {
    if (b.kind === 'moon' && parent) facts.push([parent.id === 'earth' ? 'Abstand zur Erde' : `Abstand zu ${parent.name}`, fmtDistance(len(s.rel))]);
    facts.push(['Abstand zur Sonne', fmtDistance(len(s.pos))]);
    if (id !== 'earth' && earth && b.parent !== 'earth') facts.push(['Abstand zur Erde', fmtDistance(len(sub(s.pos, earth.pos)))]);
  }
  if (period) facts.push([b.kind === 'moon' ? 'Umlauf' : 'Sonnenumlauf', fmtDuration(period * 24)]);
  if (b.info.day) facts.push(['Rotation', `${fmtDuration(b.info.day)}${b.info.day < 0 ? ', rückläufig' : ''}`]);
  const moons = b.info.moons ?? (childrenOf(id).length || undefined);
  if (moons !== undefined && b.kind !== 'moon') facts.push(['Monde', fmtInt(moons)]);
  if (b.info.temp !== undefined) facts.push([b.kind === 'star' ? 'Oberfläche' : 'Mittlere Temperatur', `${fmtInt(b.info.temp)} °C`]);
  if (b.info.gravity !== undefined) facts.push(['Schwerkraft', `${b.info.gravity.toLocaleString('de-DE')} m/s²`]);

  return (
    <aside class="sol-info panel" aria-label={b.name}>
      <header>
        <i class="sol-info-dot" style={{ '--c': b.color }} aria-hidden="true" />
        <div>
          <h2>{b.name}</h2>
          <p>{b.kind === 'moon' && parent ? `Mond ${parent.id === 'earth' ? 'der Erde' : `des ${parent.name}`}` : KIND[b.kind]}</p>
        </div>
        <button type="button" class="sol-tbtn" aria-label="Schließen" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </header>
      <p class="sol-info-text">{b.info.text}</p>
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd class="num">{v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
