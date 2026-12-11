import { useEffect, useRef, useState } from 'preact/hooks';
import { BODY } from '../data/bodies';
import { SCENES, sceneById, type Scene } from '../data/scenes';
import { CRAFT } from '../data/spacecraft';
import { Engine } from '../render/engine';
import { Icon } from '../ui/icons/Icon';
import { HudMenu, HudRow, OrbisHud, useMenuShortcut } from '../ui/hud/OrbisHud';
import { CraftCard, InfoCard } from './InfoCard';
import { SceneStrip } from './SceneStrip';
import { TimeBar } from './TimeBar';

const sceneFromHash = () => sceneById(window.location.hash.slice(1)) ?? sceneById('earth')!;

export function App() {
  const stage = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | undefined>(undefined);
  const [scene, setScene] = useState<Scene>(sceneFromHash);
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);
  const [showCraft, setShowCraft] = useState(true);
  const [tallRelief, setTallRelief] = useState(false);
  const [realScale, setRealScale] = useState(false);
  const [tick, setTick] = useState(0);

  useMenuShortcut(() => setMenu((m) => !m));

  useEffect(() => {
    const e = new Engine(stage.current!, labels.current!, scene);
    engine.current = e;
    if (import.meta.env.DEV) (window as unknown as { sol: Engine }).sol = e;
    // the UI reads time and positions from the engine ten times a second
    const id = window.setInterval(() => setTick((t) => t + 1), 100);
    return () => {
      window.clearInterval(id);
      e.dispose();
    };
  }, []);

  // clicks on bodies: a planet with its own scene opens that scene, anything else is flown to and described
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.events.pick = (id) => {
      if (CRAFT.has(id)) {
        e.focus(id);
        setSelected(id);
        return;
      }
      const own = SCENES.find((s) => s.focus === id && s.id !== 'sun-earth-moon');
      const fromOverview = scene.focus === 'sun' && id !== 'sun';
      if (own && fromOverview && BODY.get(id)!.kind !== 'moon') openScene(own);
      else e.focus(id);
      setSelected(id);
    };
  }, [scene]);

  useEffect(() => {
    const onHash = () => {
      const s = sceneById(window.location.hash.slice(1));
      if (s) openScene(s);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code !== 'Space' || (ev.target as HTMLElement).closest('input, button, textarea')) return;
      ev.preventDefault();
      const e = engine.current;
      if (e) e.playing = !e.playing;
      setTick((t) => t + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openScene = (s: Scene) => {
    setScene(s);
    history.replaceState(null, '', `#${s.id}`);
    engine.current?.setScene(s);
    setSelected(null);
  };

  const e = engine.current;
  void tick;

  return (
    <div class="sol">
      <div class="sol-stage" ref={stage}>
        <div class="sol-labels" ref={labels} />
      </div>

      <OrbisHud project="solar" open={menu} onOpenChange={setMenu} rootClass="sol-hud">
        <HudMenu label="Ansicht">
          <h2>Ansicht</h2>
          <HudRow icon={<Icon name="eye" />} title="Beschriftungen" current={showLabels} onClick={() => (setShowLabels(!showLabels), e?.setLabels(!showLabels))} />
          <HudRow icon={<Icon name="orbit" />} title="Umlaufbahnen" current={showOrbits} onClick={() => (setShowOrbits(!showOrbits), e?.setOrbits(!showOrbits))} />
          <HudRow
            icon={<Icon name="distance" />}
            title="Maßstabsgetreu"
            note="Echte Größen und Abstände"
            current={realScale}
            onClick={() => (setRealScale(!realScale), e?.setRealScale(!realScale))}
          />
          <HudRow
            icon={<Icon name="mountain" />}
            title="Relief überhöht"
            note="Berge und Krater 10-fach"
            current={tallRelief}
            onClick={() => (setTallRelief(!tallRelief), e?.setReliefScale(tallRelief ? 1 : 10))}
          />
          <HudRow icon={<Icon name="rocket" />} title="Raumsonden" note="Echte Bahnen, JPL Horizons" current={showCraft} onClick={() => (setShowCraft(!showCraft), e?.setCraft(!showCraft))} />
          <h2>Missionen</h2>
          {SCENES.filter((s) => s.mission).map((s) => (
            <HudRow key={s.id} page icon={<Icon name="rocket" />} title={s.name} current={s.id === scene.id} onClick={() => openScene(s)} />
          ))}
          <h2>Szenen</h2>
          {SCENES.filter((s) => !s.mission).map((s) => (
            <HudRow key={s.id} page icon={<Icon name={s.focus === 'sun' ? 'sun' : s.focus === 'earth' ? 'globe' : 'orbit'} />} title={s.name} current={s.id === scene.id} onClick={() => openScene(s)} />
          ))}
          <p class="sol-credits">
            Bahnen: JPL-Näherungselemente, Meeus (Mond, Galileische Monde), IAU-Rotationsmodelle. Texturen: Solar System Scope (CC BY 4.0), NASA. Raumstationen: CelesTrak, SGP4. Raumsonden: NASA/JPL Horizons.
          </p>
        </HudMenu>
      </OrbisHud>

      <div class="sol-zoom cap" role="group" aria-label="Zoom">
        <button type="button" aria-label="Verkleinern" onClick={() => e?.zoom(1.5)}>
          <Icon name="minus" size={18} />
        </button>
        <button type="button" aria-label="Vergrößern" onClick={() => e?.zoom(1 / 1.5)}>
          <Icon name="plus" size={18} />
        </button>
      </div>

      {selected && e && (CRAFT.has(selected) ? <CraftCard engine={e} id={selected} onClose={() => setSelected(null)} /> : <InfoCard engine={e} id={selected} onClose={() => setSelected(null)} />)}

      <div class="sol-bottom">
        {e && <TimeBar engine={e} scene={scene} onChange={() => setTick((t) => t + 1)} />}
        <SceneStrip current={scene.id} onPick={openScene} />
      </div>
    </div>
  );
}
