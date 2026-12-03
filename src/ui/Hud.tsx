import { useEffect, useState, type ReactNode } from 'react';
import { getRobot, getUptimeSeconds } from '../sim/engine';
import { PRESETS, RACK_ROWS, STATIONS, TOUR_STOPS } from '../sim/layout';
import { useUI, type Quality } from '../sim/store';
import { rackFill, rackUnits } from '../scene/Racks';

const QUALITY_FILL: Record<Quality, number> = { high: 0.7, medium: 0.5, low: 0.32 };

function fmtUptime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function PanelShell({
  title,
  sub,
  onClose,
  children,
}: {
  title: string;
  sub: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <aside className="vw-panel" role="dialog" aria-label={title}>
      <button className="close" aria-label="Close panel" onClick={onClose}>
        ×
      </button>
      <h2>{title}</h2>
      <p className="sub">{sub}</p>
      {children}
    </aside>
  );
}

function RobotPanel({ id }: { id: string }) {
  const [snap, setSnap] = useState(() => getRobot(id));
  const [uptime, setUptime] = useState(() => getUptimeSeconds());
  useEffect(() => {
    const t = setInterval(() => {
      setSnap(getRobot(id));
      setUptime(getUptimeSeconds());
    }, 500);
    return () => clearInterval(t);
  }, [id]);
  const select = useUI((s) => s.select);
  if (!snap) return null;
  const modeLabel =
    snap.mode === 'route'
      ? 'Working'
      : snap.mode === 'charging'
        ? 'Charging'
        : snap.mode === 'toCharger'
          ? 'To charger'
          : 'Returning';
  const statusClass = snap.mode === 'charging' ? 'charge' : snap.mode === 'route' ? '' : 'warn';
  return (
    <PanelShell title={`${snap.id} · Next AMR`} sub="Autonomous mobile robot — Next Robotics fleet" onClose={() => select(null)}>
      <dl>
        <dt>Status</dt>
        <dd>
          <span className={`vw-status ${statusClass}`}>{modeLabel}</span>
        </dd>
        <dt>Model</dt>
        <dd>Next AMR-500 · 500 kg</dd>
        <dt>Current task</dt>
        <dd>{snap.task}</dd>
        <dt>Battery</dt>
        <dd>{Math.round(snap.battery)}%</dd>
        <dt>Speed</dt>
        <dd>{snap.speed.toFixed(1)} m/s</dd>
        <dt>Route</dt>
        <dd>{snap.loopId.replace('loop-', '').toUpperCase()} loop</dd>
        <dt>Uptime</dt>
        <dd>{fmtUptime(uptime)}</dd>
      </dl>
      <div className="bar">
        <div style={{ width: `${Math.round(snap.battery)}%` }} />
      </div>
    </PanelShell>
  );
}

function RackPanel({ id }: { id: string }) {
  const quality = useUI((s) => s.quality);
  const select = useUI((s) => s.select);
  const row = RACK_ROWS.find((r) => r.id === id);
  if (!row) return null;
  const fill = rackFill(row, QUALITY_FILL[quality]);
  const total = row.levels * row.slotsPerLevel;
  const used = Math.round(fill * total);
  const units = rackUnits(row, QUALITY_FILL[quality]);
  return (
    <PanelShell title={`Rack ${row.id} · Block ${row.block}`} sub={`Multi-level shelving — totes, ${row.levels} levels`} onClose={() => select(null)}>
      <dl>
        <dt>Capacity</dt>
        <dd>
          {used} / {total} totes
        </dd>
        <dt>Fill</dt>
        <dd>{Math.round(fill * 100)}%</dd>
        <dt>Stored units</dt>
        <dd>{units.toLocaleString()} units</dd>
        <dt>Levels</dt>
        <dd>{row.levels}</dd>
        <dt>Length</dt>
        <dd>{row.length} m</dd>
      </dl>
      <div className="bar">
        <div style={{ width: `${Math.round(fill * 100)}%` }} />
      </div>
    </PanelShell>
  );
}

