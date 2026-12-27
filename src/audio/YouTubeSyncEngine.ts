import { AudioAnalysisFrame, BarCount } from '../types/audio';

/**
 * Clearly separated, transparent Visual Sync Engine for YouTube IFrame playback.
 *
 * IMPORTANT:
 * YouTube's official IFrame Player API does not expose its audio stream to Web Audio API
 * due to browser cross-origin media isolation. This engine NEVER claims to perform real
 * FFT audio analysis — it always reports `isGenuineFFT: false` and drives a tempo-synced
 * mathematical visual profile strictly while the YouTube player reports PLAYING state.
 * When paused, buffering, or stopped, all bars immediately decay smoothly to zero.
 */
export class YouTubeSyncEngine {
  private bars64 = new Float32Array(64);
  private peaks64 = new Float32Array(64);
  private peakHold64 = new Float32Array(64);

  private bars128 = new Float32Array(128);
  private peaks128 = new Float32Array(128);
  private peakHold128 = new Float32Array(128);

  private waveform = new Float32Array(256);

  private lastBeatIndex = -1;
  private beatImpulse = 0;
  private snareImpulse = 0;
  private hiHatImpulse = 0;

  public reset(): void {
    this.bars64.fill(0);
    this.peaks64.fill(0);
    this.bars128.fill(0);
    this.peaks128.fill(0);
    this.waveform.fill(0);
    this.lastBeatIndex = -1;
    this.beatImpulse = 0;
    this.snareImpulse = 0;
    this.hiHatImpulse = 0;
  }

