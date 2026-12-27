import React from 'react';
import {
  Film,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioSourceMode, MediaItem } from '../types/audio';
import { formatDuration } from './PlaylistPanel';

interface PlayerBarProps {
  sourceMode: AudioSourceMode;
  currentItem: MediaItem | null;
  youtubeTitle: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  hasLocalItems: boolean;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  sourceMode,
  currentItem,
  youtubeTitle,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  hasLocalItems,
  onPlayPause,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
}) => {
  const title =
    sourceMode === 'local'
      ? currentItem?.title || 'No audio or video loaded'
      : youtubeTitle || 'Search or paste a YouTube link';

  const subtitle =
    sourceMode === 'local'
      ? currentItem
        ? `${currentItem.mediaKind === 'video' ? 'Local Video' : 'Local Audio'} · Real-Time FFT`
        : 'Upload MP3, WAV, MP4, WebM'
      : 'YouTube Player';

  return (
    <div className="border-t border-[#161D2F] bg-[#080B14] px-3.5 py-3 flex flex-col gap-2.5 shrink-0">
      {/* Now Playing Info */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[#0E1322] border border-[#1E293B] flex items-center justify-center text-cyan-400 shrink-0">
          {currentItem?.mediaKind === 'video' && sourceMode === 'local' ? (
            <Film className="w-4 h-4" />
          ) : (
            <Music2 className="w-4 h-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-100 truncate">{title}</p>
          <p className="text-[11px] text-slate-400 truncate">{subtitle}</p>
        </div>
      </div>

      {/* Seek Scrubber */}
      <div className="flex items-center gap-2">
        <span className="font-mono tabular-nums text-[10px] text-slate-400 w-9 text-right shrink-0">
          {formatDuration(currentTime)}
        </span>
        <input
          type="range"
          aria-label="Seek position"
          min={0}
          max={Math.max(1, duration)}
          step={0.1}
          value={Math.min(currentTime, Math.max(1, duration))}
          disabled={duration <= 0}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="studio-slider flex-1 disabled:opacity-40"
        />
        <span className="font-mono tabular-nums text-[10px] text-slate-500 w-9 shrink-0">
          {formatDuration(duration)}
        </span>
      </div>

      {/* Transport + Volume Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={sourceMode !== 'local' || !hasLocalItems}
            aria-label="Previous file"
            className="p-1.5 rounded-md text-slate-300 hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onPlayPause}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={sourceMode !== 'local' || !hasLocalItems}
            aria-label="Next file"
            className="p-1.5 rounded-md text-slate-300 hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="p-1.5 rounded-md text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="studio-slider w-24"
          />
        </div>
      </div>
    </div>
  );
};
