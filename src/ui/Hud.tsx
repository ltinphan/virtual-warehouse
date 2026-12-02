import { useEffect, useState } from 'react';
import { getRobot } from '../sim/engine';
import { PRESETS, RACK_ROWS } from '../sim/layout';
import { useUI, type Quality } from '../sim/store';
import { rackFill } from '../scene/Racks';

const QUALITY_FILL: Record<Quality, number> = { high: 0.7, medium: 0.5, low: 0.32 };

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

function RobotPanel({ id }: { id: string }) {
  const [snap, setSnap] = useState(() => getRobot(id));
  useEffect(() => {
    const t = setInterval(() => setSnap(getRobot(id)), 500);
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
    <div className="vw-panel">
      <button className="close" aria-label="Close" onClick={() => select(null)}>
        ×
      </button>
      <h2>{snap.id} · Next AMR</h2>
      <p className="sub">Autonomous mobile robot — Next Robotics fleet</p>
      <dl>
        <dt>Status</dt>
        <dd>
          <span className={`vw-status ${statusClass}`}>{modeLabel}</span>
        </dd>
        <dt>Current task</dt>
        <dd>{snap.task}</dd>
        <dt>Battery</dt>
        <dd>{Math.round(snap.battery)}%</dd>
        <dt>Speed</dt>
        <dd>{snap.speed.toFixed(1)} m/s</dd>
        <dt>Route</dt>
        <dd>{snap.loopId.replace('loop-', '').toUpperCase()} loop</dd>
      </dl>
      <div className="bar">
        <div style={{ width: `${Math.round(snap.battery)}%` }} />
      </div>
    </div>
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
  return (
    <div className="vw-panel">
      <button className="close" aria-label="Close" onClick={() => select(null)}>
        ×
      </button>
      <h2>Rack {row.id} · Block {row.block}</h2>
      <p className="sub">Multi-level shelving — totes, {row.levels} levels</p>
      <dl>
        <dt>Capacity</dt>
        <dd>
          {used} / {total} totes
        </dd>
        <dt>Fill</dt>
        <dd>{Math.round(fill * 100)}%</dd>
        <dt>Levels</dt>
        <dd>{row.levels}</dd>
        <dt>Length</dt>
        <dd>{row.length} m</dd>
      </dl>
      <div className="bar">
        <div style={{ width: `${Math.round(fill * 100)}%` }} />
      </div>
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

      <div className="vw-hint">Drag to orbit · Scroll to zoom · Right-drag to pan · Click a robot or rack</div>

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
