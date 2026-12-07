import { useEffect, useState, type ReactNode } from 'react';
import { getRobot, getUptimeSeconds, getWesMetrics, PEAK_WAVE_BOOST, sim } from '../sim/engine';
import { COPY } from '../sim/i18n';
import { PRESETS, RACK_HEIGHT, RACK_ROWS, STATIONS, TOUR_STOPS, ZONES } from '../sim/layout';
import { useUI, type Quality, type SimSpeed } from '../sim/store';
import { rackFill, rackUnits } from '../scene/Racks';
import { Minimap } from './Minimap';

const QUALITY_FILL: Record<Quality, number> = { high: 0.72, medium: 0.52, low: 0.32 };

function fmtUptime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function PanelShell({
  title,
  sub,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  sub: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <aside className="vw-panel" role="dialog" aria-label={title}>
      <button className="close" aria-label={closeLabel} onClick={onClose}>
        ×
      </button>
      <h2>{title}</h2>
      <p className="sub">{sub}</p>
      {children}
    </aside>
  );
}

function RobotPanel({ id }: { id: string }) {
  const lang = useUI((s) => s.lang);
  const select = useUI((s) => s.select);
  const followRobotId = useUI((s) => s.followRobotId);
  const setFollowRobot = useUI((s) => s.setFollowRobot);
  const [snap, setSnap] = useState(() => getRobot(id));
  const [uptime, setUptime] = useState(() => getUptimeSeconds());

  useEffect(() => {
    setSnap(getRobot(id));
    const t = setInterval(() => {
      setSnap(getRobot(id));
      setUptime(getUptimeSeconds());
    }, 250);
    return () => clearInterval(t);
  }, [id]);

  if (!snap) return null;
  const copy = COPY[lang];
  const isFollowing = followRobotId === snap.id;

  const modeLabel =
    snap.mode === 'route'
      ? copy.statusWorking
      : snap.mode === 'charging'
        ? copy.statusCharging
        : snap.mode === 'toCharger'
          ? copy.statusToCharger
          : copy.statusReturning;
  const statusClass = snap.mode === 'charging' ? 'charge' : snap.mode === 'route' ? '' : 'warn';

  const typeTitle =
    snap.kind === 'acr'
      ? 'Telescopic ACR'
      : snap.kind === 'amr'
        ? 'Under-Rack AMR'
        : snap.kind === 'forklift'
          ? 'Autonomous Forklift'
          : '4-Way Pallet Shuttle';

  const loadDesc =
    snap.kind === 'acr'
      ? `${snap.carriedTotes} / ${snap.maxTotes} totes`
      : snap.kind === 'amr'
        ? snap.carriedTotes
          ? '1 tote / pod'
          : 'Empty'
        : snap.carriedTotes
          ? '1 Euro pallet'
          : 'Unloaded';

  return (
    <PanelShell
      title={`${snap.id} · ${typeTitle}`}
      sub={snap.modelName}
      closeLabel={copy.closePanel}
      onClose={() => select(null)}
    >
      <div className="vw-panel-actions">
        <button
          id="vw-follow-robot-btn"
          className={`vw-follow-btn ${isFollowing ? 'on' : ''}`}
          onClick={() => setFollowRobot(isFollowing ? null : snap.id)}
        >
          {isFollowing ? copy.followingRobot : copy.followRobot}
        </button>
      </div>

      <dl>
        <dt>{copy.status}</dt>
        <dd>
          <span className={`vw-status ${statusClass}`}>{modeLabel}</span>
        </dd>
        <dt>{copy.phase}</dt>
        <dd>{lang === 'vi' ? snap.phaseLabelVi : snap.phaseLabel}</dd>
        <dt>{copy.currentTask}</dt>
        <dd>{lang === 'vi' ? snap.taskVi : snap.task}</dd>
        <dt>{copy.liftHeight}</dt>
        <dd>{snap.liftY.toFixed(2)} m</dd>
        <dt>{copy.bufferLoad}</dt>
        <dd>{loadDesc}</dd>
        <dt>{copy.battery}</dt>
        <dd>{Math.round(snap.battery)}%</dd>
        <dt>{copy.speed}</dt>
        <dd>{snap.speed.toFixed(2)} m/s</dd>
        <dt>{copy.zoneRoute}</dt>
        <dd>{lang === 'vi' ? snap.zoneNameVi : snap.zoneName}</dd>
        <dt>{copy.uptime}</dt>
        <dd>{fmtUptime(uptime)}</dd>
      </dl>
      <div className="bar" title={`${copy.battery}: ${Math.round(snap.battery)}%`}>
        <div style={{ width: `${Math.round(snap.battery)}%` }} />
      </div>
      {snap.kind === 'shuttle' && <p className="vw-panel-note">{copy.shuttleBatteryNote}</p>}
      <p className="vw-panel-note">
        <strong>{copy.simAssetBadge}:</strong> {snap.assetSource}
      </p>
    </PanelShell>
  );
}

