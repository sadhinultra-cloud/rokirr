import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  FolderUp,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Shuffle,
  Youtube,
} from 'lucide-react';
import { AudioEngine } from './audio/AudioEngine';
import { YouTubeSyncEngine } from './audio/YouTubeSyncEngine';
import { PlayerBar } from './components/PlayerBar';
import { PlaylistPanel } from './components/PlaylistPanel';
import { StylePickerBar } from './components/StylePickerBar';
import { VisualizerStage } from './components/VisualizerStage';
import { YTPlayerInstance, YouTubePlayerPanel } from './components/YouTubePlayerPanel';
import { ALL_STYLES } from './visualizer/styleCatalog';
import {
  AudioSourceMode,
  BarCount,
  MediaItem,
  VisualizerStyleSpec,
} from './types/audio';

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
};

function getFullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? doc.msFullscreenElement ?? null;
}

async function enterElementFullscreen(el: HTMLElement): Promise<boolean> {
  const target = el as FullscreenElement;
  if (typeof target.requestFullscreen === 'function') {
    try {
      await target.requestFullscreen({ navigationUI: 'hide' });
      return true;
    } catch {
      await target.requestFullscreen();
      return true;
    }
  }
  if (typeof target.webkitRequestFullscreen === 'function') {
    await target.webkitRequestFullscreen();
    return true;
  }
  if (typeof target.msRequestFullscreen === 'function') {
    await target.msRequestFullscreen();
    return true;
  }
  return false;
}

async function exitCurrentFullscreen(): Promise<void> {
  const doc = document as FullscreenDocument;
  if (typeof doc.exitFullscreen === 'function') {
    await doc.exitFullscreen();
  } else if (typeof doc.webkitExitFullscreen === 'function') {
    await doc.webkitExitFullscreen();
  } else if (typeof doc.msExitFullscreen === 'function') {
    await doc.msExitFullscreen();
  }
}

