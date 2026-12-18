import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Footprints, Menu, RotateCcw, Volume2, VolumeX, Play, Save, FolderOpen, Globe } from 'lucide-react';
import { WorldSimulation } from './world/simulation';
import { CityLabel, World3DEngine } from './world/World3DEngine';
import { worldAudio } from './world/audio';
import { CityLabelsOverlay } from './components/CityLabelsOverlay';
import { BottomControlDock } from './components/BottomControlDock';
import { GenieWorldModal } from './components/GenieWorldModal';
import { TouchExplorerControls } from './components/TouchExplorerControls';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { ControlTab, GameScreen, ToolId } from './world/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<WorldSimulation | null>(null);
  const engineRef = useRef<World3DEngine | null>(null);

  if (!simRef.current) {
    simRef.current = new WorldSimulation();
  }
  const sim = simRef.current;

  const [screen, setScreen] = useState<GameScreen>('TITLE');
  const [activeTool, setActiveTool] = useState<ToolId>('inspect');
  const [customKingdomName, setCustomKingdomName] = useState('');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<ControlTab>('tools');
  const [explorerMode, setExplorerMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [genieOpen, setGenieOpen] = useState(false);
  const [uiTick, setUiTick] = useState(0);
  const [labels, setLabels] = useState<CityLabel[]>([]);

  const forceSync = useCallback(() => {
    setUiTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new World3DEngine(mount, sim);
    engineRef.current = engine;
    engine.onStateSync = () => setUiTick((t) => t + 1);
    engine.onLabelsUpdate = (nextLabels) => setLabels(nextLabels);

    const autosaveId = window.setInterval(() => {
      try {
        localStorage.setItem('realms_3d_save', sim.snap());
      } catch {
        // Ignore storage errors in restricted environments
      }
    }, 30000);

    return () => {
      window.clearInterval(autosaveId);
      engine.dispose();
      engineRef.current = null;
    };
  }, [sim]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.isTitleMode = screen === 'TITLE';
    engine.isPaused = screen === 'PAUSED' || genieOpen;
  }, [screen, genieOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (screen === 'TITLE' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        worldAudio.playFound();
        setScreen('PLAYING');
        return;
      }

      if (e.code === 'Escape') {
        if (genieOpen) {
          setGenieOpen(false);
          return;
        }
        if (screen === 'PLAYING') setScreen('PAUSED');
        else if (screen === 'PAUSED') setScreen('PLAYING');
        return;
      }

      if (screen !== 'PLAYING' || genieOpen) return;

      if (e.code === 'KeyH') {
        setDockCollapsed((c) => !c);
      } else if (e.code === 'KeyE') {
        setExplorerMode((prev) => {
          const next = !prev;
          engineRef.current?.toggleExplorerMode(next);
          return next;
        });
      } else if (e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          worldAudio.muted = next;
          return next;
        });
      } else if (e.code === 'Space' && !engineRef.current?.explorerMode) {
        e.preventDefault();
        sim.speed = sim.speed === 0 ? 1 : 0;
        forceSync();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, genieOpen, sim, forceSync]);

  const handleSelectTool = (tool: ToolId) => {
    setActiveTool(tool);
    if (engineRef.current) {
      engineRef.current.activeTool = tool;
    }
    const found = sim.K.length;
    if (tool === 'inspect') {
      sim.setHint(found ? 'Click any city or territory to inspect its kingdom' : 'Found a kingdom first');
    }
    worldAudio.playClick();
    forceSync();
  };

  const handleCustomName = (name: string) => {
    setCustomKingdomName(name);
    if (engineRef.current) {
      engineRef.current.customKingdomName = name;
    }
  };

  const handleSave = () => {
    try {
      localStorage.setItem('realms_3d_save', sim.snap());
      sim.setHint('World saved to browser storage');
      worldAudio.playClick();
      forceSync();
    } catch {
      sim.setHint('Browser storage blocked — use Export in World & Sim');
      forceSync();
    }
  };

  const handleLoad = () => {
    try {
      const saved = localStorage.getItem('realms_3d_save');
      if (!saved) {
        sim.setHint('No saved world found yet');
      } else if (sim.restore(saved)) {
        sim.setHint('Saved world restored');
        worldAudio.playFound();
      }
      forceSync();
    } catch {
      sim.setHint('Could not load saved world');
      forceSync();
    }
  };

  const handleNewWorld = () => {
    if (explorerMode) {
      setExplorerMode(false);
      engineRef.current?.toggleExplorerMode(false);
    }
    sim.newWorld();
    engineRef.current?.resetCamera();
    worldAudio.playFound();
    forceSync();
  };

  const toggleExplorer = () => {
    const next = !explorerMode;
    setExplorerMode(next);
    engineRef.current?.toggleExplorerMode(next);
    if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
      setDockCollapsed(true);
    }
    worldAudio.playClick();
    forceSync();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    worldAudio.muted = next;
  };

  const geniePrompt = useMemo(() => {
    const k = sim.kget(sim.sel) || sim.K[0];
    const cap = k ? sim.C.find((c) => c.k === k.id && c.cap) || sim.C.find((c) => c.k === k.id) : sim.C[0];
    const kName = k ? k.name : 'the coastal archipelago';
    const cName = cap ? cap.name : 'the harbor citadel';
    return `Continuous first-person walking POV through ${cName} in the medieval island kingdom of ${kName}, stone castle battlements and timber cottages overlooking turquoise ocean waves, gentle breeze rustling banners, cobblestone footsteps and distant gulls, sunlit golden hour atmosphere, no camera cuts.`;
  }, [sim, uiTick]);

  const year = (sim.tick / 70) | 0;
  const selectedKingdom = sim.kget(sim.sel);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0d1219]">
      {/* Isolated WebGL mount container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* 3D City Labels */}
      <CityLabelsOverlay labels={labels} visible={screen === 'PLAYING' && !genieOpen} />

      {/* TITLE SCREEN */}
      {screen === 'TITLE' && (
        <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-14 bg-gradient-to-r from-[#09101b]/90 via-[#09101b]/45 to-transparent">
          <div className="max-w-xl pointer-events-auto">
            {/* Bespoke SVG Title Emblem */}
            <div className="flex items-center gap-3 mb-5">
              <svg
                width="42"
                height="42"
                viewBox="0 0 42 42"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <circle cx="21" cy="21" r="19" stroke="#F4CB6D" strokeWidth="1.5" strokeOpacity="0.75" />
                <path
                  d="M11 26L14 14L21 20L28 14L31 26H11Z"
                  fill="#F4CB6D"
                  fillOpacity="0.28"
                  stroke="#F4CB6D"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <circle cx="21" cy="11" r="2" fill="#22D3EE" />
              </svg>
              <span className="text-xs tracking-[0.22em] uppercase text-[#f4cb6d] font-semibold">
                Sovereign Isles
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#fffaf0] leading-[1.05] text-balance">
              Realms 3D
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#d5e0ed] max-w-md leading-relaxed">
              Sculpt living islands, crown rival kingdoms, command naval blockades, or walk the battlements at ground level.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  worldAudio.playFound();
                  setScreen('PLAYING');
                }}
                className="inline-flex items-center gap-2.5 min-h-[44px] px-6 py-3 rounded-lg bg-[#f4cb6d] text-[#0c1420] font-semibold text-sm hover:bg-[#ffe191] transition-colors cursor-pointer shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Enter World
              </button>
              <PWAInstallButton variant="primary" />
            </div>
          </div>

          <div>
            <p className="sm:hidden text-xs text-[#a9b6c7] tracking-wide">
              Drag Orbit · Pinch Zoom · Tap World · Walk World Thumbstick
            </p>
            <p className="hidden sm:block text-xs text-[#a9b6c7] tracking-wide">
              Drag Orbit · Scroll Zoom · Click/Paint World · E Explorer Mode · Space Pause · Esc Menu
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (Top-Left Compact Cluster) */}
      {screen === 'PLAYING' && (
        <header className="fixed top-[calc(0.5rem+env(safe-area-inset-top))] sm:top-4 inset-x-2 sm:inset-x-auto sm:left-4 z-20 flex items-center justify-between sm:justify-start gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 rounded-lg bg-[#101826]/92 border border-[#f4cb6d]/35 text-xs shadow-lg">
            <span className="hidden sm:inline font-display font-semibold text-[#f3efe6] tracking-wide">Realms 3D</span>
            <span className="hidden sm:inline text-white/20" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular font-semibold text-[#f4cb6d]">
              <span className="sm:hidden">Yr {year}</span>
              <span className="hidden sm:inline">Year {year}</span>
            </span>
            <span className="text-white/20" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-[#d5e0ed]">
              {sim.K.length}
              <span className="sm:hidden">K</span>
              <span className="hidden sm:inline"> Kingdoms</span>
            </span>
            <span className="text-white/20" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-[#d5e0ed]">
              {sim.C.length}
              <span className="sm:hidden">C</span>
              <span className="hidden sm:inline"> Cities</span>
            </span>
            {selectedKingdom && (
              <>
                <span className="text-white/20" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 max-w-[76px] sm:max-w-[130px]">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 ring-1 ring-white/50"
                    style={{ backgroundColor: selectedKingdom.col }}
                  />
                  <span className="truncate font-semibold text-[#fff3cf]">{selectedKingdom.name}</span>
                </span>
              </>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleExplorer}
              title="Toggle ground-level 3rd-person Explorer Mode (E)"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                explorerMode
                  ? 'bg-[#f4cb6d] text-[#0c1420] border-[#ffe39c] font-semibold'
                  : 'bg-[#101826]/92 text-[#eef3f8] border-[#f4cb6d]/35 hover:bg-[#192638]'
              }`}
            >
              <Footprints className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="sm:hidden">{explorerMode ? 'Exit' : 'Walk'}</span>
              <span className="hidden sm:inline">{explorerMode ? 'Exit Walk' : 'Walk World'}</span>
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.resetCamera()}
              title="Reset camera view"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 p-2 rounded-lg bg-[#101826]/92 text-[#c5cedb] border border-[#f4cb6d]/35 hover:text-white hover:bg-[#192638] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 p-2 rounded-lg bg-[#101826]/92 text-[#c5cedb] border border-[#f4cb6d]/35 hover:text-white hover:bg-[#192638] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> : <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
            </button>

            <div className="hidden sm:block">
              <PWAInstallButton variant="compact" />
            </div>

            <button
              type="button"
              onClick={() => setScreen('PAUSED')}
              title="Pause & Menu (Esc)"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 p-2 rounded-lg bg-[#101826]/92 text-[#c5cedb] border border-[#f4cb6d]/35 hover:text-white hover:bg-[#192638] transition-colors cursor-pointer"
            >
              <Menu className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
        </header>
      )}

      {/* VIRTUAL THUMBSTICK & JUMP FOR MOBILE EXPLORER MODE */}
      <TouchExplorerControls
        visible={screen === 'PLAYING' && explorerMode && !genieOpen}
        dockCollapsed={dockCollapsed}
        onMove={(nx, ny) => engineRef.current?.setTouchMove(nx, ny)}
        onJump={() => engineRef.current?.triggerTouchJump()}
      />

      {/* COLLAPSIBLE BOTTOM CONTROL DOCK */}
      {screen === 'PLAYING' && (
        <BottomControlDock
          sim={sim}
          activeTool={activeTool}
          customKingdomName={customKingdomName}
          collapsed={dockCollapsed}
          activeTab={activeTab}
          uiTick={uiTick}
          onSelectTool={handleSelectTool}
          onCustomKingdomNameChange={handleCustomName}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          onSelectTab={setActiveTab}
          onFocusKingdom={(kid) => engineRef.current?.focusOnKingdom(kid)}
          onSaveWorld={handleSave}
          onLoadWorld={handleLoad}
          onNewWorld={handleNewWorld}
          onOpenGenie={() => setGenieOpen(true)}
          onForceSync={forceSync}
        />
      )}

      {/* PAUSE MODAL */}
      {screen === 'PAUSED' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080c12]/80 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#111722] border border-[#e2b96f]/30 p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#f3efe6] text-center">World Paused</h2>
            <p className="mt-1 text-xs text-center text-[#9aa5b4] font-mono-tabular">
              Year {year} · {sim.K.length} Kingdoms · {sim.C.length} Cities
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setScreen('PLAYING')}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#f4cb6d] text-[#0c1420] font-semibold text-sm hover:bg-[#ffe191] cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume World
              </button>
              <PWAInstallButton variant="menu" />
              <button
                type="button"
                onClick={() => {
                  handleSave();
                  setScreen('PLAYING');
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#192231] border border-white/10 text-sm text-[#e7e3da] hover:bg-[#223045] cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save World
              </button>
              <button
                type="button"
                onClick={() => {
                  handleLoad();
                  setScreen('PLAYING');
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#192231] border border-white/10 text-sm text-[#e7e3da] hover:bg-[#223045] cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                Load Saved World
              </button>
              <button
                type="button"
                onClick={() => {
                  handleNewWorld();
                  setScreen('PLAYING');
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#192231] border border-white/10 text-sm text-[#e7e3da] hover:bg-[#223045] cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                Generate New World
              </button>
              <button
                type="button"
                onClick={() => setScreen('TITLE')}
                className="w-full min-h-[44px] px-4 py-2 rounded-lg text-xs text-[#9aa5b4] hover:text-white cursor-pointer mt-1"
              >
                Return to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFLINE STATUS INDICATOR */}
      <OfflineIndicator />

      {/* GENIE 4 LIVE WORLD MODAL */}
      <GenieWorldModal
        open={genieOpen}
        defaultPrompt={geniePrompt}
        onClose={() => setGenieOpen(false)}
      />
    </div>
  );
}
