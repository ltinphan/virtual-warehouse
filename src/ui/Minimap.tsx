import { useEffect, useState } from 'react';
import { sim } from '../sim/engine';
import { COPY } from '../sim/i18n';
import { CONVEYORS, DOCK_DOORS, HALL, RACK_ROWS, SHUTTLE_BLOCK, STATIONS } from '../sim/layout';
import { useUI } from '../sim/store';

export function Minimap() {
  const lang = useUI((s) => s.lang);
  const minimapOpen = useUI((s) => s.minimapOpen);
  const setMinimapOpen = useUI((s) => s.setMinimapOpen);
  const selection = useUI((s) => s.selection);
  const select = useUI((s) => s.select);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!minimapOpen) return;
    const t = setInterval(() => setTick((n) => n + 1), 160);
    return () => clearInterval(t);
  }, [minimapOpen]);

  const copy = COPY[lang];

  if (!minimapOpen) {
    return (
      <button
        id="vw-minimap-open"
        className="vw-minimap-collapsed"
        onClick={() => setMinimapOpen(true)}
        aria-label={copy.minimapShow}
      >
        {copy.minimapShow}
      </button>
    );
  }

  const w = HALL.x * 2;
  const h = HALL.z * 2;
  const toX = (x: number) => x + HALL.x;
  const toY = (z: number) => z + HALL.z;
  const sbW = SHUTTLE_BLOCK.cols * SHUTTLE_BLOCK.colPitch;
  const sbD = SHUTTLE_BLOCK.lanes * SHUTTLE_BLOCK.lanePitch;

  return (
    <section className="vw-minimap" aria-label={copy.minimapTitle}>
      <div className="vw-minimap-head">
        <span className="vw-minimap-title">{copy.minimapTitle}</span>
        <span className="vw-minimap-legend">
          <i className="acr" /> ACR
          <i className="amr" /> AMR
          <i className="flt" /> FLT
          <i className="shl" /> SHL
        </span>
        <button
          id="vw-minimap-toggle"
          className="vw-minimap-hide"
          onClick={() => setMinimapOpen(false)}
          aria-label={copy.minimapHide}
          title={copy.minimapHide}
        >
          −
        </button>
      </div>

      <svg
        className="vw-minimap-svg"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label="2D Warehouse Floor Radar"
      >
        {/* Floor background */}
        <rect x={0} y={0} width={w} height={h} rx={3} fill="#f1f5f9" stroke="#cbd5e1" strokeWidth={0.8} />

        {/* Block C — 4-Way Shuttle High-Density Pallet Zone */}
        <rect
          x={toX(SHUTTLE_BLOCK.x - sbW / 2)}
          y={toY(SHUTTLE_BLOCK.z - sbD / 2)}
          width={sbW}
          height={sbD}
          rx={0.8}
          fill={selection?.type === 'station' && selection.id === 'WS5' ? '#4338ca' : '#c7d2fe'}
          stroke="#6366f1"
          strokeWidth={0.6}
          className="mm-click"
          onClick={() => select({ type: 'station', id: 'WS5' })}
        />

        {/* High-bay rack rows */}
        {RACK_ROWS.map((row) => {
          const isSel = selection?.type === 'rack' && selection.id === row.id;
          return (
            <rect
              key={row.id}
              x={toX(row.x - row.length / 2)}
              y={toY(row.z - 0.8)}
              width={row.length}
              height={1.6}
              rx={0.4}
              fill={isSel ? '#0b3d91' : '#94a3b8'}
              className="mm-click"
              onClick={() => select({ type: 'rack', id: row.id })}
            />
          );
        })}

        {/* Conveyor loops */}
        {CONVEYORS.map((c) => (
          <polygon
            key={c.id}
            points={c.points.map(([px, pz]) => `${toX(px)},${toY(pz)}`).join(' ')}
            fill="none"
            stroke="#64748b"
            strokeWidth={0.9}
          />
        ))}

        {/* Workstations */}
        {STATIONS.filter((s) => s.kind !== 'shuttle-block').map((s) => {
          const isSel = selection?.type === 'station' && selection.id === s.id;
          return (
            <rect
              key={s.id}
              x={toX(s.x - 2.4)}
              y={toY(s.z - 1.6)}
              width={4.8}
              height={3.2}
              rx={0.7}
              fill={isSel ? '#0b3d91' : '#cbd5e1'}
              stroke="#475569"
              strokeWidth={0.5}
              className="mm-click"
              onClick={() => select({ type: 'station', id: s.id })}
            />
          );
        })}

        {/* Dock bays on East wall */}
        {DOCK_DOORS.map((dz) => (
          <rect
            key={dz}
            x={w - 2.2}
            y={toY(dz - 1.8)}
            width={2.2}
            height={3.6}
            fill="#475569"
          />
        ))}

        {/* Live Fleet Units */}
        {sim.robots.map((r) => {
          const cx = toX(r.pos.x);
          const cy = toY(r.pos.z);
          const isSel = selection?.type === 'robot' && selection.id === r.id;
          const color =
            r.kind === 'acr'
              ? '#0284c7'
              : r.kind === 'amr'
                ? '#16a34a'
                : r.kind === 'forklift'
                  ? '#d97706'
                  : '#7c3aed';
          return (
            <g
              key={r.id}
              data-robot-id={r.id}
              className="mm-robot"
              onClick={() => select({ type: 'robot', id: r.id })}
            >
              <circle cx={cx} cy={cy} r={3.4} fill="transparent" />
              {isSel && (
                <circle cx={cx} cy={cy} r={2.9} fill="none" stroke="#0b3d91" strokeWidth={0.8} />
              )}
              {r.kind === 'acr' ? (
                <rect x={cx - 1.35} y={cy - 1.35} width={2.7} height={2.7} rx={0.6} fill={color} />
              ) : r.kind === 'amr' ? (
                <circle cx={cx} cy={cy} r={1.45} fill={color} />
              ) : r.kind === 'shuttle' ? (
                <rect x={cx - 1.5} y={cy - 1.15} width={3.0} height={2.3} rx={0.4} fill={color} />
              ) : (
                <polygon
                  points={`${cx},${cy - 1.8} ${cx + 1.8},${cy} ${cx},${cy + 1.8} ${cx - 1.8},${cy}`}
                  fill={color}
                />
              )}
            </g>
          );
        })}
      </svg>
    </section>
  );
}
