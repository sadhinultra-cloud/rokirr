import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Repeat,
  Search,
  Shuffle,
  Terminal,
} from 'lucide-react';
import { StyleFamily, VisualizerStyleSpec } from '../types/audio';
import { ALL_STYLES, STYLE_FAMILIES } from '../visualizer/styleCatalog';

interface StylePickerBarProps {
  currentStyle: VisualizerStyleSpec;
  autoCycle: boolean;
  onSelectStyle: (style: VisualizerStyleSpec) => void;
  onPrevStyle: () => void;
  onNextStyle: () => void;
  onRandomStyle: () => void;
  onToggleAutoCycle: () => void;
}

export const StylePickerBar: React.FC<StylePickerBarProps> = ({
  currentStyle,
  autoCycle,
  onSelectStyle,
  onPrevStyle,
  onNextStyle,
  onRandomStyle,
  onToggleAutoCycle,
}) => {
  const [activeFamily, setActiveFamily] = useState<StyleFamily | 'all'>('all');
  const [query, setQuery] = useState('');

  const hackerStyles = useMemo(
    () => ALL_STYLES.filter((s) => s.family === 'hacker'),
    []
  );

  const handleQuickHacker = () => {
    if (hackerStyles.length === 0) return;
    if (currentStyle.family === 'hacker') {
      const pos = hackerStyles.findIndex((s) => s.id === currentStyle.id);
      onSelectStyle(hackerStyles[(pos + 1) % hackerStyles.length]);
    } else {
      onSelectStyle(hackerStyles[0]);
    }
    setActiveFamily('hacker');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_STYLES.filter((s) => {
      if (activeFamily !== 'all' && s.family !== activeFamily) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.familyLabel.toLowerCase().includes(q) ||
        String(s.index).includes(q)
      );
    });
  }, [activeFamily, query]);

  const isHackerActive = currentStyle.family === 'hacker';

  return (
    <section
      aria-label="Beat Sync Style Controls"
      className="h-full min-h-0 rounded-xl bg-[#0B0F1A] border border-[#1A2236] flex flex-col overflow-hidden"
    >
      {/* Header & Active Style Stepper */}
      <div className="p-3.5 border-b border-[#161D2F] flex flex-col gap-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white tracking-tight">Beat Sync Styles</h2>
            <p className="text-xs text-slate-400 truncate mt-0.5">
              {currentStyle.name} · {currentStyle.familyLabel}
            </p>
          </div>

          <div className="flex items-center rounded-lg border border-[#1E293B] bg-[#080B14] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={onPrevStyle}
              aria-label="Previous Beat-Sync style"
              className="p-1.5 text-slate-300 hover:text-cyan-300 hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono tabular-nums text-[11px] text-cyan-300 border-x border-[#1E293B]">
              {String(currentStyle.index).padStart(3, '0')}/{ALL_STYLES.length}
            </span>
            <button
              type="button"
              onClick={onNextStyle}
              aria-label="Next Beat-Sync style"
              className="p-1.5 text-slate-300 hover:text-cyan-300 hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Mode Actions: Hacker Mode, Random, Auto Mix */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={handleQuickHacker}
            title="Switch / Cycle Hacker Beat Sync Styles"
            className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isHackerActive
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-[#080B14] hover:bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" />
            Hacker
          </button>

          <button
            type="button"
            onClick={onRandomStyle}
            className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#080B14] hover:bg-[#131A2C] border border-[#1E293B] text-xs font-medium text-slate-200 hover:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5 shrink-0" />
            Random
          </button>

          <button
            type="button"
            onClick={onToggleAutoCycle}
            className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              autoCycle
                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-300'
                : 'bg-[#080B14] hover:bg-[#131A2C] border-[#1E293B] text-slate-300'
            }`}
          >
            <Repeat className="w-3.5 h-3.5 shrink-0" />
            Auto
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${ALL_STYLES.length} styles...`}
            className="w-full rounded-lg bg-[#080B14] border border-[#1E293B] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1">
          {STYLE_FAMILIES.map((fam) => {
            const active = activeFamily === fam.id;
            return (
              <button
                key={fam.id}
                type="button"
                onClick={() => setActiveFamily(fam.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? fam.id === 'hacker'
                      ? 'bg-emerald-400 text-slate-950 font-semibold'
                      : 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'bg-[#080B14] text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                }`}
              >
                {fam.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Height Scrollable 130-Style Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3 bg-[#080B14]">
        <div className="grid grid-cols-2 gap-2">
          {filtered.map((style) => {
            const selected = style.id === currentStyle.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => onSelectStyle(style)}
                className={`text-left rounded-lg p-2.5 border transition-colors cursor-pointer ${
                  selected
                    ? style.family === 'hacker'
                      ? 'bg-emerald-500/15 border-emerald-400'
                      : 'bg-cyan-500/12 border-cyan-400'
                    : 'bg-[#0B0F1A] hover:bg-[#12182B] border-[#1A2236]'
                }`}
              >
                <div
                  className="h-1 w-full rounded-full mb-2"
                  style={{
                    background: `linear-gradient(90deg, ${style.accentHex}, ${style.secondaryHex})`,
                  }}
                />
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                  <span>#{String(style.index).padStart(3, '0')}</span>
                  <span className="truncate ml-1">{style.familyLabel}</span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-slate-100 truncate">{style.name}</p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
