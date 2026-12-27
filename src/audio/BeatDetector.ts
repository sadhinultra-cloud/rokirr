export interface BeatDetectionResult {
  subBass: number;
  bass: number;
  lowMid: number;
  mid: number;
  treble: number;
  overallEnergy: number;
  spectralCentroid: number;
  spectralFlux: number;
  isBeat: boolean;
  beatImpulse: number;
  snareImpulse: number;
  hiHatImpulse: number;
  estimatedBpm: number | null;
}

const HISTORY_SIZE = 44; // ~0.73 seconds at 60fps
const BEAT_COOLDOWN_MS = 175;
const MIN_BASS_ENERGY_GATE = 0.14;
const MIN_BASS_FLUX_GATE = 0.028;

/**
 * Lightweight, genuine real-time beat and transient detector.
 * Operates exclusively on live FFT magnitude bins from AnalyserNode.getByteFrequencyData().
 */
export class BeatDetector {
  private bassHistory = new Float32Array(HISTORY_SIZE);
  private snareHistory = new Float32Array(HISTORY_SIZE);
  private hiHatHistory = new Float32Array(HISTORY_SIZE);
  private historyIndex = 0;
  private historyFilled = 0;

  private prevSpectrum: Float32Array | null = null;

  private lastBeatMs = 0;
  private lastSnareMs = 0;
  private lastHiHatMs = 0;

  private beatImpulse = 0;
  private snareImpulse = 0;
  private hiHatImpulse = 0;

  private beatIntervals: number[] = [];
  private estimatedBpm: number | null = null;

  public reset(): void {
    this.bassHistory.fill(0);
    this.snareHistory.fill(0);
    this.hiHatHistory.fill(0);
    this.historyIndex = 0;
    this.historyFilled = 0;
    if (this.prevSpectrum) {
      this.prevSpectrum.fill(0);
    }
    this.beatImpulse = 0;
    this.snareImpulse = 0;
    this.hiHatImpulse = 0;
    this.beatIntervals = [];
    this.estimatedBpm = null;
  }