function RackPanel({ id }: { id: string }) {
  const lang = useUI((s) => s.lang);
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const row = RACK_ROWS.find((r) => r.id === id);
  if (!row) return null;
  const copy = COPY[lang];
  const fill = rackFill(row, QUALITY_FILL[quality]);
  const total = row.levels * row.slotsPerLevel;
  const used = Math.round(fill * total);
  const units = rackUnits(row, QUALITY_FILL[quality]);
  return (
    <PanelShell
      title={`Rack ${row.id} · Block ${row.block}`}
      sub={
        lang === 'vi'
          ? `Kệ cao ASRS ${row.levels} tầng — có gầm xuyên AMR K50`
          : `High-bay ASRS shelving — ${row.levels} levels (with K50 AMR underpass)`
      }
      closeLabel={copy.closePanel}
      onClose={() => select(null)}
    >
      <dl>
        <dt>{copy.capacity}</dt>
        <dd>
          {used} / {total} totes
        </dd>
        <dt>{copy.fill}</dt>
        <dd>{Math.round(fill * 100)}%</dd>
        <dt>{copy.storedUnits}</dt>
        <dd>{units.toLocaleString()} units</dd>
        <dt>{copy.levels}</dt>
        <dd>
          {row.levels} ({RACK_HEIGHT.toFixed(1)} m)
        </dd>
        <dt>{copy.length}</dt>
        <dd>{row.length} m</dd>
      </dl>
      <div className="bar">
        <div style={{ width: `${Math.round(fill * 100)}%` }} />
      </div>
    </PanelShell>
  );
}

function StationPanel({ id }: { id: string }) {
  const lang = useUI((s) => s.lang);
  const select = useUI((s) => s.select);
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const station = STATIONS.find((s) => s.id === id);
  if (!station) return null;
  const copy = COPY[lang];

  const now = performance.now();
  const waveActive = now < sim.waveUntil;
  const boost = waveActive ? PEAK_WAVE_BOOST : 1.0;
  // Fluctuation terms run on the sim clock so they freeze while paused
  // (simClockSec is seconds; ×1000 keeps the original ms-scale sine periods).
  const simNowMs = sim.simClockSec * 1000;
  const throughput = Math.round(station.rate * boost + 4 * Math.sin(simNowMs / 12000));
  const queue = Math.max(0, Math.round(station.queue * boost + 2 * Math.sin(simNowMs / 8000 + 1)));
  const processedTotes = Math.floor(station.rate * (sim.boostedClockSec / 60));

  const displayTitle =
    lang === 'vi' ? `${station.nameVi} (${station.name})` : station.name;

  return (
    <PanelShell
      title={displayTitle}
      sub={lang === 'vi' ? station.descVi : station.descEn}
      closeLabel={copy.closePanel}
      onClose={() => select(null)}
    >
      <dl>
        <dt>{copy.status}</dt>
        <dd>
          <span className={`vw-status ${waveActive ? 'warn' : ''}`}>
            {waveActive ? copy.statusWaveBoost : copy.statusRunning}
          </span>
        </dd>
        <dt>{copy.throughput}</dt>
        <dd>{throughput} totes/min</dd>
        <dt>{copy.queue}</dt>
        <dd>{queue} orders</dd>
        <dt>{copy.processed}</dt>
        <dd>{processedTotes.toLocaleString()} totes</dd>
        <dt>{copy.completedOrders}</dt>
        <dd>{sim.completedOrders.toLocaleString()} batches</dd>
        <dt>{copy.baseRate}</dt>
        <dd>{station.rate} totes/min</dd>
      </dl>
      <div className="bar">
        <div style={{ width: `${Math.min(100, Math.round((throughput / 145) * 100))}%` }} />
      </div>
      <p className="vw-panel-note">{copy.panelLiveNote}</p>
    </PanelShell>
  );
}

