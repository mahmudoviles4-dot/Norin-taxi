import { MinimapEntity } from '../game/types';
import { PARKING_LOTS, UZ_ROAD_SEGMENTS, UZBEKISTAN_REGIONS } from '../game/uzbekistanMap';

interface MinimapProps {
  player: MinimapEntity;
  traffic: MinimapEntity[];
  remotePlayers: MinimapEntity[];
  districtName: string;
  regionName: string;
  gpsTarget: { x: number; z: number; label: string; distanceM: number } | null;
  onOpenMap: () => void;
}

const SIZE = 128;
const VIEW_RANGE = 185;

export function Minimap({
  player,
  traffic,
  remotePlayers,
  districtName,
  regionName,
  gpsTarget,
  onOpenMap,
}: MinimapProps) {
  const half = SIZE / 2;
  const s = half / VIEW_RANGE;
  const toLocal = (wx: number, wz: number) => ({
    x: half + (wx - player.x) * s,
    y: half + (wz - player.z) * s,
  });
  const headingDeg = (-player.yaw * 180) / Math.PI + 180;

  return (
    <div className="flex flex-col items-end gap-1 pointer-events-auto select-none">
      <button
        onClick={onOpenMap}
        className="rounded-xl border border-white/20 overflow-hidden shadow-lg active:scale-[0.98] transition-transform"
        style={{ width: SIZE, height: SIZE, background: 'rgba(10, 16, 24, 0.88)' }}
        aria-label="Open Uzbekistan Map"
      >
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          {/* Designated parking aprons */}
          {PARKING_LOTS.map((lot) => {
            const p = toLocal(lot.x, lot.z);
            const w = lot.width * s;
            const h = lot.depth * s;
            if (p.x + w < 0 || p.x - w > SIZE || p.y + h < 0 || p.y - h > SIZE) return null;
            return (
              <rect
                key={lot.id}
                x={p.x - w / 2}
                y={p.y - h / 2}
                width={w}
                height={h}
                rx={1.5}
                fill="#2c3746"
                stroke="#475569"
                strokeWidth={0.5}
              />
            );
          })}

          {/* Roads in range */}
          {UZ_ROAD_SEGMENTS.map((seg, idx) => {
            const p1 = toLocal(seg.x1, seg.z1);
            const p2 = toLocal(seg.x2, seg.z2);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={seg.kind === 'village' ? '#475569' : '#334155'}
                strokeWidth={seg.kind === 'village' ? 4 : 5}
                strokeLinecap="round"
              />
            );
          })}

          {/* Region markers */}
          {UZBEKISTAN_REGIONS.map((r) => {
            const p = toLocal(r.x, r.z);
            if (p.x < -12 || p.x > SIZE + 12 || p.y < -12 || p.y > SIZE + 12) return null;
            return (
              <g key={r.id}>
                <circle cx={p.x} cy={p.y} r={r.id === 'norin' ? 6 : 4.5} fill={r.color} opacity={0.8} />
                <text x={p.x} y={p.y - 7} fontSize="7" fill="#e2e8f0" textAnchor="middle" fontWeight="600">
                  {r.name.split(' ')[0]}
                </text>
              </g>
            );
          })}

          {/* GPS Route Line */}
          {gpsTarget && (() => {
            const tp = toLocal(gpsTarget.x, gpsTarget.z);
            const cx = Math.max(6, Math.min(SIZE - 6, tp.x));
            const cy = Math.max(6, Math.min(SIZE - 6, tp.y));
            return (
              <g>
                <line x1={half} y1={half} x2={cx} y2={cy} stroke="#fbbf24" strokeWidth={1.6} strokeDasharray="3 2" />
                <circle cx={cx} cy={cy} r={4.5} fill="#f59e0b" stroke="#0f172a" strokeWidth={1.2} />
              </g>
            );
          })()}

          {/* AI traffic */}
          {traffic.map((t, idx) => {
            const p = toLocal(t.x, t.z);
            if (p.x < 0 || p.x > SIZE || p.y < 0 || p.y > SIZE) return null;
            return <circle key={idx} cx={p.x} cy={p.y} r={1.8} fill="#cbd5e1" />;
          })}

          {/* Live Multiplayer Remote Players */}
          {remotePlayers.map((rp, idx) => {
            const p = toLocal(rp.x, rp.z);
            const cx = Math.max(5, Math.min(SIZE - 5, p.x));
            const cy = Math.max(5, Math.min(SIZE - 5, p.y));
            return (
              <g key={`mp_${idx}`} transform={`translate(${cx}, ${cy})`}>
                <polygon points="0,-4.5 4.2,0 0,4.5 -4.2,0" fill="#22d3ee" stroke="#0f172a" strokeWidth={1.1} />
              </g>
            );
          })}

          {/* Player arrow */}
          <g transform={`translate(${half}, ${half}) rotate(${headingDeg})`}>
            <polygon points="0,-5.5 4,4.5 0,2.2 -4,4.5" fill="#38bdf8" stroke="#0f172a" strokeWidth={1} />
          </g>
        </svg>
      </button>
      <div
        className="px-2 py-0.5 rounded text-[10px] font-medium tracking-wide text-slate-200 whitespace-nowrap"
        style={{ background: 'rgba(10, 16, 24, 0.86)' }}
      >
        {districtName} · <span className="text-sky-300">{regionName}</span>
      </div>
    </div>
  );
}
