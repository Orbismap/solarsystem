import { useEffect, useRef } from 'preact/hooks';
import type { Scene } from '../data/scenes';
import type { Engine } from '../render/engine';
import { DAY_MS } from '../sim/time';
import { Icon } from '../ui/icons/Icon';
import { fmtDate, fmtSpeed, fmtTime, stepSpeed } from './format';

/**
 * Time controls: play/pause, speed, a scrubber over the scene's natural period (a lunar month, a Jupiter-moon cycle,
 * three years for the overview) and a jump back to now. Amber is reserved for time.
 */
export function TimeBar({ engine, scene, onChange }: { engine: Engine; scene: Scene; onChange: () => void }) {
  const start = useRef(engine.time);
  const span = scene.span * DAY_MS;

  useEffect(() => {
    start.current = engine.time - span * 0.1;
  }, [scene.id]);

  // keep the window around the current time as it runs on
  const t = engine.time;
  if (t < start.current || t > start.current + span) start.current = t - (t > start.current ? span * 0.02 : span * 0.98);
  const frac = (t - start.current) / span;
  const tickPct = scene.span <= 45 ? 100 / scene.span : (100 * 30.44) / scene.span;
  const live = Math.abs(t - Date.now()) < 60_000 && engine.speed === 1;

  const set = (patch: () => void) => {
    patch();
    onChange();
  };

  return (
    <div class="sol-time">
      <button type="button" class="sol-tbtn" aria-label={engine.playing ? 'Anhalten' : 'Abspielen'} onClick={() => set(() => (engine.playing = !engine.playing))}>
        <Icon name={engine.playing ? 'pause' : 'play'} size={18} />
      </button>
      <div class="sol-speed" role="group" aria-label="Tempo">
        <button type="button" class="sol-tbtn sm" aria-label="Langsamer" onClick={() => set(() => (engine.speed = stepSpeed(engine.speed, -1)))}>
          <Icon name="chevron-left" size={16} />
        </button>
        <span class="sol-speed-val num">{fmtSpeed(engine.speed)}</span>
        <button type="button" class="sol-tbtn sm" aria-label="Schneller" onClick={() => set(() => (engine.speed = stepSpeed(engine.speed, 1)))}>
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
      <div class="sol-track" style={{ '--tick': `${tickPct}%` }}>
        <span class="sol-when num" style={{ left: `clamp(60px, ${(frac * 100).toFixed(3)}%, calc(100% - 60px))` }}>
          {fmtDate(t)} · {fmtTime(t)}
        </span>
        <span class="sol-fill" style={{ width: `${(frac * 100).toFixed(3)}%` }} />
        <span class="sol-thumb" style={{ left: `${(frac * 100).toFixed(3)}%` }} />
        <input
          type="range"
          min={0}
          max={1000}
          step={1}
          value={Math.round(frac * 1000)}
          aria-label="Zeitpunkt"
          aria-valuetext={`${fmtDate(t)} ${fmtTime(t)}`}
          onInput={(ev) => set(() => (engine.time = start.current + (Number((ev.target as HTMLInputElement).value) / 1000) * span))}
        />
      </div>
      <button type="button" class="sol-now" data-live={live ? 'true' : 'false'} onClick={() => set(() => ((engine.time = Date.now()), (engine.speed = 1), (engine.playing = true)))}>
        {live ? 'Live' : 'Jetzt'}
      </button>
    </div>
  );
}