function StationPanel({ id }: { id: string }) {
  const select = useUI((s) => s.select);
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const station = STATIONS.find((s) => s.id === id);
  if (!station) return null;
  // Simulated live numbers: base rate/queue with a slow deterministic wobble.
  const t = performance.now();
  const throughput = station.rate + Math.round(4 * Math.sin(t / 15000));
  const queue = Math.max(0, station.queue + Math.round(2 * Math.sin(t / 9000 + 1)));
  const processed = Math.floor(station.rate * (getUptimeSeconds() / 60));
  return (
    <PanelShell title={station.name} sub={`Process station · ${station.id} — Next Robotics workflow`} onClose={() => select(null)}>
      <dl>
        <dt>Status</dt>
        <dd>
          <span className="vw-status">Running</span>
        </dd>
        <dt>Throughput</dt>
        <dd>{throughput} parcels/min</dd>
        <dt>Queue</dt>
        <dd>{queue} parcels waiting</dd>
        <dt>Processed</dt>
        <dd>{processed.toLocaleString()} parcels this session</dd>
        <dt>Base rate</dt>
        <dd>{station.rate} parcels/min</dd>
      </dl>
      <div className="bar">
        <div style={{ width: `${Math.min(100, Math.round((throughput / 70) * 100))}%` }} />
      </div>
      <p className="vw-panel-note">Throughput and queue are simulated live values for the demo.</p>
    </PanelShell>
  );
}

function QualityPicker() {
  const quality = useUI((s) => s.quality);
  const setQuality = useUI((s) => s.setQuality);
  return (
    <div className="vw-quality" role="group" aria-label="Quality">
      {(['high', 'medium', 'low'] as const).map((q) => (
        <button
          key={q}
          className={quality === q ? 'on' : ''}
          onClick={() => setQuality(q)}
          title={
            q === 'high'
              ? 'Full resolution, shadows on, all totes'
              : q === 'medium'
                ? 'Balanced for laptops with integrated GPUs'
                : 'Lowest load for phones and weak GPUs'
          }
        >
          {q === 'high' ? 'High' : q === 'medium' ? 'Med' : 'Low'}
        </button>
      ))}
    </div>
  );
}

function TourBar() {
  const tourOn = useUI((s) => s.tourOn);
  const tourIndex = useUI((s) => s.tourIndex);
  const setTour = useUI((s) => s.setTour);
  const tourNext = useUI((s) => s.tourNext);
  const tourPrev = useUI((s) => s.tourPrev);
  const tourGoTo = useUI((s) => s.tourGoTo);
  if (!tourOn) return null;
  const stop = TOUR_STOPS[tourIndex];
  return (
    <div className="vw-tour" role="region" aria-label="Guided tour">
      <button className="vw-tour-nav" aria-label="Previous stop" onClick={tourPrev}>
        ‹
      </button>
      <div className="vw-tour-body">
        <div className="vw-tour-title">
          {stop.name} <span>· {tourIndex + 1} / {TOUR_STOPS.length}</span>
        </div>
        <div className="vw-tour-caption">{stop.caption}</div>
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
  const stats = useUI((s) => s.stats);
  const labelsOn = useUI((s) => s.labelsOn);
  const toggleLabels = useUI((s) => s.toggleLabels);
  const tourOn = useUI((s) => s.tourOn);
  const setTour = useUI((s) => s.setTour);
  const requestPreset = useUI((s) => s.requestPreset);
  const selection = useUI((s) => s.selection);

  return (
    <>
      <header className="vw-topbar">
        <div className="vw-brand">
          <h1>
            NEXT ROBOTICS <span>· Virtual Warehouse</span>
          </h1>
          <p>Interactive 3D warehouse — 8 AMRs, 2 rack blocks, dock &amp; workstations</p>
        </div>
        <div className="vw-topright">
          <span className="vw-chip" title="Frames per second / draw calls / triangles">
            <span className="dot" />
            {stats.fps} FPS · {stats.calls} calls · {(stats.triangles / 1000).toFixed(0)}k tris
          </span>
          <QualityPicker />
        </div>
      </header>

      {selection?.type === 'robot' && <RobotPanel id={selection.id} />}
      {selection?.type === 'rack' && <RackPanel id={selection.id} />}
      {selection?.type === 'station' && <StationPanel id={selection.id} />}

      <div className="vw-hint">Drag to orbit · Scroll to zoom · Right-drag to pan · Click a robot, rack or station</div>

      <TourBar />

      <div className="vw-bottombar">
        {PRESETS.map((p) => (
          <button key={p.name} className="vw-btn" onClick={() => requestPreset(p)}>
            {p.name}
          </button>
        ))}
        <span className="sep" />
        <button className={`vw-btn ${labelsOn ? 'on' : ''}`} onClick={toggleLabels}>
          Label
        </button>
        <button className={`vw-btn ${tourOn ? 'on' : ''}`} onClick={() => setTour(!tourOn)}>
          {tourOn ? 'Stop tour' : 'Video Guide'}
        </button>
      </div>
    </>
  );
}
