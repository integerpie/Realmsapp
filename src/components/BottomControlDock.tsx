import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Crown,
  Flame,
  Globe,
  Pause,
  Play,
  ScrollText,
  Shield,
  Sliders,
  Trees,
  Users,
  Wand2,
} from 'lucide-react';
import { TOOLS, WorldSimulation } from '../world/simulation';
import type { ControlTab, ToolCategory, ToolId } from '../world/types';

interface BottomControlDockProps {
  sim: WorldSimulation;
  activeTool: ToolId;
  customKingdomName: string;
  collapsed: boolean;
  activeTab: ControlTab;
  uiTick: number;
  onSelectTool: (tool: ToolId) => void;
  onCustomKingdomNameChange: (name: string) => void;
  onToggleCollapse: () => void;
  onSelectTab: (tab: ControlTab) => void;
  onFocusKingdom: (kingdomId: number) => void;
  onSaveWorld: () => void;
  onLoadWorld: () => void;
  onNewWorld: () => void;
  onOpenGenie: () => void;
  onForceSync: () => void;
}

const CATEGORIES: Array<{ id: ToolCategory; label: string; icon: React.ReactNode }> = [
  { id: 'rule', label: 'Rule', icon: <Crown className="w-3.5 h-3.5" /> },
  { id: 'terrain', label: 'Terrain', icon: <Trees className="w-3.5 h-3.5" /> },
  { id: 'borders', label: 'Statecraft', icon: <Shield className="w-3.5 h-3.5" /> },
  { id: 'wildlife', label: 'Wildlife', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'disasters', label: 'Disasters', icon: <Flame className="w-3.5 h-3.5" /> },
];

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  sim,
  activeTool,
  customKingdomName,
  collapsed,
  activeTab,
  onSelectTool,
  onCustomKingdomNameChange,
  onToggleCollapse,
  onSelectTab,
  onFocusKingdom,
  onSaveWorld,
  onLoadWorld,
  onNewWorld,
  onOpenGenie,
  onForceSync,
}) => {
  const [toolCat, setToolCat] = useState<ToolCategory>('rule');
  const [allianceName, setAllianceName] = useState('');
  const [ioOpen, setIoOpen] = useState(false);
  const [ioText, setIoText] = useState('');

  const selectedKingdom = sim.kget(sim.sel);
  const filteredTools = TOOLS.filter((t) => t.category === toolCat);
  const showBrush =
    toolCat === 'terrain' ||
    activeTool === 'claim' ||
    activeTool === 'unclaim' ||
    activeTool === 'smite';

  const handleExport = () => {
    setIoOpen(true);
    setIoText(sim.snap());
    sim.setHint('Copy the JSON snapshot below to save your world externally');
    onForceSync();
  };

  const handleImport = () => {
    if (!ioOpen) {
      setIoOpen(true);
      sim.setHint('Paste a world snapshot into the box, then press Import');
      onForceSync();
      return;
    }
    if (ioText.trim() && sim.restore(ioText.trim())) {
      sim.setHint('World snapshot imported');
      setIoOpen(false);
      onForceSync();
    }
  };

  return (
    <div
      className="fixed bottom-[calc(0.5rem+env(safe-area-inset-bottom))] sm:bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center pointer-events-none w-[calc(100vw-16px)] sm:w-[min(960px,95vw)]"
    >
      {/* Top Collapse Handle + Single-Line Hint */}
      <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-1.5 min-h-[44px] sm:min-h-0 rounded-t-lg bg-[#101826]/95 border border-b-0 border-[#f4cb6d]/35 text-xs shadow-lg max-w-full">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 font-semibold text-[#f4cb6d] hover:text-[#ffe191] cursor-pointer whitespace-nowrap shrink-0"
        >
          {collapsed ? <ChevronUp className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> : <ChevronDown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
          <span className="sm:hidden">{collapsed ? 'Controls' : 'Hide'}</span>
          <span className="hidden sm:inline">{collapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
        </button>
        <span className="text-white/20 shrink-0" aria-hidden="true">
          |
        </span>
        <span className="text-[#d3dce8] truncate max-w-[54vw] sm:max-w-[560px]">{sim.hintText}</span>
      </div>

      {/* Main Collapsible Dock Body */}
      {!collapsed && (
        <div className="pointer-events-auto w-full rounded-xl rounded-t-none bg-[#101826]/95 border border-[#f4cb6d]/35 shadow-2xl overflow-hidden">
          {/* Tab Strip */}
          <div className="flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 border-b border-white/10 bg-[#0b121d]/95 overflow-x-auto thin-scroll">
            <div className="flex items-center gap-1 shrink-0">
              {(
                [
                  { id: 'tools', label: 'Tools', icon: <Wand2 className="w-3.5 h-3.5" /> },
                  { id: 'kingdoms', label: `Kingdoms (${sim.K.length})`, icon: <Crown className="w-3.5 h-3.5" /> },
                  { id: 'sim', label: 'World & Sim', icon: <Sliders className="w-3.5 h-3.5" /> },
                  { id: 'chronicle', label: 'Chronicle', icon: <ScrollText className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'bg-[#f4cb6d] text-[#0c1420] font-semibold shadow-sm'
                      : 'text-[#c4d0df] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onOpenGenie}
                className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-medium text-[#67e8f9] border border-[#22d3ee]/45 hover:bg-[#22d3ee]/15 transition-colors cursor-pointer whitespace-nowrap shrink-0 ml-1"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Genie 4</span>
                <span className="hidden sm:inline">Live World</span>
              </button>
            </div>

            {/* Quick Speed Cluster */}
            <div className="flex items-center gap-1 shrink-0">
              {[0, 1, 3, 8].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    sim.speed = spd;
                    onForceSync();
                  }}
                  className={`min-h-[40px] min-w-[36px] sm:min-h-0 sm:min-w-0 px-2.5 py-1 rounded text-xs font-mono-tabular transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    sim.speed === spd
                      ? 'bg-[#22d3ee]/20 text-[#7df1ff] border border-[#22d3ee]/50'
                      : 'text-[#a3b0c2] hover:text-white hover:bg-white/10 border border-transparent'
                  }`}
                  title={spd === 0 ? 'Pause simulation' : `Run simulation at ${spd}x`}
                >
                  {spd === 0 ? <Pause className="w-3 h-3 inline" /> : `${spd}×`}
                </button>
              ))}
            </div>
          </div>

          {/* Tab Content */}
          <div className="p-2.5 sm:p-3">
            {activeTab === 'tools' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-1 bg-[#0a1019] p-1 rounded-lg border border-white/10 overflow-x-auto thin-scroll">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setToolCat(cat.id);
                          const first = TOOLS.find((t) => t.category === cat.id);
                          if (first) onSelectTool(first.id);
                        }}
                        className={`inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          toolCat === cat.id
                            ? 'bg-[#22d3ee]/20 text-[#7df1ff] border border-[#22d3ee]/40'
                            : 'text-[#94a2b4] hover:text-white border border-transparent'
                        }`}
                      >
                        {cat.icon}
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {(showBrush || activeTool === 'found' || toolCat === 'rule') && (
                    <div className="flex items-center gap-3 overflow-x-auto thin-scroll">
                      {showBrush && (
                        <label className="inline-flex items-center gap-2 text-xs text-[#c7d3e3] shrink-0">
                          <span>Brush</span>
                          <input
                            type="range"
                            min={1}
                            max={8}
                            value={sim.brush}
                            onChange={(e) => {
                              sim.brush = Number(e.target.value);
                              onForceSync();
                            }}
                            className="realm-range w-24"
                          />
                          <span className="font-mono-tabular w-4 text-right text-[#f4cb6d]">{sim.brush}</span>
                        </label>
                      )}

                      {(activeTool === 'found' || toolCat === 'rule') && (
                        <input
                          type="text"
                          value={customKingdomName}
                          onChange={(e) => onCustomKingdomNameChange(e.target.value)}
                          placeholder="Custom kingdom name"
                          className="w-40 sm:w-44 h-9 sm:h-auto rounded-lg bg-[#0b1017] border border-white/15 px-2.5 py-1 text-xs text-[#f3efe6] placeholder:text-[#6f7b8c] focus:outline-none focus:border-[#f4cb6d]"
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible thin-scroll pb-1 sm:pb-0">
                  {filteredTools.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onSelectTool(tool.id)}
                      title={tool.hint}
                      className={`min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                        activeTool === tool.id
                          ? 'bg-[#f4cb6d] text-[#0c1420] border-[#ffe39c] font-semibold shadow-sm'
                          : 'bg-[#172233] text-[#dbe4f0] border-white/10 hover:bg-[#203047]'
                      }`}
                    >
                      {tool.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'kingdoms' && (
              <div className="max-h-[34vh] sm:max-h-56 overflow-y-auto thin-scroll pr-1 flex flex-col gap-3">
                {/* Kingdom selector strip */}
                {sim.K.length === 0 ? (
                  <p className="text-xs text-[#9aa5b4]">
                    No kingdoms exist yet. Switch to the Tools tab, choose Found, and click open land.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {sim.K.map((k) => {
                      const cities = sim.C.filter((c) => c.k === k.id);
                      const pop = cities.reduce((s, c) => s + c.pop, 0);
                      const isSel = k.id === sim.sel || (sim.allianceDraft?.includes(k.id) ?? false);
                      return (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => {
                            if (sim.allianceDraft) {
                              sim.toggleAllianceDraft(k.id);
                            } else {
                              sim.sel = k.id;
                              sim.overlayDirty = true;
                              onFocusKingdom(k.id);
                            }
                            onForceSync();
                          }}
                          className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-[#1b2535] border-[#e2b96f]/70'
                              : 'bg-[#141c28] border-white/10 hover:bg-[#192332]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: k.col }}
                              />
                              <span className="text-xs font-semibold text-[#f3efe6] truncate">
                                {k.emp ? `Empire of ${k.name}` : k.name}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono-tabular text-[#c5cedb] shrink-0">
                              {Math.floor(pop)} pop · {cities.length} cities
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-[#9aa5b4] font-mono-tabular truncate">
                            Mil {Math.floor(k.mil)} · Gold {Math.floor(k.gold)} · Morale {Math.floor(k.hap ?? 55)}% · Risk {Math.floor(k.risk ?? 0)}%
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Alliance Draft Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                  <input
                    type="text"
                    value={allianceName}
                    onChange={(e) => setAllianceName(e.target.value)}
                    placeholder="Alliance name"
                    className="w-40 rounded-lg bg-[#0b1017] border border-white/15 px-2.5 py-1 text-xs text-[#f3efe6] placeholder:text-[#6f7b8c] focus:outline-none focus:border-[#e2b96f]"
                  />
                  {!sim.allianceDraft ? (
                    <button
                      type="button"
                      onClick={() => {
                        sim.startAllianceDraft();
                        onForceSync();
                      }}
                      className="px-3 py-1 rounded-lg bg-[#192332] border border-white/15 text-xs text-[#e2b96f] hover:bg-[#223045] cursor-pointer whitespace-nowrap"
                    >
                      Draft Alliance
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (sim.confirmAlliance(allianceName)) setAllianceName('');
                          onForceSync();
                        }}
                        className="px-3 py-1 rounded-lg bg-[#e2b96f] text-[#101620] text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Confirm Alliance ({sim.allianceDraft.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sim.cancelAllianceDraft();
                          onForceSync();
                        }}
                        className="px-3 py-1 rounded-lg bg-white/10 text-xs text-[#c5cedb] cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </>
                  )}

                  {sim.BL.map((b) => (
                    <div
                      key={b.id}
                      className="inline-flex items-center gap-2 text-xs text-[#c5cedb] pl-2 border-l border-white/15"
                    >
                      <span>{b.name} ({b.m.map((id) => sim.kname(id)).join(', ')})</span>
                      <button
                        type="button"
                        onClick={() => sim.performAction(b.id, sim.sel, 'bx+')}
                        className="text-[#e2b96f] hover:underline cursor-pointer"
                      >
                        +Add
                      </button>
                      <button
                        type="button"
                        onClick={() => sim.performAction(b.id, sim.sel, 'bxd')}
                        className="text-red-400 hover:underline cursor-pointer"
                      >
                        Dissolve
                      </button>
                    </div>
                  ))}
                </div>

                {/* Selected Kingdom Statecraft & Diplomacy */}
                {selectedKingdom && (
                  <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#f8e1a6]">
                        {selectedKingdom.name} · Boats {selectedKingdom.boats | 0} · Warships {selectedKingdom.ships | 0} · {selectedKingdom.stance}
                        {selectedKingdom.over != null && sim.kget(selectedKingdom.over)
                          ? ` · Vassal of ${sim.kname(selectedKingdom.over)}`
                          : ''}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          ['tr', 'Mil +10'],
                          ['untr', 'Mil -10'],
                          ['g+', 'Gold +50'],
                          ['h+', 'Morale +10'],
                          ['bt', '+Boat'],
                          ['sh', '+Ship'],
                          ['frz', selectedKingdom.fz ? 'Unfreeze' : 'Freeze'],
                          ['rev', 'Revolt'],
                          ['all', 'All-Out'],
                        ].map(([act, lbl]) => (
                          <button
                            key={act}
                            type="button"
                            onClick={() => sim.performAction(selectedKingdom.id, 0, act, customKingdomName)}
                            className="px-2 py-1 rounded bg-[#182230] border border-white/10 text-[11px] text-[#d6dde6] hover:bg-[#233145] cursor-pointer whitespace-nowrap"
                          >
                            {lbl}
                          </button>
                        ))}
                        {(['st0', 'st1', 'st2'] as const).map((st, idx) => {
                          const label = ['Peaceful', 'Neutral', 'Aggressive'][idx];
                          const active = selectedKingdom.stance === label.toLowerCase();
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => sim.performAction(selectedKingdom.id, 0, st)}
                              className={`px-2 py-1 rounded text-[11px] border cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-[#e2b96f] text-[#101620] border-[#e2b96f]'
                                  : 'bg-[#182230] text-[#b7c2d0] border-white/10 hover:bg-[#233145]'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                        {customKingdomName.trim() && (
                          <button
                            type="button"
                            onClick={() => sim.performAction(selectedKingdom.id, 0, 'rn', customKingdomName)}
                            className="px-2 py-1 rounded bg-[#e2b96f]/20 border border-[#e2b96f]/40 text-[11px] text-[#f8e1a6] cursor-pointer whitespace-nowrap"
                          >
                            Rename
                          </button>
                        )}
                      </div>
                    </div>

                    {sim.K.length > 1 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                        {sim.K.filter((other) => other.id !== selectedKingdom.id).map((other) => {
                          const r = sim.rel(selectedKingdom.id, other.id);
                          return (
                            <div
                              key={other.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0c1119] border border-white/10 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-sm shrink-0"
                                  style={{ backgroundColor: other.col }}
                                />
                                <span className="truncate font-medium text-[#e7e3da]">{other.name}</span>
                                <span
                                  className={`text-[11px] shrink-0 ${
                                    r.s === 'war'
                                      ? 'text-red-400'
                                      : r.s === 'ally'
                                      ? 'text-emerald-400'
                                      : 'text-[#8c98a8]'
                                  }`}
                                >
                                  {r.s === 'war' ? 'War' : r.s === 'ally' ? 'Allied' : 'Peace'} · {r.v | 0}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {[
                                  ['war', 'War'],
                                  ['peace', 'Peace'],
                                  ['ally', 'Ally'],
                                  ['gift', 'Gift'],
                                  ['vas', 'Vassal'],
                                ].map(([act, lbl]) => (
                                  <button
                                    key={act}
                                    type="button"
                                    onClick={() => sim.performAction(selectedKingdom.id, other.id, act)}
                                    className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] text-[#e2e7ef] cursor-pointer whitespace-nowrap"
                                  >
                                    {lbl}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'sim' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#d6dde6]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sim.autoColonize}
                        onChange={(e) => {
                          sim.autoColonize = e.target.checked;
                          onForceSync();
                        }}
                        className="accent-[#e2b96f]"
                      />
                      Auto colonize
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sim.autoDiplomacy}
                        onChange={(e) => {
                          sim.autoDiplomacy = e.target.checked;
                          onForceSync();
                        }}
                        className="accent-[#e2b96f]"
                      />
                      Auto diplomacy
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sim.noWar}
                        onChange={(e) => {
                          sim.noWar = e.target.checked;
                          if (sim.noWar) sim.peaceAll();
                          else sim.say('Wars are permitted again');
                          onForceSync();
                        }}
                        className="accent-[#e2b96f]"
                      />
                      No war mode
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sim.noRevolt}
                        onChange={(e) => {
                          sim.noRevolt = e.target.checked;
                          sim.say(sim.noRevolt ? 'No-revolt mode enabled' : 'Revolts are permitted again');
                          onForceSync();
                        }}
                        className="accent-[#e2b96f]"
                      />
                      No revolt mode
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onNewWorld}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e2b96f] text-[#101620] text-xs font-semibold hover:bg-[#ecc987] cursor-pointer whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      New World
                    </button>
                    <button
                      type="button"
                      onClick={onSaveWorld}
                      className="px-3 py-1.5 rounded-lg bg-[#17202d] border border-white/15 text-xs text-[#e7e3da] hover:bg-[#223044] cursor-pointer whitespace-nowrap"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={onLoadWorld}
                      className="px-3 py-1.5 rounded-lg bg-[#17202d] border border-white/15 text-xs text-[#e7e3da] hover:bg-[#223044] cursor-pointer whitespace-nowrap"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={handleExport}
                      className="px-3 py-1.5 rounded-lg bg-[#17202d] border border-white/15 text-xs text-[#e7e3da] hover:bg-[#223044] cursor-pointer whitespace-nowrap"
                    >
                      Export
                    </button>
                    <button
                      type="button"
                      onClick={handleImport}
                      className="px-3 py-1.5 rounded-lg bg-[#17202d] border border-white/15 text-xs text-[#e7e3da] hover:bg-[#223044] cursor-pointer whitespace-nowrap"
                    >
                      Import
                    </button>
                  </div>
                </div>

                {ioOpen && (
                  <div className="flex items-center gap-2">
                    <textarea
                      value={ioText}
                      onChange={(e) => setIoText(e.target.value)}
                      rows={2}
                      placeholder="Paste exported JSON world snapshot here..."
                      className="flex-1 rounded-lg bg-[#0b1017] border border-white/15 px-3 py-1.5 text-xs font-mono text-[#d6dde6] focus:outline-none focus:border-[#e2b96f]"
                    />
                    <button
                      type="button"
                      onClick={() => setIoOpen(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 text-xs text-[#b7c2d0] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'chronicle' && (
              <div className="max-h-[30vh] sm:max-h-44 overflow-y-auto thin-scroll flex flex-col gap-1 pr-1">
                {sim.LOG.map((entry, idx) => (
                  <div
                    key={`${idx}-${entry.slice(0, 12)}`}
                    className={`text-xs py-1 border-b border-white/5 ${
                      idx === 0 ? 'text-[#f8e1a6] font-medium' : 'text-[#a5b0c0]'
                    }`}
                  >
                    {entry}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
