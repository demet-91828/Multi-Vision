import type { NeuralNode } from '../types/mindstone';

interface NeuralMatrixSvgProps {
  nodes: NeuralNode[];
  firingNodeIds: string[];
  completedNodeIds: string[];
  phase: 'idle' | 'subminds' | 'soul';
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

export function NeuralMatrixSvg({
  nodes,
  firingNodeIds,
  completedNodeIds,
  phase,
  selectedNodeId,
  onSelectNode,
}: NeuralMatrixSvgProps) {
  const cx = 165;
  const cy = 142;
  const radius = 92;

  const activeNodes = nodes.filter((n) => n.enabled && n.weight > 0);
  const totalCount = nodes.length || 1;

  const positioned = nodes.map((node, index) => {
    const angle = (index / totalCount) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    return { node, x, y, angle };
  });

  const activePositions = positioned.filter((p) => p.node.enabled && p.node.weight > 0);
  const polygonPoints =
    activePositions.length >= 3
      ? activePositions.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
      : '';

  // Compute subtle perimeter calibration ticks (every 15 deg)
  const ticks = Array.from({ length: 24 }, (_, idx) => {
    const a = (idx / 24) * Math.PI * 2;
    const r1 = radius + 12;
    const r2 = idx % 2 === 0 ? radius + 17 : radius + 14.5;
    return {
      x1: cx + Math.cos(a) * r1,
      y1: cy + Math.sin(a) * r1,
      x2: cx + Math.cos(a) * r2,
      y2: cy + Math.sin(a) * r2,
      major: idx % 2 === 0,
    };
  });

  return (
    <div className="relative flex flex-col items-center">
      <svg
        viewBox="0 0 330 284"
        className="w-full max-w-[310px] h-auto select-none"
        role="img"
        aria-label="Multi Vision Bilinç Çekirdeği Sinaptik Ağı"
      >
        <defs>
          <radialGradient id="mvCoreHalo" cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor="#F59E0B"
              stopOpacity={phase === 'soul' ? '0.48' : phase === 'subminds' ? '0.28' : '0.16'}
            />
            <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#05070B" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer Calibration Ring & Ticks */}
        <circle
          cx={cx}
          cy={cy}
          r={radius + 12}
          fill="none"
          stroke="#162032"
          strokeWidth="1"
        />
        {ticks.map((t, idx) => (
          <line
            key={idx}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.major ? '#334155' : '#1E293B'}
            strokeWidth="1"
          />
        ))}

        {/* Coordinate Rings */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#1E293B"
          strokeWidth="1"
          strokeDasharray="2 4"
        />
        <circle
          cx={cx}
          cy={cy}
          r={radius * 0.56}
          fill="none"
          stroke="#1E293B"
          strokeWidth="1"
          opacity="0.75"
        />
        <circle
          cx={cx}
          cy={cy}
          r={radius * 0.3}
          fill="none"
          stroke="#334155"
          strokeWidth="0.75"
          opacity="0.6"
        />

        {/* Active Resonance Polygon */}
        {polygonPoints && (
          <polygon
            points={polygonPoints}
            fill="rgba(245, 158, 11, 0.045)"
            stroke="#293548"
            strokeWidth="1"
          />
        )}

        {/* Core Halo */}
        <circle cx={cx} cy={cy} r={52} fill="url(#mvCoreHalo)" />

        {/* Synaptic Connections */}
        {positioned.map(({ node, x, y }) => {
          const isActive = node.enabled && node.weight > 0;
          const isFiring = firingNodeIds.includes(node.id);
          const isCompleted = completedNodeIds.includes(node.id);
          const weightRatio = node.weight / 100;

          return (
            <line
              key={`link-${node.id}`}
              x1={x}
              y1={y}
              x2={cx}
              y2={cy}
              stroke={
                !isActive
                  ? '#1A2233'
                  : isFiring || phase === 'soul'
                    ? '#F59E0B'
                    : isCompleted
                      ? node.accentHex
                      : '#475569'
              }
              strokeWidth={isActive ? 1 + weightRatio * 2 : 0.75}
              strokeOpacity={
                !isActive
                  ? 0.35
                  : isFiring || phase === 'soul'
                    ? 0.92
                    : isCompleted
                      ? 0.8
                      : 0.28 + weightRatio * 0.45
              }
              strokeDasharray={isActive ? undefined : '3 3'}
            />
          );
        })}

        {/* Multi Vision Faceted Core */}
        <g transform={`translate(${cx}, ${cy})`}>
          <polygon
            points="0,-22 19,-8 12,18 -12,18 -19,-8"
            fill={phase === 'soul' ? '#F59E0B' : '#0B0F18'}
            stroke="#F59E0B"
            strokeWidth={phase === 'soul' ? '2' : '1.4'}
          />
          <polygon
            points="0,-11 9,-4 6,9 -6,9 -9,-4"
            fill="#F59E0B"
            opacity={phase === 'idle' ? 0.88 : 1}
          />
        </g>

        {/* Peripheral Brain Lobes */}
        {positioned.map(({ node, x, y }) => {
          const isActive = node.enabled && node.weight > 0;
          const isFiring = firingNodeIds.includes(node.id);
          const isCompleted = completedNodeIds.includes(node.id);
          const isSelected = selectedNodeId === node.id;
          const labelOffsetY = y < cy - 22 ? -15 : y > cy + 22 ? 20 : 4;
          const labelOffsetX = x < cx - 24 ? -12 : x > cx + 24 ? 12 : 0;
          const textAnchor = x < cx - 24 ? 'end' : x > cx + 24 ? 'start' : 'middle';

          return (
            <g
              key={node.id}
              className="cursor-pointer"
              onClick={() => onSelectNode(node.id)}
            >
              {isSelected && (
                <circle
                  cx={x}
                  cy={y}
                  r={15}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={isActive ? 7 + (node.weight / 100) * 3.5 : 5.5}
                fill={
                  !isActive
                    ? '#0B0F18'
                    : isFiring
                      ? '#F59E0B'
                      : isCompleted
                        ? node.accentHex
                        : '#131A29'
                }
                stroke={isActive ? node.accentHex : '#334155'}
                strokeWidth={isFiring ? 2.2 : 1.5}
              />
              <text
                x={x + labelOffsetX}
                y={y + labelOffsetY}
                textAnchor={textAnchor}
                className="text-[11px] font-medium fill-slate-200"
                style={{ opacity: isActive ? 1 : 0.4 }}
              >
                {node.name}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="w-full flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80 pt-3 mt-1 font-mono">
        <span>{activeNodes.length}/{nodes.length} Lob Aktif</span>
        <span>
          {phase === 'subminds'
            ? 'Alt Loblar Ateşleniyor'
            : phase === 'soul'
              ? 'Ruh Sentezi Oluşuyor'
              : 'Multi Vision Hazır'}
        </span>
      </div>
    </div>
  );
}
