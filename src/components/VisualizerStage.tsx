import React, { useEffect, useRef } from 'react';
import { AudioEngine } from '../audio/AudioEngine';
import { YouTubeSyncEngine } from '../audio/YouTubeSyncEngine';
import { VisualizerRenderer } from '../visualizer/VisualizerRenderer';
import { AudioSourceMode, BarCount, VisualizerStyleSpec } from '../types/audio';
import { YTPlayerInstance } from './YouTubePlayerPanel';

interface VisualizerStageProps {
  audioEngine: AudioEngine;
  youtubeSyncEngine: YouTubeSyncEngine;
  sourceMode: AudioSourceMode;
  currentStyle: VisualizerStyleSpec;
  barCount: BarCount;
  micActive: boolean;
  youtubePlaying: boolean;
  youtubeBpm: number;
  youtubePlayerRef: React.MutableRefObject<YTPlayerInstance | null>;
  className?: string;
}

export const VisualizerStage: React.FC<VisualizerStageProps> = ({
  audioEngine,
  youtubeSyncEngine,
  sourceMode,
  currentStyle,
  barCount,
  micActive,
  youtubePlaying,
  youtubeBpm,
  youtubePlayerRef,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<VisualizerRenderer | null>(null);

  const stateRef = useRef({
    sourceMode,
    currentStyle,
    barCount,
    micActive,
    youtubePlaying,
    youtubeBpm,
  });

  stateRef.current = {
    sourceMode,
    currentStyle,
    barCount,
    micActive,
    youtubePlaying,
    youtubeBpm,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new VisualizerRenderer();
    }

    let cssW = container.clientWidth || 1024;
    let cssH = container.clientHeight || 480;

    const resizeCanvas = () => {
      cssW = Math.max(300, container.clientWidth);
      cssH = Math.max(260, container.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(container);

    let rafId = 0;
    let lastTimeMs = performance.now();
    let ytTimeSec = 0;

    const tick = (nowMs: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;

      const s = stateRef.current;
      let frame;

      if (s.micActive) {
        // Genuine live microphone Web Audio FFT (syncs live to YouTube or room audio!)
        frame = audioEngine.getAnalysisFrame(s.barCount, nowMs, dt, 1.15, true);
      } else if (s.sourceMode === 'local') {
        frame = audioEngine.getAnalysisFrame(s.barCount, nowMs, dt, 1.0, false);
      } else {
        const player = youtubePlayerRef.current;
        let isYtActuallyPlaying = s.youtubePlaying;
        try {
          if (player?.getPlayerState) {
            isYtActuallyPlaying = player.getPlayerState() === 1 || s.youtubePlaying;
          }
          if (isYtActuallyPlaying) {
            const pTime = player?.getCurrentTime?.();
            if (typeof pTime === 'number' && Number.isFinite(pTime)) {
              ytTimeSec = pTime;
            } else {
              ytTimeSec += dt;
            }
          }
        } catch {
          if (isYtActuallyPlaying) ytTimeSec += dt;
        }

        frame = youtubeSyncEngine.getSimulatedFrame(
          s.barCount,
          isYtActuallyPlaying,
          ytTimeSec,
          s.youtubeBpm,
          0.9,
          dt
        );
      }

      rendererRef.current!.render(ctx, cssW, cssH, s.currentStyle, frame, dt);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [audioEngine, youtubeSyncEngine, youtubePlayerRef]);

  return (
    <div ref={containerRef} className={`relative w-full h-full overflow-hidden ${className}`}>
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
