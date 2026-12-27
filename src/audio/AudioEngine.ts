import { AudioAnalysisFrame, BarCount } from '../types/audio';
import { BeatDetector } from './BeatDetector';

interface BandRange {
  startBin: number;
  endBin: number;
  centerFloat: number;
  gainTilt: number;
}

/**
 * Clean Real-Time Web Audio API Engine for local Audio & Video files.
 * Connects a unified HTMLMediaElement (<video>) via MediaElementAudioSourceNode
 * so both uploaded songs (MP3, WAV, OGG, FLAC, M4A) and uploaded videos (MP4, WebM, MOV)
 * drive genuine real-time FFT spectrum analysis and beat detection.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;

  private mediaEl: HTMLMediaElement | null = null;
  private mediaElementSource: MediaElementAudioSourceNode | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micActive = false;

  private volume = 0.85;
  private muted = false;
  private bassBoostPercent = 0;

  private freqBytes = new Uint8Array(1024);
  private timeBytes = new Uint8Array(2048);

  private bars64 = new Float32Array(64);
  private peaks64 = new Float32Array(64);
  private peakHold64 = new Float32Array(64);
  private peakVel64 = new Float32Array(64);

  private bars128 = new Float32Array(128);
  private peaks128 = new Float32Array(128);
  private peakHold128 = new Float32Array(128);
  private peakVel128 = new Float32Array(128);

  private waveformBuffer = new Float32Array(256);

  private bandMap64: BandRange[] = [];
  private bandMap128: BandRange[] = [];
  private bandMapSampleRate = 0;

  private beatDetector = new BeatDetector();

  public attachMediaElement(el: HTMLMediaElement): void {
    if (this.mediaEl === el) return;
    this.mediaEl = el;
    this.mediaEl.crossOrigin = 'anonymous';
    this.mediaEl.preload = 'metadata';
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.bassFilter = this.ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 115;
      this.bassFilter.gain.value = (this.bassBoostPercent / 100) * 9;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.22;
      this.analyser.minDecibels = -88;
      this.analyser.maxDecibels = -16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.bassFilter.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.freqBytes = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeBytes = new Uint8Array(this.analyser.fftSize);
      this.buildBandMaps(this.ctx.sampleRate, this.analyser.fftSize);
    }

    if (this.mediaEl && !this.mediaElementSource) {
      this.mediaElementSource = this.ctx.createMediaElementSource(this.mediaEl);
      this.mediaElementSource.connect(this.bassFilter!);
    }

    return this.ctx;
  }

  public async resumeContext(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }

  private buildBandMaps(sampleRate: number, fftSize: number): void {
    if (this.bandMapSampleRate === sampleRate && this.bandMap64.length === 64) {
      return;
    }
    this.bandMapSampleRate = sampleRate;
    const binCount = fftSize / 2;
    this.bandMap64 = this.computeLogBandRanges(64, sampleRate, fftSize, binCount);
    this.bandMap128 = this.computeLogBandRanges(128, sampleRate, fftSize, binCount);
  }

  private computeLogBandRanges(
    barCount: number,
    sampleRate: number,
    fftSize: number,
    binCount: number
  ): BandRange[] {
    const minFreq = 26;
    const maxFreq = Math.min(17600, sampleRate * 0.46);
    const binHz = sampleRate / fftSize;
    const ranges: BandRange[] = [];

    for (let i = 0; i < barCount; i++) {
      const t0 = i / barCount;
      const t1 = (i + 1) / barCount;
      const f0 = minFreq * Math.pow(maxFreq / minFreq, t0);
      const f1 = minFreq * Math.pow(maxFreq / minFreq, t1);
      const fCenter = Math.sqrt(f0 * f1);

      const centerFloat = Math.max(1, Math.min(binCount - 2, fCenter / binHz));
      const startBin = Math.max(1, Math.min(binCount - 1, Math.floor(f0 / binHz)));
      const endBin = Math.max(startBin, Math.min(binCount - 1, Math.ceil(f1 / binHz)));
      const gainTilt = 0.92 + t0 * 0.28;

      ranges.push({ startBin, endBin, centerFloat, gainTilt });
    }
    return ranges;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  public setBassBoost(percent: number): void {
    this.bassBoostPercent = Math.max(0, Math.min(100, percent));
    if (this.bassFilter && this.ctx) {
      // 0% -> 0 dB flat, 100% -> +9 dB punchy low-shelf boost at 115 Hz
      const gainDb = (this.bassBoostPercent / 100) * 9;
      this.bassFilter.gain.setTargetAtTime(gainDb, this.ctx.currentTime, 0.025);
    }
  }

  public async loadAndPlayMedia(url: string, autoPlay: boolean): Promise<void> {
    this.beatDetector.reset();
    if (!this.mediaEl) return;

    if (this.mediaEl.src !== url) {
      this.mediaEl.src = url;
      this.mediaEl.load();
    }

    if (autoPlay) {
      await this.resumeContext();
      await this.mediaEl.play();
    }
  }

  public async play(): Promise<void> {
    if (!this.mediaEl) return;
    await this.resumeContext();
    await this.mediaEl.play();
  }

  public pause(): void {
    if (this.mediaEl && !this.mediaEl.paused) {
      this.mediaEl.pause();
    }
  }

  public seek(seconds: number): void {
    if (this.mediaEl && Number.isFinite(this.mediaEl.duration)) {
      this.mediaEl.currentTime = Math.max(0, Math.min(this.mediaEl.duration, seconds));
    }
  }

  public getCurrentTime(): number {
    return this.mediaEl?.currentTime || 0;
  }

  public getDuration(): number {
    if (this.mediaEl && Number.isFinite(this.mediaEl.duration)) {
      return this.mediaEl.duration;
    }
    return 0;
  }

  public isMediaPlaying(): boolean {
    return Boolean(this.mediaEl && !this.mediaEl.paused && !this.mediaEl.ended);
  }

  public isMicActive(): boolean {
    return this.micActive;
  }

  public async startMicrophone(): Promise<void> {
    if (this.micActive) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });

    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    // Dedicated silent-output mic analyser chain (NEVER connected to ctx.destination -> zero speaker feedback)
    const micSource = ctx.createMediaStreamSource(stream);
    const micGain = ctx.createGain();
    micGain.gain.value = 1.65;

    const micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 2048;
    micAnalyser.smoothingTimeConstant = 0.22;
    micAnalyser.minDecibels = -85;
    micAnalyser.maxDecibels = -12;

    micSource.connect(micGain);
    micGain.connect(micAnalyser);

    this.micStream = stream;
    this.micSource = micSource;
    this.micGain = micGain;
    this.micAnalyser = micAnalyser;
    this.micActive = true;
    this.beatDetector.reset();
  }

  public stopMicrophone(): void {
    this.micActive = false;
    try {
      this.micSource?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.micGain?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.micAnalyser?.disconnect();
    } catch {
      // ignore
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
    }
    this.micStream = null;
    this.micSource = null;
    this.micGain = null;
    this.micAnalyser = null;
  }

  public getAnalysisFrame(
    barCount: BarCount,
    nowMs: number,
    dtSeconds: number,
    sensitivity = 1,
    useMic = false
  ): AudioAnalysisFrame {
    const bars = barCount === 64 ? this.bars64 : this.bars128;
    const peaks = barCount === 64 ? this.peaks64 : this.peaks128;
    const peakHold = barCount === 64 ? this.peakHold64 : this.peakHold128;
    const peakVel = barCount === 64 ? this.peakVel64 : this.peakVel128;
    const bandMap = barCount === 64 ? this.bandMap64 : this.bandMap128;

    const activeAnalyser = useMic ? this.micAnalyser : this.analyser;
    const playing = useMic ? this.micActive : this.isMediaPlaying();
    const safeDt = Math.min(0.06, Math.max(0.004, dtSeconds));
    const sampleRate = this.ctx?.sampleRate ?? 48000;

    if (!activeAnalyser || !this.ctx || !playing) {
      const releaseFactor = Math.exp(-safeDt * 11);
      for (let i = 0; i < barCount; i++) {
        bars[i] *= releaseFactor;
        if (bars[i] < 0.002) bars[i] = 0;

        peaks[i] = Math.max(0, peaks[i] - safeDt * 0.75);
        peakHold[i] = 0;
        peakVel[i] = 0;
      }
      for (let i = 0; i < this.waveformBuffer.length; i++) {
        this.waveformBuffer[i] *= releaseFactor;
        if (Math.abs(this.waveformBuffer[i]) < 0.001) this.waveformBuffer[i] = 0;
      }

      return {
        isGenuineFFT: true,
        isPlaying: false,
        barCount,
        bars,
        peaks,
        waveform: this.waveformBuffer,
        subBass: 0,
        bass: 0,
        lowMid: 0,
        mid: 0,
        treble: 0,
        overallEnergy: 0,
        spectralCentroid: 0,
        spectralFlux: 0,
        isBeat: false,
        beatImpulse: 0,
        snareImpulse: 0,
        hiHatImpulse: 0,
        estimatedBpm: null,
        sampleRate,
      };
    }

    activeAnalyser.getByteFrequencyData(this.freqBytes);
    activeAnalyser.getByteTimeDomainData(this.timeBytes);

    const attackAlpha = 1 - Math.exp(-safeDt * 34);
    const releaseAlpha = 1 - Math.exp(-safeDt * 9.5);
    const gainScale = Math.max(0.35, Math.min(1.8, sensitivity));

    for (let i = 0; i < barCount; i++) {
      const range = bandMap[i];
      let target = 0;

      if (range.endBin - range.startBin <= 1) {
        const idx0 = Math.floor(range.centerFloat);
        const idx1 = Math.min(this.freqBytes.length - 1, idx0 + 1);
        const frac = range.centerFloat - idx0;
        const interp =
          (this.freqBytes[idx0] * (1 - frac) + this.freqBytes[idx1] * frac) / 255;
        target = interp * range.gainTilt * gainScale;
      } else {
        let sqSum = 0;
        let maxVal = 0;
        let count = 0;
        for (let b = range.startBin; b <= range.endBin; b++) {
          const v = this.freqBytes[b] / 255;
          sqSum += v * v;
          if (v > maxVal) maxVal = v;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sqSum / count) : 0;
        target = (rms * 0.62 + maxVal * 0.38) * range.gainTilt * gainScale;
      }

      target = Math.max(0, Math.min(1, target));
      const curr = bars[i];
      bars[i] =
        target > curr
          ? curr + (target - curr) * attackAlpha
          : curr + (target - curr) * releaseAlpha;

      if (bars[i] >= peaks[i]) {
        peaks[i] = bars[i];
        peakHold[i] = 0.24;
        peakVel[i] = 0;
      } else if (peakHold[i] > 0) {
        peakHold[i] -= safeDt;
      } else {
        peakVel[i] += safeDt * 1.45;
        peaks[i] = Math.max(bars[i], peaks[i] - peakVel[i] * safeDt);
      }
    }

    const timeLen = this.timeBytes.length;
    let triggerIdx = 0;
    for (let i = 1; i < timeLen / 2; i++) {
      if (this.timeBytes[i - 1] < 128 && this.timeBytes[i] >= 128) {
        triggerIdx = i;
        break;
      }
    }
    const wfLen = this.waveformBuffer.length;
    const step = (timeLen - triggerIdx) / wfLen;
    for (let i = 0; i < wfLen; i++) {
      const sampleIdx = Math.min(timeLen - 1, Math.floor(triggerIdx + i * step));
      this.waveformBuffer[i] = (this.timeBytes[sampleIdx] - 128) / 128;
    }

    const beat = this.beatDetector.analyze(
      this.freqBytes,
      sampleRate,
      activeAnalyser.fftSize,
      nowMs,
      safeDt
    );

    return {
      isGenuineFFT: true,
      isPlaying: true,
      barCount,
      bars,
      peaks,
      waveform: this.waveformBuffer,
      subBass: beat.subBass,
      bass: beat.bass,
      lowMid: beat.lowMid,
      mid: beat.mid,
      treble: beat.treble,
      overallEnergy: beat.overallEnergy,
      spectralCentroid: beat.spectralCentroid,
      spectralFlux: beat.spectralFlux,
      isBeat: beat.isBeat,
      beatImpulse: beat.beatImpulse,
      snareImpulse: beat.snareImpulse,
      hiHatImpulse: beat.hiHatImpulse,
      estimatedBpm: beat.estimatedBpm,
      sampleRate,
    };
  }

  public dispose(): void {
    this.pause();
    this.stopMicrophone();
    try {
      this.mediaElementSource?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.analyser?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.masterGain?.disconnect();
    } catch {
      // ignore
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.analyser = null;
    this.masterGain = null;
    this.mediaElementSource = null;
  }
}
