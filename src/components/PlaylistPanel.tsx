import React from 'react';
import { AudioLines, Film, Music2, Trash2, Upload } from 'lucide-react';
import { MediaItem } from '../types/audio';

interface PlaylistPanelProps {
  items: MediaItem[];
  currentItemId: string | null;
  isPlaying: boolean;
  onSelectItem: (item: MediaItem) => void;
  onRemoveItem: (itemId: string) => void;
  onTriggerUpload: () => void;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const PlaylistPanel: React.FC<PlaylistPanelProps> = ({
  items,
  currentItemId,
  isPlaying,
  onSelectItem,
  onRemoveItem,
  onTriggerUpload,
}) => {
  if (items.length === 0) {
    return (
      <button
        type="button"
        onClick={onTriggerUpload}
        className="w-full py-10 px-6 rounded-lg border border-dashed border-[#24304D] bg-[#080B14] hover:border-cyan-400/60 hover:bg-[#0B1020] flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
      >
        <Upload className="w-7 h-7 text-cyan-400" />
        <p className="text-sm font-medium text-slate-200">Upload Audio or Video</p>
        <p className="text-xs text-slate-500">MP3, WAV, MP4, WebM, MOV · Drag &amp; drop supported</p>
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400">
          {items.length} {items.length === 1 ? 'File' : 'Files'} · Real-Time FFT
        </span>
        <button
          type="button"
          onClick={onTriggerUpload}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131A2C] hover:bg-[#1B2540] border border-[#263352] text-xs font-medium text-cyan-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          Add Audio / Video
        </button>
      </div>

      <div className="divide-y divide-[#151C2E] border border-[#1A2236] rounded-lg bg-[#080B14]">
        {items.map((item) => {
          const isCurrent = item.id === currentItemId;
          return (
            <div
              key={item.id}
              className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                isCurrent ? 'bg-cyan-500/[0.08]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectItem(item)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div
                  className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 border ${
                    isCurrent
                      ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300'
                      : 'bg-[#0E1322] border-[#1E293B] text-slate-400 group-hover:text-slate-200'
                  }`}
                >
                  {isCurrent && isPlaying ? (
                    <AudioLines className="w-4 h-4 text-cyan-300" />
                  ) : item.mediaKind === 'video' ? (
                    <Film className="w-4 h-4" />
                  ) : (
                    <Music2 className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-medium truncate ${
                      isCurrent ? 'text-cyan-200' : 'text-slate-100'
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {item.mediaKind === 'video' ? 'Video' : 'Audio'} · {item.formatLabel}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular-nums text-xs text-slate-500">
                  {item.duration > 0 ? formatDuration(item.duration) : '--:--'}
                </span>

                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`Remove ${item.title}`}
                  className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
