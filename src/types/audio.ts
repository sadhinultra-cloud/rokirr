export type StyleFamily =
  | 'bars'
  | 'circular'
  | 'waveform'
  | 'radial'
  | 'mirrored'
  | 'particles'
  | 'pulse'
  | 'tunnel'
  | 'matrix'
  | 'terrain'
  | 'geometric'
  | 'lasers'
  | 'hacker';

export type AudioSourceMode = 'local' | 'youtube';

export type BarCount = 64 | 128;

export type BackgroundPresetId =
  | 'cosmic-nebula'
  | 'cyan-vortex'
  | 'crimson-aurora'
  | 'violet-storm'
  | 'pitch-void';

export interface VisualizerSettings {
  /** Rainbow hue offset 0..360 */
  colorHue: number;
  /** FFT response sensitivity 0.4..1.6 */
  sensitivity: number;
  /** Bass boost 0..100 (drives real Web Audio lowshelf filter + bass visual punch) */
  bassBoost: number;
  /** Motion & animation speed multiplier 0.5..2.0 */
  speed: number;
  /** Cosmic background preset */
  background: BackgroundPresetId;
  /** Toggle beat-reactive cosmic particle field */
  showParticles: boolean;
}

export interface VisualizerStyleSpec {
  id: string;
  index: number; // 1..120
  name: string;
  family: StyleFamily;
  familyLabel: string;
  variant: number; // 0..9
  hueStart: number;
  hueRange: number;
  hueSpeed: number;
  glowStrength: number;
  accentHex: string;
  secondaryHex: string;
}

export interface MediaItem {
  id: string;
  title: string;
  mediaKind: 'audio' | 'video';
  url: string;
  duration: number;
  formatLabel: string;
}

export interface AudioAnalysisFrame {
  isGenuineFFT: boolean;
  isPlaying: boolean;
  barCount: BarCount;
  bars: Float32Array;
  peaks: Float32Array;
  waveform: Float32Array;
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
  sampleRate: number;
}
