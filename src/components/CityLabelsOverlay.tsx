import React from 'react';
import type { CityLabel } from '../world/World3DEngine';

interface CityLabelsOverlayProps {
  labels: CityLabel[];
  visible: boolean;
}

export const CityLabelsOverlay: React.FC<CityLabelsOverlayProps> = ({ labels, visible }) => {
  if (!visible || labels.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {labels.map((label) => (
        <div
          key={label.id}
          style={{
            transform: `translate3d(${label.x.toFixed(1)}px, ${label.y.toFixed(1)}px, 0) translate(-50%, -100%)`,
          }}
          className="absolute left-0 top-0 flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap bg-[#0f151e]/90 border border-[#e2b96f]/30 text-[#f3efe6] shadow-sm"
        >
          <span
            className="inline-block w-2 h-2 rounded-sm shrink-0"
            style={{ backgroundColor: label.color }}
          />
          {label.isCap && (
            <span className="text-[#e2b96f] text-[10px]" aria-label="Capital">
              ★
            </span>
          )}
          <span className={label.isSelected ? 'text-[#f8e1a6] font-semibold' : ''}>{label.name}</span>
          <span className="text-[#9aa5b4] font-mono-tabular text-[10px]">{label.pop}</span>
        </div>
      ))}
    </div>
  );
};
