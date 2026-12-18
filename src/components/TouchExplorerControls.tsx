import React, { useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface TouchExplorerControlsProps {
  visible: boolean;
  dockCollapsed: boolean;
  onMove: (nx: number, ny: number) => void;
  onJump: () => void;
}

const MAX_RADIUS = 40;

export const TouchExplorerControls: React.FC<TouchExplorerControlsProps> = ({
  visible,
  dockCollapsed,
  onMove,
  onJump,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  if (!visible) return null;

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    const nx = dx / MAX_RADIUS;
    const ny = dy / MAX_RADIUS;
    const mag = Math.hypot(nx, ny);
    if (mag < 0.1) {
      onMove(0, 0);
    } else {
      onMove(nx, ny);
    }
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const bottomOffsetClass = dockCollapsed
    ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))]'
    : 'bottom-[calc(15.5rem+env(safe-area-inset-bottom))] sm:bottom-[calc(13rem+env(safe-area-inset-bottom))]';

  return (
    <div
      className={`fixed inset-x-0 ${bottomOffsetClass} z-20 px-4 sm:px-6 flex items-end justify-between pointer-events-none select-none`}
    >
      {/* Left Virtual Analog Thumbstick */}
      <div
        ref={padRef}
        role="application"
        aria-label="Movement thumbstick"
        onPointerDown={(e) => {
          e.stopPropagation();
          if (pointerIdRef.current !== null) return;
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          setActive(true);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        style={{ touchAction: 'none' }}
        className={`pointer-events-auto relative w-28 h-28 rounded-full border-2 flex items-center justify-center shadow-xl transition-colors ${
          active
            ? 'bg-[#101826]/90 border-[#f4cb6d]'
            : 'bg-[#101826]/80 border-[#e2b96f]/45'
        }`}
      >
        {/* Inner directional crosshairs */}
        <div className="absolute inset-4 rounded-full border border-white/10 pointer-events-none" />
        <div
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
          className={`w-12 h-12 rounded-full border-2 shadow-lg pointer-events-none flex items-center justify-center ${
            active
              ? 'bg-[#f4cb6d] border-[#fff3d1] text-[#0e1622]'
              : 'bg-[#e2b96f]/90 border-[#f7e1aa] text-[#0e1622]'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#0e1622]/40" />
        </div>
      </div>

      {/* Right Jump Action Button */}
      <button
        type="button"
        aria-label="Jump"
        onPointerDown={(e) => {
          e.stopPropagation();
          onJump();
        }}
        style={{ touchAction: 'none' }}
        className="pointer-events-auto w-16 h-16 min-w-[64px] min-h-[64px] rounded-full bg-[#f4cb6d] active:bg-[#ffe191] text-[#0e1622] border-2 border-[#fff0c4] shadow-xl flex flex-col items-center justify-center gap-0.5 font-semibold text-[11px] cursor-pointer active:scale-95 transition-transform"
      >
        <ArrowUp className="w-5 h-5 stroke-[2.5]" />
        <span>Jump</span>
      </button>
    </div>
  );
};