  public analyze(
    frequencyData: Uint8Array,
    sampleRate: number,
    fftSize: number,
    nowMs: number,
    dtSeconds: number
  ): BeatDetectionResult {
    const binCount = frequencyData.length;
    if (!this.prevSpectrum || this.prevSpectrum.length !== binCount) {
      this.prevSpectrum = new Float32Array(binCount);
    }

    const binHz = sampleRate / fftSize;
    const hzToBin = (hz: number) =>
      Math.max(1, Math.min(binCount - 1, Math.round(hz / binHz)));

    const subEnd = hzToBin(70);
    const kickEnd = hzToBin(170);
    const bassEnd = hzToBin(260);
    const lowMidEnd = hzToBin(900);
    const midEnd = hzToBin(4000);
    const trebleEnd = hzToBin(16000);

    let subSum = 0;
    let subCount = 0;
    let kickSum = 0;
    let kickCount = 0;
    let bassSum = 0;
    let bassCount = 0;
    let lowMidSum = 0;
    let lowMidCount = 0;
    let midSum = 0;
    let midCount = 0;
    let trebleSum = 0;
    let trebleCount = 0;

    let kickFlux = 0;
    let snareFlux = 0;
    let hiHatFlux = 0;
    let totalFlux = 0;

    let weightedBinSum = 0;
    let totalMagSum = 0;

    const snareStart = hzToBin(700);
    const snareEnd = hzToBin(3400);
    const hiHatStart = hzToBin(5800);

    for (let i = 1; i <= trebleEnd; i++) {
      const mag = frequencyData[i] / 255;
      const prev = this.prevSpectrum[i];
      const diff = mag > prev ? mag - prev : 0;
      this.prevSpectrum[i] = mag;

      weightedBinSum += i * mag;
      totalMagSum += mag;
      totalFlux += diff;

      if (i <= subEnd) {
        subSum += mag;
        subCount++;
      }
      if (i <= kickEnd) {
        kickSum += mag * mag; // RMS emphasizes kick punch
        kickCount++;
        kickFlux += diff;
      }
      if (i <= bassEnd) {
        bassSum += mag;
        bassCount++;
      } else if (i <= lowMidEnd) {
        lowMidSum += mag;
        lowMidCount++;
      }

      if (i > bassEnd && i <= midEnd) {
        midSum += mag;
        midCount++;
      } else if (i > midEnd) {
        trebleSum += mag;
        trebleCount++;
      }

      if (i >= snareStart && i <= snareEnd) {
        snareFlux += diff;
      }
      if (i >= hiHatStart) {
        hiHatFlux += diff;
      }
    }

    const subBass = subCount > 0 ? subSum / subCount : 0;
    const kickEnergy = kickCount > 0 ? Math.sqrt(kickSum / kickCount) : 0;
    const bass = bassCount > 0 ? bassSum / bassCount : 0;
    const lowMid = lowMidCount > 0 ? lowMidSum / lowMidCount : 0;
    const mid = midCount > 0 ? midSum / midCount : 0;
    const treble = trebleCount > 0 ? trebleSum / trebleCount : 0;

    const overallEnergy = Math.min(1, bass * 0.42 + mid * 0.36 + treble * 0.22);
    const spectralCentroid =
      totalMagSum > 0.001 ? Math.min(1, weightedBinSum / totalMagSum / (trebleEnd * 0.45)) : 0;

    const normKickFlux = kickCount > 0 ? Math.min(1, (kickFlux / kickCount) * 2.5) : 0;
    const normSnareFlux =
      snareEnd > snareStart
        ? Math.min(1, (snareFlux / (snareEnd - snareStart)) * 4.0)
        : 0;
    const normHiHatFlux =
      trebleEnd > hiHatStart
        ? Math.min(1, (hiHatFlux / (trebleEnd - hiHatStart)) * 5.0)
        : 0;
    const spectralFlux = Math.min(1, (totalFlux / Math.max(1, trebleEnd)) * 5.5);

    // Compute rolling adaptive statistics before pushing current frame
    const sampleLen = Math.max(1, this.historyFilled);
    let bassMean = 0;
    let snareMean = 0;
    let hiHatMean = 0;
    for (let i = 0; i < sampleLen; i++) {
      bassMean += this.bassHistory[i];
      snareMean += this.snareHistory[i];
      hiHatMean += this.hiHatHistory[i];
    }
    bassMean /= sampleLen;
    snareMean /= sampleLen;
    hiHatMean /= sampleLen;

    let bassVar = 0;
    for (let i = 0; i < sampleLen; i++) {
      const d = this.bassHistory[i] - bassMean;
      bassVar += d * d;
    }
    const bassStdDev = Math.sqrt(bassVar / sampleLen);

    // Adaptive threshold combines local average + variance-scaled margin
    const adaptiveBassThreshold = bassMean + Math.max(0.055, bassStdDev * 1.32);

    let isBeat = false;
    const cooledDown = nowMs - this.lastBeatMs >= BEAT_COOLDOWN_MS;

    // Require real low-end energy above silence gate + transient spike above adaptive threshold
    if (
      cooledDown &&
      this.historyFilled >= 10 &&
      kickEnergy > MIN_BASS_ENERGY_GATE &&
      kickEnergy > adaptiveBassThreshold &&
      normKickFlux > MIN_BASS_FLUX_GATE
    ) {
      isBeat = true;
      const interval = nowMs - this.lastBeatMs;
      this.lastBeatMs = nowMs;
      this.beatImpulse = Math.min(1, 0.72 + kickEnergy * 0.45);

      // Update BPM estimator using valid musical inter-beat intervals
      if (interval >= 260 && interval <= 1400) {
        this.beatIntervals.push(interval);
        if (this.beatIntervals.length > 12) {
          this.beatIntervals.shift();
        }
        if (this.beatIntervals.length >= 3) {
          const sorted = [...this.beatIntervals].sort((a, b) => a - b);
          const medianInterval = sorted[Math.floor(sorted.length / 2)];
          let bpm = 60000 / medianInterval;
          while (bpm < 72) bpm *= 2;
          while (bpm > 188) bpm /= 2;
          this.estimatedBpm = Math.round(bpm);
        }
      }
    }

    // Clear stale BPM during silence / pause
    if (nowMs - this.lastBeatMs > 3200) {
      this.estimatedBpm = null;
      this.beatIntervals = [];
    }

    // Snare transient detection (mid-high spectral flux)
    if (
      nowMs - this.lastSnareMs >= 130 &&
      mid > 0.1 &&
      normSnareFlux > Math.max(0.11, snareMean * 1.75)
    ) {
      this.lastSnareMs = nowMs;
      this.snareImpulse = Math.min(1, 0.55 + normSnareFlux * 0.7);
    }

    // Hi-hat transient detection (high-frequency flux)
    if (
      nowMs - this.lastHiHatMs >= 75 &&
      treble > 0.06 &&
      normHiHatFlux > Math.max(0.08, hiHatMean * 1.65)
    ) {
      this.lastHiHatMs = nowMs;
      this.hiHatImpulse = Math.min(1, 0.5 + normHiHatFlux * 0.8);
    }

    // Store current frame into rolling circular history
    this.bassHistory[this.historyIndex] = kickEnergy;
    this.snareHistory[this.historyIndex] = normSnareFlux;
    this.hiHatHistory[this.historyIndex] = normHiHatFlux;
    this.historyIndex = (this.historyIndex + 1) % HISTORY_SIZE;
    if (this.historyFilled < HISTORY_SIZE) {
      this.historyFilled++;
    }

    // Natural frame-rate-independent impulse decay
    const safeDt = Math.min(0.08, Math.max(0.004, dtSeconds));
    const beatDecay = Math.exp(-safeDt * 6.8);
    const snareDecay = Math.exp(-safeDt * 9.5);
    const hiHatDecay = Math.exp(-safeDt * 13.0);

    if (!isBeat) {
      this.beatImpulse *= beatDecay;
      if (this.beatImpulse < 0.004) this.beatImpulse = 0;
    }
    this.snareImpulse *= snareDecay;
    if (this.snareImpulse < 0.004) this.snareImpulse = 0;

    this.hiHatImpulse *= hiHatDecay;
    if (this.hiHatImpulse < 0.004) this.hiHatImpulse = 0;

    return {
      subBass,
      bass,
      lowMid,
      mid,
      treble,
      overallEnergy,
      spectralCentroid,
      spectralFlux,
      isBeat,
      beatImpulse: this.beatImpulse,
      snareImpulse: this.snareImpulse,
      hiHatImpulse: this.hiHatImpulse,
      estimatedBpm: this.estimatedBpm,
    };
  }
}
