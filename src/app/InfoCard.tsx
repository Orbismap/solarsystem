import { BODY, childrenOf } from '../data/bodies';
import { CRAFT } from '../data/spacecraft';
import type { Engine } from '../render/engine';
import { len, sub } from '../sim/math';
import { orbitPeriod } from '../sim/orbits';
import { Icon } from '../ui/icons/Icon';
import { fmtDate, fmtDistance, fmtDuration, fmtInt } from './format';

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

const LIGHT_KM_S = 299_792.458;
/** Grammatical case for "Abstand zu …" / "relativ zu …". */
const toBody = (id: string) => (id === 'sun' ? 'zur Sonne' : id === 'earth' ? 'zur Erde' : id === 'moon' ? 'zum Mond' : `zu ${BODY.get(id)?.name ?? id}`);

/** Facts about a spacecraft at the scene's time. */
export function CraftCard({ engine, id, onClose }: { engine: Engine; id: string; onClose: () => void }) {
  const c = CRAFT.get(id)!;
  const s = engine.craftState(id);
  const earth = engine.state('earth');
  const launch = Date.parse(c.launch);
  const facts: [string, string][] = [['Start', fmtDate(launch)]];
  if (s) {
    if (engine.time > launch) facts.push(['Unterwegs seit', fmtDuration((engine.time - launch) / 3_600_000)]);
    if (s.center !== 'sun') facts.push([`Abstand ${toBody(s.center)}`, fmtDistance(len(s.rel))]);
    facts.push(['Abstand zur Sonne', fmtDistance(len(s.pos))]);
    if (earth && s.center !== 'earth') {
      const d = len(sub(s.pos, earth.pos));
      facts.push(['Abstand zur Erde', fmtDistance(d)]);
      facts.push(['Funksignal zur Erde', fmtDuration(d / LIGHT_KM_S / 3600)]);
    }
    facts.push([`Tempo relativ ${toBody(s.center)}`, `${fmtInt(len(s.vel) * 3600)} km/h`]);
  }

  return (
    <aside class="sol-info panel" aria-label={c.name}>
      <header>
        <i class="sol-info-dot" style={{ '--c': c.color }} aria-hidden="true" />
        <div>
          <h2>{c.name}</h2>
          <p>
            {c.kind ?? 'Raumsonde'} · {c.agency}
          </p>
        </div>
        <button type="button" class="sol-tbtn" aria-label="Schließen" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </header>
      <p class="sol-info-text">{c.text}</p>
      {!s && <p class="sol-info-text">Für diesen Zeitpunkt gibt es keine Bahndaten.</p>}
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
