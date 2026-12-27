import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Mic, MicOff, Play, Search, Youtube } from 'lucide-react';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        config: {
          videoId?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoData?: () => { title?: string; author?: string; video_id?: string };
  destroy: () => void;
}

interface YouTubeSearchResult {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  thumbnail: string;
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return vParam;
      }
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (window.YT && window.YT.Player) {
    return Promise.resolve();
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      resolve();
    };

    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame Player API.'));
      };
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

interface YouTubePlayerPanelProps {
  active: boolean;
  externalUrlRequest: { url: string; nonce: number } | null;
  bpm: number;
  micActive: boolean;
  micError: string | null;
  onBpmChange: (bpm: number) => void;
  onToggleMic: () => void;
  onPlayerReady: (player: YTPlayerInstance | null) => void;
  onStateChange: (isPlaying: boolean, title: string, duration: number) => void;
}

export const YouTubePlayerPanel: React.FC<YouTubePlayerPanelProps> = ({
  active,
  externalUrlRequest,
  bpm,
  micActive,
  micError,
  onBpmChange,
  onToggleMic,
  onPlayerReady,
  onStateChange,
}) => {
  const [queryInput, setQueryInput] = useState('');
  const [loadedVideoId, setLoadedVideoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);

  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<YouTubeSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const lastHandledNonceRef = useRef<number>(-1);

  useEffect(() => {
    void loadYouTubeIframeAPI().catch(() => {});
  }, []);

  useEffect(() => {
    if (!active && playerRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    }
  }, [active]);

  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        onPlayerReady(null);
      }
    };
  }, [onPlayerReady]);

  const loadVideoById = useCallback(
    async (videoId: string, fallbackTitle?: string) => {
      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        setErrorMsg('Invalid YouTube video ID.');
        return;
      }

      setErrorMsg(null);
      setLoadingVideo(true);

      try {
        await loadYouTubeIframeAPI();
      } catch {
        setLoadingVideo(false);
        setErrorMsg('Could not load YouTube Player API. Check your connection.');
        return;
      }

      if (!window.YT?.Player || !playerContainerRef.current) {
        setLoadingVideo(false);
        return;
      }

      setLoadedVideoId(videoId);

      if (playerRef.current) {
        try {
          playerRef.current.loadVideoById(videoId);
          playerRef.current.playVideo();
          setLoadingVideo(false);
          if (fallbackTitle) {
            onStateChange(true, fallbackTitle, 0);
          }
          return;
        } catch {
          try {
            playerRef.current.destroy();
          } catch {
            // ignore
          }
          playerRef.current = null;
        }
      }

      const mountNode = document.createElement('div');
      playerContainerRef.current.replaceChildren(mountNode);

      const player = new window.YT.Player(mountNode, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          enablejsapi: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            playerRef.current = ev.target;
            onPlayerReady(ev.target);
            setLoadingVideo(false);
            ev.target.playVideo();
          },
          onStateChange: (ev) => {
            const playing = ev.data === window.YT?.PlayerState.PLAYING;
            const info = ev.target.getVideoData?.();
            const dur = ev.target.getDuration?.() || 0;
            onStateChange(
              playing,
              info?.title || fallbackTitle || `YouTube Video (${videoId})`,
              dur
            );
          },
          onError: () => {
            setLoadingVideo(false);
            setErrorMsg('This video cannot be embedded. Try another song or YouTube link.');
            onStateChange(false, '', 0);
          },
        },
      });

      playerRef.current = player;
    },
    [onPlayerReady, onStateChange]
  );

  const runSearch = useCallback(async (query: string) => {
    setErrorMsg(null);
    setSearching(true);
    setHasSearched(true);
    try {
      const resp = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`);
      const data = (await resp.json()) as { results?: YouTubeSearchResult[]; error?: string };
      if (!resp.ok) {
        setSearchResults([]);
        setErrorMsg(data.error || 'Could not search YouTube right now.');
        return;
      }
      const items = Array.isArray(data.results) ? data.results : [];
      setSearchResults(items);
      if (items.length === 0) {
        setErrorMsg('No YouTube videos found for that search. Try another song name or paste a link.');
      }
    } catch {
      setSearchResults([]);
      setErrorMsg('Search failed. Check your connection or paste a YouTube link directly.');
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (
      externalUrlRequest &&
      externalUrlRequest.nonce !== lastHandledNonceRef.current &&
      externalUrlRequest.url.trim()
    ) {
      lastHandledNonceRef.current = externalUrlRequest.nonce;
      const vid = extractYouTubeVideoId(externalUrlRequest.url);
      if (vid) {
        setQueryInput(externalUrlRequest.url.trim());
        void loadVideoById(vid);
      }
    }
  }, [externalUrlRequest, loadVideoById]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) return;

    const extractedId = extractYouTubeVideoId(trimmed);
    if (extractedId) {
      void loadVideoById(extractedId);
    } else {
      void runSearch(trimmed);
    }
  };

  const looksLikeLink = Boolean(extractYouTubeVideoId(queryInput));

  return (
    <div className="flex flex-col gap-3.5">
      {/* Unified YouTube Link OR Song Search Input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search YouTube songs or paste a YouTube link..."
            aria-label="Search YouTube or paste a YouTube video link"
            className="w-full bg-[#080B14] border border-[#1E293B] rounded-lg pl-9 pr-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 transition-colors"
          />
        </div>
        <button
          type="submit"
          disabled={loadingVideo || searching || !queryInput.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
        >
          {searching || loadingVideo ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : looksLikeLink ? (
            <Play className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Search className="w-3.5 h-3.5" />
          )}
          {searching ? 'Searching...' : loadingVideo ? 'Loading...' : looksLikeLink ? 'Play Link' : 'Search'}
        </button>
      </form>

      {errorMsg && (
        <p className="text-xs text-rose-400 flex items-center gap-1.5" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {errorMsg}
        </p>
      )}

      {/* Single-Column Vertical Stack for Right Music Player Pane */}
      <div className="flex flex-col gap-3">
        {/* Embedded Player */}
        <div className="flex flex-col gap-2">
          <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-[#05060A] border border-[#1A2236] max-h-[210px]">
            <div ref={playerContainerRef} className="w-full h-full" />
            {!loadedVideoId && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 gap-1.5 pointer-events-none">
                <Youtube className="w-7 h-7 text-slate-600" />
                <p className="text-xs text-slate-400">
                  Search any song above or paste a YouTube link
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={onToggleMic}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                micActive
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-[#080B14] hover:bg-[#131A2C] border-[#1E293B] text-slate-200 hover:border-cyan-400/60'
              }`}
            >
              {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-cyan-400" />}
              {micActive ? 'Mic Sync: ON' : 'Mic Sync'}
            </button>

            {micActive ? (
              <span className="text-[11px] text-emerald-300 font-mono">
                Live Real FFT
              </span>
            ) : (
              <label className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular-nums text-cyan-300">{bpm} BPM</span>
                <input
                  type="range"
                  aria-label="YouTube visual beat speed"
                  min={70}
                  max={180}
                  step={1}
                  value={bpm}
                  onChange={(e) => onBpmChange(Number(e.target.value))}
                  className="studio-slider w-20"
                />
              </label>
            )}
          </div>

          {micError && (
            <p className="text-xs text-rose-400 flex items-center gap-1.5" role="alert">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {micError}
            </p>
          )}
        </div>

        {/* Search Results List */}
        {searchResults.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Search Results ({searchResults.length})</span>
              <span className="text-slate-500">Click to play</span>
            </div>

            <div className="divide-y divide-[#151C2E] border border-[#1A2236] rounded-lg bg-[#080B14]">
              {searchResults.map((item) => {
                const isSelected = loadedVideoId === item.videoId;
                return (
                  <button
                    key={item.videoId}
                    type="button"
                    onClick={() => void loadVideoById(item.videoId, item.title)}
                    className={`w-full flex items-center gap-2.5 p-2 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-cyan-500/12' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="relative w-20 h-12 rounded-md overflow-hidden bg-black shrink-0 border border-[#1E293B]">
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                      {item.duration && (
                        <span className="absolute bottom-0.5 right-0.5 px-1 py-0.5 rounded bg-black/80 font-mono text-[9px] text-slate-100 leading-none">
                          {item.duration}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-medium line-clamp-2 ${
                          isSelected ? 'text-cyan-300' : 'text-slate-100'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400 truncate">
                        {item.channel}
                        {item.views ? ` · ${item.views}` : ''}
                      </p>
                    </div>

                    <span
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-[#12182B] text-slate-300'
                      }`}
                    >
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {hasSearched && !searching && searchResults.length === 0 && !errorMsg && (
          <p className="text-xs text-slate-500">No results found.</p>
        )}
      </div>
    </div>
  );
};
