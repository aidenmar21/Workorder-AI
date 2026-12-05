"use client";

import { ZONES, type Zone } from "@/lib/floorplan";

export type Pin = {
  id: string;
  x: number;
  y: number;
  floor: number;
  tier: string;
  label: string;
};

export function FloorPlan({
  pins,
  selectedId,
  onPickZone,
  onPickPin,
}: {
  pins: Pin[];
  selectedId?: string | null;
  onPickZone?: (zone: Zone) => void;
  onPickPin?: (id: string) => void;
}) {
  const placed = pins.map((pin) => {
    const twins = pins.filter((other) => Math.abs(other.x - pin.x) < 4 && Math.abs(other.y - pin.y) < 4);
    const index = Math.max(0, twins.findIndex((other) => other.id === pin.id));
    return { ...pin, cx: pin.x + (index % 4) * 7, cy: pin.y + Math.floor(index / 4) * 7 };
  });

  return (
    <div>
      <svg className="plan" viewBox="0 0 988 640" role="img" aria-label="Schematic of Josiah Quincy Elementary. Not a measured plan.">
        <rect width="988" height="640" fill="#f7f7f7" rx="12" />
        <text x="20" y="22" fontSize="12" fill="#9a9a9a">
          Floor 1
        </text>
        <text x="344" y="22" fontSize="12" fill="#9a9a9a">
          Floor 2
        </text>
        <text x="668" y="22" fontSize="12" fill="#9a9a9a">
          Floor 3
        </text>
        {ZONES.map((zone) => (
          <g key={zone.id} onClick={() => onPickZone?.(zone)} style={{ cursor: onPickZone ? "pointer" : "default" }}>
            <rect
              x={zone.x}
              y={zone.y}
              width={zone.w}
              height={zone.h}
              rx="8"
              fill="#ffffff"
              stroke="#e6e6e6"
            />
            <text x={zone.x + 8} y={zone.y + 16} fontSize="10" fill="#8d8d8d">
              {zone.label}
            </text>
          </g>
        ))}
        {placed.map((pin) => (
          <g key={pin.id} onClick={() => onPickPin?.(pin.id)} style={{ cursor: onPickPin ? "pointer" : "default" }}>
            <circle
              cx={pin.cx}
              cy={pin.cy}
              r={selectedId === pin.id ? 7 : 5}
              style={{ fill: `var(--${pin.tier})` }}
              stroke={selectedId === pin.id ? "#111" : "#fff"}
              strokeWidth={selectedId === pin.id ? 1.5 : 0}
            >
              <title>{pin.label}</title>
            </circle>
          </g>
        ))}
      </svg>
      <div className="legend" aria-label="Priority colors">
        {(
          [
            ["life", "Life safety"],
            ["security", "Security"],
            ["health", "Heat / water"],
            ["access", "Access"],
            ["ops", "Operations"],
            ["cosmetic", "Low"],
          ] as const
        ).map(([tier, label]) => (
          <span key={tier}>
            <i className={`dot ${tier}`} />
            {label}
          </span>
        ))}
      </div>
      {onPickZone ? (
        <details className="tiny">
          <summary>Named spaces</summary>
          <div className="actions">
            {ZONES.map((zone) => (
              <button key={zone.id} type="button" className="pill ghost" onClick={() => onPickZone(zone)}>
                {zone.label}
              </button>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