  public getSimulatedFrame(
    barCount: BarCount,
    isPlaying: boolean,
    playbackSeconds: number,
    bpm: number,
    intensity: number,
    dtSeconds: number,
    phaseOffsetSec = 0
  ): AudioAnalysisFrame {
    const bars = barCount === 64 ? this.bars64 : this.bars128;
    const peaks = barCount === 64 ? this.peaks64 : this.peaks128;
    const peakHold = barCount === 64 ? this.peakHold64 : this.peakHold128;
    const safeDt = Math.min(0.06, Math.max(0.004, dtSeconds));

    if (!isPlaying) {
      const decay = Math.exp(-safeDt * 11);
      for (let i = 0; i < barCount; i++) {
        bars[i] *= decay;
        if (bars[i] < 0.002) bars[i] = 0;
        peaks[i] = Math.max(0, peaks[i] - safeDt * 0.75);
      }
      for (let i = 0; i < this.waveform.length; i++) {
        this.waveform[i] *= decay;
      }
      this.beatImpulse *= decay;
      this.snareImpulse *= decay;
      this.hiHatImpulse *= decay;

      return {
        isGenuineFFT: false,
        isPlaying: false,
        barCount,
        bars,
        peaks,
        waveform: this.waveform,
        subBass: 0,
        bass: 0,
        lowMid: 0,
        mid: 0,
        treble: 0,
        overallEnergy: 0,
        spectralCentroid: 0,
        spectralFlux: 0,
        isBeat: false,
        beatImpulse: this.beatImpulse,
        snareImpulse: this.snareImpulse,
        hiHatImpulse: this.hiHatImpulse,
        estimatedBpm: bpm,
        sampleRate: 48000,
      };
    }

    const safeBpm = Math.max(60, Math.min(190, bpm));
    const beatPeriod = 60 / safeBpm;
    const syncedTime = Math.max(0, playbackSeconds - phaseOffsetSec);
    const exactBeat = syncedTime / beatPeriod;
    const beatIdx = Math.floor(exactBeat);
    const beatPhase = exactBeat - beatIdx; // 0..1 within current beat

    const isBeat = beatIdx !== this.lastBeatIndex && beatPhase < 0.28;
    if (beatIdx !== this.lastBeatIndex) {
      this.lastBeatIndex = beatIdx;
      this.beatImpulse = Math.min(1, 0.76 * intensity + 0.22);
      if (beatIdx % 2 === 1) {
        this.snareImpulse = Math.min(1, 0.68 * intensity + 0.16);
      }
    }

    // Deterministic tempo-locked musical envelopes synced to YouTube playback timestamp
    const phraseMod = 0.76 + 0.24 * Math.sin(syncedTime * 0.42);
    const kickEnv = Math.exp(-beatPhase * 5.0) * intensity * phraseMod;
    const snarePhase = ((exactBeat + 1) % 2) / 2;
    const snareEnv = snarePhase < 0.5 ? Math.exp(-snarePhase * 11.5) * intensity * 0.88 : 0;
    const eighthPhase = (exactBeat * 2) % 1;
    const hatEnv = Math.exp(-eighthPhase * 9.0) * intensity * 0.78;

    this.beatImpulse *= Math.exp(-safeDt * 6.5);
    this.snareImpulse *= Math.exp(-safeDt * 9.0);
    this.hiHatImpulse = hatEnv;

    const attackAlpha = 1 - Math.exp(-safeDt * 28);
    const releaseAlpha = 1 - Math.exp(-safeDt * 9.5);

    for (let i = 0; i < barCount; i++) {
      const norm = i / (barCount - 1);
      // Shaped spectral bands: Bass (0..0.28), Mid (0.28..0.68), Treble (0.68..1.0)
      const bassBell = Math.exp(-Math.pow((norm - 0.09) / 0.14, 2));
      const midBell = Math.exp(-Math.pow((norm - 0.46) / 0.2, 2));
      const trebleBell = Math.exp(-Math.pow((norm - 0.82) / 0.18, 2));

      const harmonicRipple =
        0.5 +
        0.5 *
          Math.sin(norm * 19 + playbackSeconds * (safeBpm / 22)) *
          Math.cos(norm * 7 - playbackSeconds * 1.8);

      const target = Math.max(
        0,
        Math.min(
          1,
          bassBell * (0.22 + kickEnv * 0.85) +
            midBell * (0.14 + snareEnv * 0.55 + harmonicRipple * 0.32 * intensity) +
            trebleBell * (0.08 + hatEnv * 0.62 + harmonicRipple * 0.18 * intensity)
        )
      );

      const curr = bars[i];
      bars[i] =
        target > curr
          ? curr + (target - curr) * attackAlpha
          : curr + (target - curr) * releaseAlpha;

      if (bars[i] >= peaks[i]) {
        peaks[i] = bars[i];
        peakHold[i] = 0.22;
      } else if (peakHold[i] > 0) {
        peakHold[i] -= safeDt;
      } else {
        peaks[i] = Math.max(bars[i], peaks[i] - safeDt * 0.9);
      }
    }

    // Smooth harmonic waveform representation
    const wfLen = this.waveform.length;
    for (let i = 0; i < wfLen; i++) {
      const x = (i / wfLen) * Math.PI * 2;
      const amp = 0.15 + kickEnv * 0.58 + snareEnv * 0.22;
      this.waveform[i] =
        Math.sin(x * 2 + playbackSeconds * 12) * amp * 0.6 +
        Math.sin(x * 5 - playbackSeconds * 19) * amp * 0.28 +
        Math.sin(x * 11 + playbackSeconds * 31) * hatEnv * 0.14;
    }

    const bass = Math.min(1, 0.18 + kickEnv * 0.82);
    const mid = Math.min(1, 0.15 + snareEnv * 0.55 + intensity * 0.22);
    const treble = Math.min(1, 0.1 + hatEnv * 0.7);
    const overallEnergy = Math.min(1, bass * 0.45 + mid * 0.35 + treble * 0.2);

    return {
      isGenuineFFT: false,
      isPlaying: true,
      barCount,
      bars,
      peaks,
      waveform: this.waveform,
      subBass: bass * 0.95,
      bass,
      lowMid: (bass + mid) * 0.5,
      mid,
      treble,
      overallEnergy,
      spectralCentroid: 0.38 + hatEnv * 0.35,
      spectralFlux: isBeat ? 0.8 : kickEnv * 0.35,
      isBeat,
      beatImpulse: this.beatImpulse,
      snareImpulse: this.snareImpulse,
      hiHatImpulse: this.hiHatImpulse,
      estimatedBpm: safeBpm,
      sampleRate: 48000,
    };
  }
}