export default function App() {
  const audioEngineRef = useRef<AudioEngine | null>(null);
  const youtubeSyncRef = useRef<YouTubeSyncEngine | null>(null);
  if (!audioEngineRef.current) {
    audioEngineRef.current = new AudioEngine();
  }
  if (!youtubeSyncRef.current) {
    youtubeSyncRef.current = new YouTubeSyncEngine();
  }

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaElRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const youtubePlayerRef = useRef<YTPlayerInstance | null>(null);
  const createdBlobUrlsRef = useRef<Set<string>>(new Set());

  const [sourceMode, setSourceMode] = useState<AudioSourceMode>('youtube');
  const [barCount, setBarCount] = useState<BarCount>(64);
  const [styleIndex, setStyleIndex] = useState(0);
  const [autoCycle, setAutoCycle] = useState(false);
  const [isAppFullscreen, setIsAppFullscreen] = useState(false);
  const [isStageFullscreen, setIsStageFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [items, setItems] = useState<MediaItem[]>([]);
  const [currentItemId, setCurrentItemId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);

  // YouTube state
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const [youtubeTitle, setYoutubeTitle] = useState('');
  const [youtubeBpm, setYoutubeBpm] = useState(126);
  const [youtubeTime, setYoutubeTime] = useState(0);
  const [youtubeDuration, setYoutubeDuration] = useState(0);

  // Live Microphone FFT Beat-Sync state (works alongside YouTube playback!)
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const currentStyle: VisualizerStyleSpec = ALL_STYLES[styleIndex] || ALL_STYLES[0];
  const currentItem = items.find((i) => i.id === currentItemId) || null;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const currentItemIdRef = useRef(currentItemId);
  currentItemIdRef.current = currentItemId;

  useEffect(() => {
    const engine = audioEngineRef.current!;
    if (mediaElRef.current) {
      engine.attachMediaElement(mediaElRef.current);
    }

    const onFsChange = () => {
      const fsEl = getFullscreenElement();
      setIsAppFullscreen(fsEl === document.documentElement);
      setIsStageFullscreen(Boolean(fsEl && fsEl === stageContainerRef.current));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      engine.dispose();
      createdBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      createdBlobUrlsRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!fullscreenNotice) return;
    const id = window.setTimeout(() => setFullscreenNotice(null), 4000);
    return () => window.clearTimeout(id);
  }, [fullscreenNotice]);

  const handleToggleAppFullscreen = useCallback(async () => {
    setFullscreenNotice(null);
    try {
      const currentFs = getFullscreenElement();
      if (currentFs === document.documentElement) {
        await exitCurrentFullscreen();
        return;
      }
      if (currentFs) {
        await exitCurrentFullscreen();
      }
      const ok = await enterElementFullscreen(document.documentElement);
      if (!ok) {
        setFullscreenNotice('Your browser does not allow automatic fullscreen. Press F11 or use Add to Home Screen.');
      }
    } catch {
      setFullscreenNotice('Fullscreen was blocked by browser permissions. Open the app in a direct tab to hide browser bars.');
    }
  }, []);

  const handleToggleStageFullscreen = useCallback(async () => {
    const el = stageContainerRef.current;
    if (!el) return;
    setFullscreenNotice(null);
    try {
      const currentFs = getFullscreenElement();
      if (currentFs === el) {
        await exitCurrentFullscreen();
        return;
      }
      if (currentFs) {
        await exitCurrentFullscreen();
      }
      const ok = await enterElementFullscreen(el);
      if (!ok) {
        setFullscreenNotice('Fullscreen is not supported in this browser.');
      }
    } catch {
      setFullscreenNotice('Fullscreen was blocked by browser permissions.');
    }
  }, []);

  const handleToggleMic = useCallback(async () => {
    const engine = audioEngineRef.current!;
    setMicError(null);
    if (engine.isMicActive()) {
      engine.stopMicrophone();
      setMicActive(false);
      return;
    }

    try {
      await engine.startMicrophone();
      setMicActive(true);
    } catch {
      engine.stopMicrophone();
      setMicActive(false);
      setMicError('Microphone permission denied or unavailable. Please allow microphone access.');
    }
  }, []);

  const handlePrevStyle = useCallback(() => {
    setStyleIndex((prev) => (prev - 1 + ALL_STYLES.length) % ALL_STYLES.length);
  }, []);

  const handleNextStyle = useCallback(() => {
    setStyleIndex((prev) => (prev + 1) % ALL_STYLES.length);
  }, []);

  const handleRandomStyle = useCallback(() => {
    setStyleIndex((prev) => {
      let next = Math.floor(Math.random() * ALL_STYLES.length);
      if (next === prev) next = (prev + 1) % ALL_STYLES.length;
      return next;
    });
  }, []);

  const handleSelectStyle = useCallback((style: VisualizerStyleSpec) => {
    setStyleIndex(Math.max(0, style.index - 1));
  }, []);

  const activePlaying = sourceMode === 'local' ? isPlaying : youtubePlaying;
  useEffect(() => {
    if (!autoCycle || (!activePlaying && !micActive)) return;
    const id = window.setInterval(() => {
      handleRandomStyle();
    }, 12000);
    return () => window.clearInterval(id);
  }, [autoCycle, activePlaying, micActive, handleRandomStyle]);

  const selectAndLoadItem = useCallback(async (item: MediaItem, autoPlay: boolean) => {
    setSourceMode('local');
    setCurrentItemId(item.id);
    setCurrentTime(0);

    try {
      youtubePlayerRef.current?.pauseVideo?.();
    } catch {
      // ignore
    }
    setYoutubePlaying(false);

    const engine = audioEngineRef.current!;
    try {
      await engine.loadAndPlayMedia(item.url, autoPlay);
      setDuration(item.duration || engine.getDuration());
      setIsPlaying(autoPlay);
    } catch {
      setIsPlaying(false);
    }
  }, []);

  const handleNextItem = useCallback(() => {
    const list = itemsRef.current;
    if (list.length === 0) return;
    const idx = list.findIndex((t) => t.id === currentItemIdRef.current);
    const next = list[(idx + 1) % list.length];
    void selectAndLoadItem(next, true);
  }, [selectAndLoadItem]);

  const handlePrevItem = useCallback(() => {
    const list = itemsRef.current;
    if (list.length === 0) return;
    const engine = audioEngineRef.current!;
    if (engine.getCurrentTime() > 3) {
      engine.seek(0);
      setCurrentTime(0);
      return;
    }
    const idx = list.findIndex((t) => t.id === currentItemIdRef.current);
    const prev = list[(idx - 1 + list.length) % list.length];
    void selectAndLoadItem(prev, true);
  }, [selectAndLoadItem]);

  useEffect(() => {
    if (!activePlaying) return;

    const timer = window.setInterval(() => {
      if (sourceMode === 'local') {
        const engine = audioEngineRef.current!;
        setCurrentTime(engine.getCurrentTime());
        const d = engine.getDuration();
        if (d > 0) setDuration(d);
      } else {
        try {
          const p = youtubePlayerRef.current;
          const t = p?.getCurrentTime?.() ?? 0;
          const d = p?.getDuration?.() ?? 0;
          if (Number.isFinite(t)) setYoutubeTime(t);
          if (Number.isFinite(d) && d > 0) setYoutubeDuration(d);
        } catch {
          // ignore
        }
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [activePlaying, sourceMode]);

  const handleSwitchSource = (mode: AudioSourceMode) => {
    if (mode === sourceMode) return;
    if (mode === 'youtube') {
      audioEngineRef.current?.pause();
      setIsPlaying(false);
    } else {
      try {
        youtubePlayerRef.current?.pauseVideo?.();
      } catch {
        // ignore
      }
      setYoutubePlaying(false);
    }
    setSourceMode(mode);
  };

  const handlePlayPause = useCallback(async () => {
    if (sourceMode === 'youtube') {
      const player = youtubePlayerRef.current;
      if (!player) return;
      try {
        if (youtubePlaying) player.pauseVideo();
        else player.playVideo();
      } catch {
        // ignore
      }
      return;
    }

    const engine = audioEngineRef.current!;
    if (isPlaying) {
      engine.pause();
      setIsPlaying(false);
      return;
    }

    if (!currentItem) {
      if (items.length > 0) {
        await selectAndLoadItem(items[0], true);
      } else {
        fileInputRef.current?.click();
      }
      return;
    }

    try {
      await engine.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, [sourceMode, youtubePlaying, isPlaying, currentItem, items, selectAndLoadItem]);

  const handleSeek = (val: number) => {
    if (sourceMode === 'local') {
      audioEngineRef.current?.seek(val);
      setCurrentTime(val);
    } else {
      try {
        youtubePlayerRef.current?.seekTo?.(val, true);
        setYoutubeTime(val);
      } catch {
        // ignore
      }
    }
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (muted && val > 0) {
      setMuted(false);
      audioEngineRef.current?.setMuted(false);
    }
    audioEngineRef.current?.setVolume(val);
    try {
      youtubePlayerRef.current?.setVolume?.(Math.round(val * 100));
    } catch {
      // ignore
    }
  };

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioEngineRef.current?.setMuted(next);
      try {
        if (next) youtubePlayerRef.current?.mute?.();
        else youtubePlayerRef.current?.unMute?.();
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleFilesAdded = useCallback(
    (fileList: FileList) => {
      const validFiles = Array.from(fileList).filter(
        (f) =>
          f.type.startsWith('audio/') ||
          f.type.startsWith('video/') ||
          /\.(mp3|wav|ogg|flac|m4a|aac|mp4|webm|mov|mkv|m4v)$/i.test(f.name)
      );
      if (validFiles.length === 0) return;

      const newItems: MediaItem[] = validFiles.map((file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        createdBlobUrlsRef.current.add(objectUrl);
        const isVideo =
          file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(file.name);
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        return {
          id: `media-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          title: cleanName,
          mediaKind: isVideo ? 'video' : 'audio',
          url: objectUrl,
          duration: 0,
          formatLabel: file.name.split('.').pop()?.toUpperCase() || (isVideo ? 'VIDEO' : 'AUDIO'),
        };
      });

      setItems((prev) => [...newItems, ...prev]);
      void selectAndLoadItem(newItems[0], true);
    },
    [selectAndLoadItem]
  );

  const handleRemoveItem = useCallback((itemId: string) => {
    setItems((prev) => {
      const target = prev.find((t) => t.id === itemId);
      if (target?.url) {
        URL.revokeObjectURL(target.url);
        createdBlobUrlsRef.current.delete(target.url);
      }
      const nextList = prev.filter((t) => t.id !== itemId);

      if (currentItemIdRef.current === itemId) {
        audioEngineRef.current?.pause();
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        setCurrentItemId(nextList[0]?.id ?? null);
      }
      return nextList;
    });
  }, []);

  const handleYoutubePlayerReady = useCallback((player: YTPlayerInstance | null) => {
    youtubePlayerRef.current = player;
  }, []);

  const handleYoutubeStateChange = useCallback(
    (playing: boolean, title: string, dur: number) => {
      setYoutubePlaying(playing);
      if (title) setYoutubeTitle(title);
      if (dur > 0) setYoutubeDuration(dur);
    },
    []
  );

  const activeTime = sourceMode === 'local' ? currentTime : youtubeTime;
  const activeDuration = sourceMode === 'local' ? duration : youtubeDuration;
  const isLocalVideoVisible = sourceMode === 'local' && currentItem?.mediaKind === 'video';

  return (
    <div
      className="h-screen w-full overflow-x-auto overflow-y-hidden bg-[#05060A] text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        if (e.dataTransfer.files?.length) handleFilesAdded(e.dataTransfer.files);
      }}
    >
      <div className="h-full w-full min-w-[1080px] flex flex-col">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,video/*"
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              handleFilesAdded(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        {/* Compact Computer Monitor Top Header */}
        <header className="w-full border-b border-[#161D2F] bg-[#070912] shrink-0">
          <div className="w-full px-4 py-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h1 className="font-display font-bold text-lg tracking-wider text-white">
                BEAT <span className="text-cyan-400">SYNC</span>
              </h1>
              <span className="text-xs text-slate-500">
                Real-Time Music &amp; Video Visualizer
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* 64 / 128 Bars Toggle */}
              <div className="flex items-center p-0.5 rounded-lg bg-[#0B0F1A] border border-[#1E293B]">
                {([64, 128] as BarCount[]).map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setBarCount(count)}
                    className={`px-2.5 py-1 rounded-md font-mono tabular-nums text-xs font-medium transition-colors cursor-pointer ${
                      barCount === count
                        ? 'bg-[#172136] text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {count} Bars
                  </button>
                ))}
              </div>

              {/* Live Microphone Beat-Sync Toggle */}
              <button
                type="button"
                onClick={() => void handleToggleMic()}
                title="Use Microphone to beat sync live with YouTube or room music"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  micActive
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-[#0B0F1A] hover:bg-[#131A2C] border-[#1E293B] text-slate-200 hover:text-cyan-300'
                }`}
              >
                {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                <span>{micActive ? 'Mic ON' : 'Mic Sync'}</span>
              </button>

              {/* Visualizer-Only Fullscreen Button */}
              <button
                type="button"
                onClick={() => void handleToggleStageFullscreen()}
                title="Expand only the Beat Sync visualizer to full screen"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isStageFullscreen
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#0B0F1A] hover:bg-[#131A2C] border-[#1E293B] text-slate-200 hover:text-cyan-300'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Visualizer Full</span>
              </button>

              {/* Full Web App Fullscreen Button (hides browser search & menu bar) */}
              <button
                type="button"
                onClick={() => void handleToggleAppFullscreen()}
                title="Hide browser search & menu bar and show the entire web app in full screen"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isAppFullscreen
                    ? 'bg-cyan-400 border-cyan-300 text-slate-950'
                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                }`}
              >
                {isAppFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Expand className="w-3.5 h-3.5" />
                )}
                <span>{isAppFullscreen ? 'Exit Full Screen' : 'Full Screen App'}</span>
              </button>
            </div>
          </div>
          {fullscreenNotice && (
            <div className="px-4 py-1.5 bg-amber-500/10 border-t border-amber-500/25 text-[11px] text-amber-200 flex items-center justify-between gap-2">
              <span>{fullscreenNotice}</span>
              <button
                type="button"
                onClick={() => setFullscreenNotice(null)}
                className="text-amber-300 hover:text-white font-medium cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </header>

        {/* ALWAYS 3-COLUMN COMPUTER MONITOR WORKSPACE: Left = Beat Sync | Middle = Sync Style | Right = Music Player & Search */}
        <main className="flex-1 min-h-0 w-full p-3 grid grid-cols-12 gap-3">
          {/* COLUMN 1 (LEFT): LIVE BEAT SYNC VISUALIZER */}
          <section
            aria-label="Beat Sync Visualizer"
            ref={stageContainerRef}
            className={`col-span-5 h-full min-h-0 relative rounded-xl overflow-hidden bg-[#05060A] border flex flex-col transition-colors ${
              dragActive ? 'border-cyan-400' : 'border-[#1A2236]'
            } ${isStageFullscreen ? 'h-screen rounded-none border-0' : ''}`}
          >
            <div className="flex-1 min-h-0 relative">
              <VisualizerStage
                audioEngine={audioEngineRef.current}
                youtubeSyncEngine={youtubeSyncRef.current}
                sourceMode={sourceMode}
                currentStyle={currentStyle}
                barCount={barCount}
                micActive={micActive}
                youtubePlaying={youtubePlaying}
                youtubeBpm={youtubeBpm}
                youtubePlayerRef={youtubePlayerRef}
              />
            </div>

            {/* Bottom Visualizer Info Strip */}
            {!isStageFullscreen && (
              <div className="px-3.5 py-2 border-t border-[#161D2F] bg-[#070912] flex items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${currentStyle.accentHex}, ${currentStyle.secondaryHex})`,
                    }}
                  />
                  <span className="font-mono tabular-nums text-cyan-300 shrink-0">
                    #{String(currentStyle.index).padStart(3, '0')}
                  </span>
                  <span className="font-medium text-slate-100 truncate">{currentStyle.name}</span>
                </div>

                <span className="text-[11px] text-slate-400 shrink-0">
                  {micActive
                    ? 'Live Mic FFT'
                    : sourceMode === 'local'
                      ? 'Real-Time FFT'
                      : 'YouTube Sync'}
                </span>
              </div>
            )}

            {/* Fullscreen Floating Overlay Controls */}
            {isStageFullscreen && (
              <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4">
                <div className="flex justify-end pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => void handleToggleStageFullscreen()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080B14]/85 border border-[#1E293B] text-xs font-medium text-slate-100 hover:border-cyan-400 cursor-pointer"
                  >
                    <Minimize2 className="w-3.5 h-3.5 text-cyan-400" />
                    Exit Fullscreen
                  </button>
                </div>

                <div className="self-center flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#080B14]/85 border border-[#1E293B] pointer-events-auto">
                  <button
                    type="button"
                    onClick={handlePrevStyle}
                    aria-label="Previous style"
                    className="p-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono tabular-nums text-xs text-cyan-300">
                    #{String(currentStyle.index).padStart(3, '0')}
                  </span>
                  <span className="text-xs font-medium text-white">{currentStyle.name}</span>
                  <button
                    type="button"
                    onClick={handleNextStyle}
                    aria-label="Next style"
                    className="p-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRandomStyle}
                    aria-label="Random style"
                    className="p-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* COLUMN 2 (MIDDLE): SYNC STYLE SWITCHER & CONTROLS */}
          <div className="col-span-3 h-full min-h-0">
            <StylePickerBar
              currentStyle={currentStyle}
              autoCycle={autoCycle}
              onSelectStyle={handleSelectStyle}
              onPrevStyle={handlePrevStyle}
              onNextStyle={handleNextStyle}
              onRandomStyle={handleRandomStyle}
              onToggleAutoCycle={() => setAutoCycle((v) => !v)}
            />
          </div>

          {/* COLUMN 3 (RIGHT): MUSIC PLAYER & SEARCH (YOUTUBE SEARCH/LINK + LOCAL UPLOAD + PLAYER CONTROLS) */}
          <section
            aria-label="Music Player and Search"
            className="col-span-4 h-full min-h-0 rounded-xl bg-[#0B0F1A] border border-[#1A2236] flex flex-col overflow-hidden"
          >
            {/* Music Player Source Switcher Header */}
            <div className="p-3 border-b border-[#161D2F] flex flex-col gap-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white tracking-tight">
                  Music Player &amp; Search
                </h2>
                <span className="text-[11px] text-slate-400">
                  {sourceMode === 'local' ? 'Local Upload' : 'YouTube'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#080B14] border border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => handleSwitchSource('youtube')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    sourceMode === 'youtube'
                      ? 'bg-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5 shrink-0" />
                  YouTube Search
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSource('local')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    sourceMode === 'local'
                      ? 'bg-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FolderUp className="w-3.5 h-3.5 shrink-0" />
                  Local Upload
                </button>
              </div>
            </div>

            {/* Scrollable Player & Search Content Area */}
            <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3">
              {/* Local Audio & Video Tab (always mounted so <video> never detaches from Web Audio API) */}
              <div className={sourceMode === 'local' ? 'flex flex-col gap-3' : 'hidden'}>
                {micError && (
                  <p className="text-xs text-rose-400" role="alert">
                    {micError}
                  </p>
                )}

                <div
                  className={`rounded-lg overflow-hidden bg-black border border-[#1A2236] ${
                    isLocalVideoVisible ? 'block aspect-video max-h-[200px] w-full' : 'hidden'
                  }`}
                >
                  <video
                    ref={mediaElRef}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      if (Number.isFinite(dur) && dur > 0) {
                        setDuration(dur);
                        setItems((prev) =>
                          prev.map((t) =>
                            t.id === currentItemIdRef.current ? { ...t, duration: dur } : t
                          )
                        );
                      }
                    }}
                    onEnded={() => {
                      setIsPlaying(false);
                      handleNextItem();
                    }}
                    onPause={() => setIsPlaying(false)}
                    onPlay={() => setIsPlaying(true)}
                    className="w-full h-full object-contain"
                  />
                </div>

                <PlaylistPanel
                  items={items}
                  currentItemId={currentItemId}
                  isPlaying={isPlaying}
                  onSelectItem={(item) => void selectAndLoadItem(item, true)}
                  onRemoveItem={handleRemoveItem}
                  onTriggerUpload={() => fileInputRef.current?.click()}
                />
              </div>

              {/* YouTube Search & Link Tab (always mounted so player API stays ready) */}
              <div className={sourceMode === 'youtube' ? 'block' : 'hidden'}>
                <YouTubePlayerPanel
                  active={sourceMode === 'youtube'}
                  externalUrlRequest={null}
                  bpm={youtubeBpm}
                  micActive={micActive}
                  micError={micError}
                  onBpmChange={setYoutubeBpm}
                  onToggleMic={() => void handleToggleMic()}
                  onPlayerReady={handleYoutubePlayerReady}
                  onStateChange={handleYoutubeStateChange}
                />
              </div>
            </div>

            {/* Docked Transport, Seek & Volume Bar */}
            <PlayerBar
              sourceMode={sourceMode}
              currentItem={currentItem}
              youtubeTitle={youtubeTitle}
              isPlaying={activePlaying}
              currentTime={activeTime}
              duration={activeDuration}
              volume={volume}
              muted={muted}
              hasLocalItems={items.length > 0}
              onPlayPause={() => void handlePlayPause()}
              onPrev={handlePrevItem}
              onNext={handleNextItem}
              onSeek={handleSeek}
              onVolumeChange={handleVolumeChange}
              onToggleMute={handleToggleMute}
            />
          </section>
        </main>
      </div>
    </div>
  );
}