function SpeedPicker() {
  const simSpeed = useUI((s) => s.simSpeed);
  const setSimSpeed = useUI((s) => s.setSimSpeed);
  const speeds: Array<{ val: SimSpeed; label: string }> = [
    { val: 0, label: '⏸' },
    { val: 0.5, label: '0.5×' },
    { val: 1, label: '1×' },
    { val: 2, label: '2×' },
  ];
  return (
    <div className="vw-segmented" role="group" aria-label="Simulation speed">
      {speeds.map((s) => (
        <button
          key={s.val}
          className={simSpeed === s.val ? 'on' : ''}
          onClick={() => setSimSpeed(s.val)}
          aria-label={`Speed ${s.label}`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

function QualityPicker() {
  const quality = useUI((s) => s.quality);
  const setQuality = useUI((s) => s.setQuality);
  return (
    <div className="vw-segmented" role="group" aria-label="Quality">
      {(['high', 'medium', 'low'] as const).map((q) => (
        <button
          key={q}
          className={quality === q ? 'on' : ''}
          onClick={() => setQuality(q)}
        >
          {q === 'high' ? 'High' : q === 'medium' ? 'Med' : 'Low'}
        </button>
      ))}
    </div>
  );
}

function LangPicker() {
  const lang = useUI((s) => s.lang);
  const setLang = useUI((s) => s.setLang);
  return (
    <div className="vw-segmented" role="group" aria-label="Language">
      <button
        id="vw-lang-en"
        className={lang === 'en' ? 'on' : ''}
        onClick={() => setLang('en')}
      >
        EN
      </button>
      <button
        id="vw-lang-vi"
        className={lang === 'vi' ? 'on' : ''}
        onClick={() => setLang('vi')}
      >
        VI
      </button>
    </div>
  );
}

function WesKpiStrip() {
  const lang = useUI((s) => s.lang);
  const [wes, setWes] = useState(() => getWesMetrics());
  useEffect(() => {
    const t = setInterval(() => setWes(getWesMetrics()), 500);
    return () => clearInterval(t);
  }, []);
  const copy = COPY[lang];

  return (
    <div className="vw-kpi-strip" aria-label="Simulated WES Telemetry">
      <div className="vw-kpi-item">
        <span className="k-label">{copy.kpiPicksHr}</span>
        <strong className="k-val">{wes.picksPerHour.toLocaleString()}</strong>
      </div>
      <div className="vw-kpi-item">
        <span className="k-label">{copy.kpiActiveOrders}</span>
        <strong className="k-val">{wes.activeOrders}</strong>
      </div>
      <div className="vw-kpi-item">
        <span className="k-label">{copy.kpiDensity}</span>
        <strong className="k-val">{wes.storageDensityLabel}</strong>
      </div>
      <div className="vw-kpi-item">
        <span className="k-label">{copy.kpiFleet}</span>
        <strong className="k-val">
          {wes.activeFleet}/{wes.totalFleet}
        </strong>
      </div>
      <button
        id="vw-peak-wave-btn"
        className={`vw-wave-btn ${wes.waveActive ? 'active' : ''}`}
        onClick={() => {
          sim.triggerPeakWave();
          setWes(getWesMetrics());
        }}
      >
        {wes.waveActive ? `${copy.peakWaveActive} (${wes.waveRemainingSec}s)` : copy.peakWave}
      </button>
    </div>
  );
}

function TourBar() {
  const lang = useUI((s) => s.lang);
  const tourOn = useUI((s) => s.tourOn);
  const tourIndex = useUI((s) => s.tourIndex);
  const setTour = useUI((s) => s.setTour);
  const tourNext = useUI((s) => s.tourNext);
  const tourPrev = useUI((s) => s.tourPrev);
  const tourGoTo = useUI((s) => s.tourGoTo);
  if (!tourOn) return null;
  const stop = TOUR_STOPS[tourIndex];
  const stopTitle = lang === 'vi' ? stop.nameVi : stop.name;
  const stopCaption = lang === 'vi' ? stop.captionVi : stop.caption;

  return (
    <div className="vw-tour" role="region" aria-label="Guided tour">
      <button className="vw-tour-nav" aria-label="Previous stop" onClick={tourPrev}>
        ‹
      </button>
      <div className="vw-tour-body">
        <div className="vw-tour-title">
          {stopTitle} <span>· {tourIndex + 1} / {TOUR_STOPS.length}</span>
        </div>
        <div className="vw-tour-caption">{stopCaption}</div>
        <div className="vw-tour-dots">
          {TOUR_STOPS.map((s, i) => (
            <button
              key={s.name}
              className={i === tourIndex ? 'on' : ''}
              aria-label={`Go to ${s.name}`}
              onClick={() => tourGoTo(i)}
            />
          ))}
        </div>
      </div>
      <button className="vw-tour-nav" aria-label="Next stop" onClick={tourNext}>
        ›
      </button>
      <button className="vw-tour-exit" aria-label="Stop tour" onClick={() => setTour(false)}>
        ✕
      </button>
    </div>
  );
}

export function Hud() {
  const lang = useUI((s) => s.lang);
  const stats = useUI((s) => s.stats);
  const labelsOn = useUI((s) => s.labelsOn);
  const toggleLabels = useUI((s) => s.toggleLabels);
  const tourOn = useUI((s) => s.tourOn);
  const setTour = useUI((s) => s.setTour);
  const requestPreset = useUI((s) => s.requestPreset);
  const select = useUI((s) => s.select);
  const selection = useUI((s) => s.selection);

  const copy = COPY[lang];

  return (
    <>
      <header className="vw-topbar">
        <div className="vw-brand">
          <h1>{copy.title}</h1>
          <p>{copy.subtitle}</p>
        </div>

        <WesKpiStrip />

        <div className="vw-topright">
          <span className="vw-chip" title="Frames per second / draw calls / triangles">
            <span className="dot" />
            {stats.fps} FPS · {stats.calls} calls · {(stats.triangles / 1000).toFixed(0)}k tris
          </span>
          <SpeedPicker />
          <QualityPicker />
          <LangPicker />
        </div>
      </header>

      {selection?.type === 'robot' && <RobotPanel id={selection.id} />}
      {selection?.type === 'rack' && <RackPanel id={selection.id} />}
      {selection?.type === 'station' && <StationPanel id={selection.id} />}

      <Minimap />

      <TourBar />

      <nav className="vw-bottombar" aria-label="Camera views and tour controls">
        {PRESETS.map((p) => (
          <button key={p.name} className="vw-btn" onClick={() => requestPreset(p)}>
            {copy.presets[p.name] ?? p.name}
          </button>
        ))}
        <span className="sep" />
        {ZONES.map((z) => (
          <button
            key={z.id}
            className="vw-btn zone"
            onClick={() => {
              requestPreset(z);
              if (z.select) select(z.select);
            }}
          >
            {lang === 'vi' ? z.labelVi : z.labelEn}
          </button>
        ))}
        <span className="sep" />
        <button className={`vw-btn ${labelsOn ? 'on' : ''}`} onClick={toggleLabels}>
          {copy.labelBtn}
        </button>
        <button className={`vw-btn ${tourOn ? 'on' : ''}`} onClick={() => setTour(!tourOn)}>
          {tourOn ? copy.stopTour : copy.videoGuide}
        </button>
      </nav>
    </>
  );
}
