import { AudioAnalysisFrame, VisualizerStyleSpec } from '../types/audio';

interface BeatParticle {
  angle: number;
  dist: number;
  x: number;
  y: number;
  radialVel: number;
  angularVel: number;
  size: number;
  bandNorm: number;
}

interface ShockwaveRing {
  radius: number;
  maxRadius: number;
  alpha: number;
  hue: number;
  lineWidth: number;
  speed: number;
  sides: number;
  rotation: number;
}

interface TunnelRing {
  z: number;
  hueOffset: number;
  rotation: number;
}

const BEAT_PARTICLE_COUNT = 144;
const TUNNEL_RING_COUNT = 18;
const TERRAIN_HISTORY_ROWS = 10;

/**
 * High-DPI 120-Style Real-Time Audio-Reactive Canvas 2D Visualizer Engine.
 * Supports 12 distinct geometry families × 10 unique visual variants = 120 styles.
 * Every motion, glow, radius, and displacement is driven strictly by the live AudioAnalysisFrame.
 */
export class VisualizerRenderer {
  private hueShift = 0;
  private userHueOffset = 0;
  private phaseTime = 0;
  private gridScroll = 0;
  private modeTransitionAlpha = 1;
  private lastStyleId = '';

  private beatParticles: BeatParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private tunnelRings: TunnelRing[] = [];
  private terrainHistory: Float32Array[] = [];
  private terrainPushTimer = 0;
  private hackerDropY = new Float32Array(64);
  private hackerGlyphTick = 0;

  constructor() {
    this.initPools();
  }

  private initPools(): void {
    let seed = 42019;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < BEAT_PARTICLE_COUNT; i++) {
      const bandNorm = i / BEAT_PARTICLE_COUNT;
      this.beatParticles.push({
        angle: (i / BEAT_PARTICLE_COUNT) * Math.PI * 2 * 4,
        dist: 0.08 + bandNorm * 0.4,
        x: rand(),
        y: rand(),
        radialVel: 0,
        angularVel: (i % 2 === 0 ? 1 : -1) * (0.2 + rand() * 0.45),
        size: 1.8 + (1 - bandNorm) * 2.5,
        bandNorm,
      });
    }

    for (let i = 0; i < TUNNEL_RING_COUNT; i++) {
      this.tunnelRings.push({
        z: (i + 0.5) / TUNNEL_RING_COUNT,
        hueOffset: i * 12,
        rotation: i * 0.08,
      });
    }

    for (let r = 0; r < TERRAIN_HISTORY_ROWS; r++) {
      this.terrainHistory.push(new Float32Array(64));
    }

    for (let i = 0; i < 64; i++) {
      this.hackerDropY[i] = rand();
    }
  }

  private getHue(normPos: number, style: VisualizerStyleSpec): number {
    return (style.hueStart + normPos * style.hueRange + this.hueShift + this.userHueOffset) % 360;
  }

  private hsl(hue: number, sat: number, light: number, alpha = 1): string {
    const safeHue = ((Math.round(hue) % 360) + 360) % 360;
    return `hsla(${safeHue}, ${sat}%, ${light}%, ${alpha})`;
  }

  private drawPolygon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    sides: number,
    rotation: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2 + rotation;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    style: VisualizerStyleSpec,
    frame: AudioAnalysisFrame,
    dtSeconds: number
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.004, dtSeconds));
    this.userHueOffset = 0;

    if (style.id !== this.lastStyleId) {
      this.lastStyleId = style.id;
      this.modeTransitionAlpha = 0.1;
      this.hueShift = 0;
    } else if (this.modeTransitionAlpha < 1) {
      this.modeTransitionAlpha = Math.min(1, this.modeTransitionAlpha + safeDt * 5.5);
    }

    // Audio-coupled time & hue advance (freezes cleanly when paused/silent)
    if (frame.isPlaying) {
      this.phaseTime += safeDt * (0.45 + frame.overallEnergy * 1.9 + frame.beatImpulse * 1.4);
      this.gridScroll =
        (this.gridScroll + safeDt * (0.35 + frame.overallEnergy * 1.8 + frame.beatImpulse * 1.6)) %
        1;
      if (style.hueSpeed > 0) {
        const shiftDelta =
          style.hueSpeed * (10 + frame.overallEnergy * 45 + frame.beatImpulse * 65);
        this.hueShift = (this.hueShift + shiftDelta * safeDt) % 360;
      }

      this.terrainPushTimer += safeDt;
      if (this.terrainPushTimer >= 0.045) {
        this.terrainPushTimer = 0;
        const recycled = this.terrainHistory.pop()!;
        for (let i = 0; i < 64; i++) {
          const idx = Math.min(frame.barCount - 1, Math.floor((i / 64) * frame.barCount));
          recycled[i] = frame.bars[idx];
        }
        this.terrainHistory.unshift(recycled);
      }
    } else {
      const decay = Math.exp(-safeDt * 8);
      for (let r = 0; r < this.terrainHistory.length; r++) {
        const row = this.terrainHistory[r];
        for (let i = 0; i < row.length; i++) row[i] *= decay;
      }
    }

    // Spawn shockwave on real beat onset
    if (frame.isBeat && frame.isPlaying) {
      const maxDim = Math.max(width, height);
      const sides =
        style.family === 'pulse' && style.variant === 1
          ? 6
          : style.family === 'pulse' && style.variant === 3
            ? 4
            : style.family === 'pulse' && style.variant === 6
              ? 3
              : 0;
      this.shockwaves.push({
        radius: Math.min(width, height) * 0.07,
        maxRadius: maxDim * 0.6,
        alpha: Math.min(0.95, 0.55 + frame.bass * 0.42),
        hue: this.getHue(0.1 + frame.spectralCentroid * 0.4, style),
        lineWidth: 2 + frame.bass * 3.5,
        speed: maxDim * (0.4 + frame.bass * 0.4),
        sides,
        rotation: this.phaseTime * 0.3,
      });
      if (this.shockwaves.length > 10) this.shockwaves.shift();
    }

    // 1. Frequency-reactive obsidian background
    this.drawBackground(ctx, width, height, frame, style);

    // 2. Render active style
    ctx.save();
    ctx.globalAlpha = this.modeTransitionAlpha;

    switch (style.family) {
      case 'bars':
        this.drawBarsFamily(ctx, width, height, frame, style);
        break;
      case 'circular':
        this.drawCircularFamily(ctx, width, height, frame, style);
        break;
      case 'waveform':
        this.drawWaveformFamily(ctx, width, height, frame, style);
        break;
      case 'radial':
        this.drawRadialFamily(ctx, width, height, frame, style);
        break;
      case 'mirrored':
        this.drawMirroredFamily(ctx, width, height, frame, style);
        break;
      case 'particles':
        this.drawParticlesFamily(ctx, width, height, frame, style, safeDt);
        break;
      case 'pulse':
        this.drawPulseFamily(ctx, width, height, frame, style, safeDt);
        break;
      case 'tunnel':
        this.drawTunnelFamily(ctx, width, height, frame, style, safeDt);
        break;
      case 'matrix':
        this.drawMatrixFamily(ctx, width, height, frame, style);
        break;
      case 'terrain':
        this.drawTerrainFamily(ctx, width, height, frame, style);
        break;
      case 'geometric':
        this.drawGeometricFamily(ctx, width, height, frame, style);
        break;
      case 'lasers':
        this.drawLasersFamily(ctx, width, height, frame, style);
        break;
      case 'hacker':
        this.drawHackerFamily(ctx, width, height, frame, style, safeDt);
        break;
    }

    ctx.restore();

    // 3. Beat-synchronized edge screen glow
    this.drawBeatEdgeGlow(ctx, width, height, frame, style);
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    ctx.fillStyle = '#05060A';
    ctx.fillRect(0, 0, w, h);

    const bassGlow = frame.bass * 0.14 + frame.beatImpulse * 0.1;
    const trebleGlow = frame.treble * 0.08;
    if (bassGlow > 0.008 || trebleGlow > 0.008) {
      const h1 = this.getHue(0.15, style);
      const h2 = this.getHue(0.85, style);
      const r1 = Math.max(w, h) * (0.42 + frame.bass * 0.16);
      const g1 = ctx.createRadialGradient(w * 0.35, h * 0.62, 10, w * 0.35, h * 0.62, r1);
      g1.addColorStop(0, this.hsl(h1, 95, 52, Math.min(0.24, bassGlow)));
      g1.addColorStop(1, 'rgba(5,6,10,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const r2 = Math.max(w, h) * (0.38 + frame.treble * 0.14);
      const g2 = ctx.createRadialGradient(w * 0.72, h * 0.34, 10, w * 0.72, h * 0.34, r2);
      g2.addColorStop(0, this.hsl(h2, 95, 55, Math.min(0.18, trebleGlow + frame.beatImpulse * 0.06)));
      g2.addColorStop(1, 'rgba(5,6,10,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawBeatEdgeGlow(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const strength = (frame.beatImpulse * 0.28 + frame.subBass * 0.1) * style.glowStrength;
    if (strength < 0.01) return;
    const hue = this.getHue(0.15 + frame.spectralCentroid * 0.5, style);
    const outerR = Math.hypot(w, h) * 0.56;
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, outerR * 0.58, w * 0.5, h * 0.5, outerR);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, this.hsl(hue, 98, 56, Math.min(0.38, strength)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // ==================== FAMILY 1: EQUALIZER BARS (10 variants) ====================
  private drawBarsFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const padX = Math.max(20, w * 0.04);
    const topPad = Math.max(58, h * 0.13);
    const bottomPad = Math.max(40, h * 0.11);
    const chartW = w - padX * 2;
    const baselineY = h - bottomPad;
    const maxH = baselineY - topPad;
    const n = frame.barCount;
    const slotW = chartW / n;
    const gap = Math.max(1.2, slotW * (v === 4 ? 0.52 : 0.24));
    const barW = Math.max(1.6, slotW - gap);

    // Subtle calibration gridlines
    ctx.strokeStyle = 'rgba(148,163,184,0.07)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const gy = baselineY - (maxH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padX, gy);
      ctx.lineTo(w - padX, gy);
      ctx.stroke();
    }

    // Variant 7: Peak ribbon curve behind subtle bars
    if (v === 7) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = padX + i * slotW + slotW * 0.5;
        const y = baselineY - frame.peaks[i] * maxH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = this.hsl(this.getHue(0.25, style), 100, 72, 0.9);
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    for (let i = 0; i < n; i++) {
      // Variant 6: Center-out bass symmetry
      const srcIdx = v === 6 ? Math.floor(Math.abs((i - n / 2) / (n / 2)) * (n - 1)) : i;
      const norm = srcIdx / (n - 1);
      const val = frame.bars[srcIdx];
      const peakVal = frame.peaks[srcIdx];
      const barH = Math.max(2, val * maxH);
      const x = padX + i * slotW + gap * 0.5;
      const hue = this.getHue(norm, style);

      if (v === 1) {
        // Segmented LED stack
        const segH = 6;
        const segGap = 2.5;
        const count = Math.max(1, Math.floor(barH / (segH + segGap)));
        for (let s = 0; s < count; s++) {
          const sy = baselineY - (s + 1) * (segH + segGap);
          const ratio = s / Math.max(1, Math.floor(maxH / (segH + segGap)));
          ctx.fillStyle = this.hsl(hue - ratio * 22, 98, 48 + ratio * 26, 0.96);
          ctx.fillRect(x, sy, barW, segH);
        }
      } else if (v === 2) {
        // Rounded capsule floating EQ
        const y = baselineY - barH;
        ctx.fillStyle = this.hsl(hue, 98, 60, 0.95);
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, barW * 0.5);
        ctx.fill();
      } else if (v === 3) {
        // Inverted ceiling drop EQ
        const g = ctx.createLinearGradient(0, topPad, 0, topPad + barH);
        g.addColorStop(0, this.hsl(hue, 90, 38, 0.9));
        g.addColorStop(1, this.hsl(hue - 15, 100, 74, 1));
        ctx.fillStyle = g;
        ctx.fillRect(x, topPad, barW, barH);
        if (peakVal > 0.02) {
          ctx.fillStyle = this.hsl(hue, 100, 84, 0.95);
          ctx.fillRect(x, topPad + peakVal * maxH + 3, barW, 2.2);
        }
        continue;
      } else if (v === 4) {
        // Tapered sharp needle EQ
        const y = baselineY - barH;
        ctx.fillStyle = this.hsl(hue, 100, 64, 0.95);
        ctx.beginPath();
        ctx.moveTo(x, baselineY);
        ctx.lineTo(x + barW * 0.5, y);
        ctx.lineTo(x + barW, baselineY);
        ctx.closePath();
        ctx.fill();
      } else if (v === 5) {
        // Hollow wireframe bars
        const y = baselineY - barH;
        ctx.strokeStyle = this.hsl(hue, 100, 66, 0.92);
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x, y, barW, barH);
        ctx.fillStyle = this.hsl(hue, 95, 52, 0.14);
        ctx.fillRect(x, y, barW, barH);
      } else {
        // Variants 0, 6, 7, 8, 9: Gradient neon bars (+ ghost echo on v===8)
        if (v === 8) {
          const ghostH = peakVal * maxH;
          ctx.fillStyle = this.hsl((hue + 40) % 360, 95, 58, 0.2);
          ctx.fillRect(x - 1, baselineY - ghostH, barW + 2, ghostH);
        }
        const y = baselineY - barH;
        const g = ctx.createLinearGradient(0, baselineY, 0, y);
        g.addColorStop(0, this.hsl((hue + 14) % 360, 88, 35, 0.92));
        g.addColorStop(0.55, this.hsl(hue, 96, 55, 0.98));
        g.addColorStop(1, this.hsl(hue - 12, 100, 74, 1));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, [2.5, 2.5, 0, 0]);
        ctx.fill();
      }

      if (peakVal > 0.015) {
        ctx.fillStyle = this.hsl(hue, 100, 84, 0.95);
        ctx.fillRect(x, baselineY - peakVal * maxH - 3.5, barW, 2.2);
      }
    }
  }

  // ==================== FAMILY 2: CIRCULAR SPECTRUM (10 variants) ====================
  private drawCircularFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const cx = w * 0.5;
    const cy = v === 6 ? h * 0.78 : h * 0.51;
    const minDim = Math.min(w, h);
    const baseR = minDim * (v === 6 ? 0.25 : 0.19) * (1 + frame.bass * 0.18 + frame.beatImpulse * 0.1);
    const maxSpike = minDim * (v === 6 ? 0.34 : 0.25);
    const n = frame.barCount;
    const rot = v === 4 || v === 7 ? this.phaseTime * 0.35 : 0;

    // Core glow
    const coreHue = this.getHue(0.06, style);
    const cg = ctx.createRadialGradient(cx, cy, baseR * 0.1, cx, cy, baseR * 1.45);
    cg.addColorStop(0, this.hsl(coreHue, 96, 62, 0.2 + frame.bass * 0.3));
    cg.addColorStop(1, 'rgba(6,8,15,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Variant 8: Smooth closed liquid blob ring
    if (v === 8) {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const idx = i % n;
        const mIdx = idx < n / 2 ? idx * 2 : (n - 1 - idx) * 2;
        const val = frame.bars[Math.min(n - 1, mIdx)];
        const angle = (idx / n) * Math.PI * 2 - Math.PI / 2 + rot;
        const r = baseR + val * maxSpike;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = this.hsl(coreHue, 95, 55, 0.2 + frame.bass * 0.2);
      ctx.fill();
      ctx.strokeStyle = this.hsl(this.getHue(0.4, style), 100, 68, 0.95);
      ctx.lineWidth = 3;
      ctx.stroke();
      return;
    }

    // Variant 7: Rotating radar sweep cone
    if (v === 7) {
      const sweepAngle = this.phaseTime * 1.6;
      ctx.fillStyle = this.hsl(coreHue, 95, 56, 0.16 + frame.beatImpulse * 0.16);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, baseR + maxSpike * 0.9, sweepAngle - 0.45, sweepAngle);
      ctx.closePath();
      ctx.fill();
    }

    const totalArc = v === 6 ? Math.PI : Math.PI * 2;
    const startAngle = v === 6 ? Math.PI : -Math.PI / 2 + rot;
    const step = totalArc / n;
    const barThick = Math.max(2, ((totalArc * baseR) / n) * 0.62);

    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const mIdx = v === 6 ? i : i < n / 2 ? i * 2 : (n - 1 - i) * 2;
      const safeIdx = Math.min(n - 1, Math.max(0, mIdx));
      const norm = safeIdx / (n - 1);
      const val = frame.bars[safeIdx];
      const peak = frame.peaks[safeIdx];
      const angle = startAngle + i * step;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const hue = this.getHue(norm, style);

      if (v === 3) {
        // Dotted orbital crown
        const r = baseR + val * maxSpike;
        ctx.fillStyle = this.hsl(hue, 100, 68, 0.95);
        ctx.beginPath();
        ctx.arc(cx + cos * r, cy + sin * r, 2.2 + val * 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (v === 5) {
        // Thick arc segments
        const r = baseR + 10 + val * maxSpike * 0.7;
        ctx.strokeStyle = this.hsl(hue, 98, 62, 0.92);
        ctx.lineWidth = 4 + val * 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r, angle, angle + step * 0.72);
        ctx.stroke();
      } else {
        const innerR = v === 2 ? baseR + maxSpike * 0.65 : baseR + 4;
        const outerR = v === 2 ? Math.max(14, innerR - val * maxSpike * 0.85) : innerR + Math.max(3, val * maxSpike);
        ctx.strokeStyle = this.hsl(hue, 98, 60, 0.94);
        ctx.lineWidth = barThick;
        ctx.beginPath();
        ctx.moveTo(cx + cos * innerR, cy + sin * innerR);
        ctx.lineTo(cx + cos * outerR, cy + sin * outerR);
        ctx.stroke();

        // Double ring / twin counter-spin inner mirror
        if (v === 1 || v === 4) {
          const mirrorR = Math.max(10, baseR - 5 - val * maxSpike * 0.42);
          ctx.strokeStyle = this.hsl((hue + 45) % 360, 96, 66, 0.7);
          ctx.lineWidth = Math.max(1.5, barThick * 0.7);
          ctx.beginPath();
          ctx.moveTo(cx + cos * (baseR - 4), cy + sin * (baseR - 4));
          ctx.lineTo(cx + cos * mirrorR, cy + sin * mirrorR);
          ctx.stroke();
        }

        if (peak > 0.03 && v !== 2) {
          const pr = innerR + peak * maxSpike + 7;
          ctx.fillStyle = this.hsl(hue, 100, 84, 0.92);
          ctx.beginPath();
          ctx.arc(cx + cos * pr, cy + sin * pr, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // ==================== FAMILY 3: AUDIO WAVEFORM (10 variants) ====================
  private drawWaveformFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const samples = frame.waveform;
    const len = samples.length;
    const padX = Math.max(20, w * 0.04);
    const waveW = w - padX * 2;
    const cy = h * 0.5;
    const ampScale = h * 0.34;

    // Variant 7: Polar circular oscilloscope
    if (v === 7) {
      const cx = w * 0.5;
      const baseR = Math.min(w, h) * 0.26 * (1 + frame.bass * 0.14);
      ctx.beginPath();
      for (let i = 0; i <= len; i++) {
        const s = samples[i % len];
        const a = (i / len) * Math.PI * 2;
        const r = baseR + s * baseR * 0.65;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = this.hsl(this.getHue(0.2, style), 100, 64, 0.95);
      ctx.lineWidth = 3 + frame.beatImpulse * 2;
      ctx.stroke();
      return;
    }

    // Variant 8: Vertical center spine scope
    if (v === 8) {
      const cx = w * 0.5;
      const topY = 48;
      const spanH = h - 96;
      const xAmp = w * 0.28;
      ctx.beginPath();
      for (let i = 0; i < len; i++) {
        const y = topY + (i / (len - 1)) * spanH;
        const x = cx + samples[i] * xAmp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = this.hsl(this.getHue(0.25, style), 100, 66, 0.95);
      ctx.lineWidth = 3;
      ctx.stroke();
      return;
    }

    const grad = ctx.createLinearGradient(padX, 0, w - padX, 0);
    grad.addColorStop(0, this.hsl(this.getHue(0.05, style), 100, 62));
    grad.addColorStop(0.5, this.hsl(this.getHue(0.5, style), 96, 65));
    grad.addColorStop(1, this.hsl(this.getHue(0.95, style), 100, 64));

    if (v === 4) {
      // Dotted pulse scope
      for (let i = 0; i < len; i += 2) {
        const x = padX + (i / (len - 1)) * waveW;
        const y = cy + samples[i] * ampScale;
        ctx.fillStyle = this.hsl(this.getHue(i / len, style), 100, 68, 0.95);
        ctx.beginPath();
        ctx.arc(x, y, 2.2 + Math.abs(samples[i]) * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    const drawTrace = (yScale: number, yShift: number, strokeStyle: string | CanvasGradient, lineW: number, stepMode = false) => {
      ctx.beginPath();
      for (let i = 0; i < len; i += stepMode ? 4 : 1) {
        const x = padX + (i / (len - 1)) * waveW;
        const y = cy + yShift + samples[i] * ampScale * yScale;
        if (i === 0) ctx.moveTo(x, y);
        else if (stepMode) {
          const prevX = padX + ((i - 4) / (len - 1)) * waveW;
          ctx.lineTo(x, cy + yShift + samples[i - 4] * ampScale * yScale);
          ctx.lineTo(x, y);
          void prevX;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineW;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };

    if (v === 1) {
      // Filled horizon area
      ctx.beginPath();
      ctx.moveTo(padX, cy);
      for (let i = 0; i < len; i++) {
        ctx.lineTo(padX + (i / (len - 1)) * waveW, cy + samples[i] * ampScale);
      }
      ctx.lineTo(w - padX, cy);
      ctx.closePath();
      ctx.fillStyle = this.hsl(this.getHue(0.3, style), 96, 55, 0.24);
      ctx.fill();
      drawTrace(1, 0, grad, 2.8);
    } else if (v === 2) {
      // Triple RGB split
      drawTrace(1.05, -6, this.hsl(188, 100, 62, 0.85), 2.4);
      drawTrace(1, 0, this.hsl(280, 100, 68, 0.9), 2.6);
      drawTrace(0.95, 6, this.hsl(330, 100, 64, 0.85), 2.4);
    } else if (v === 3) {
      // Mirrored twin wave
      drawTrace(0.9, -12, grad, 2.6);
      drawTrace(-0.9, 12, this.hsl(this.getHue(0.8, style), 96, 62, 0.72), 2.2);
    } else if (v === 5) {
      // Stepped digital scope
      drawTrace(1, 0, grad, 2.5, true);
    } else if (v === 6) {
      // DNA double helix wave
      for (let i = 0; i < len; i += 6) {
        const x = padX + (i / (len - 1)) * waveW;
        const twist = Math.sin((i / len) * Math.PI * 6 + this.phaseTime * 2);
        const y1 = cy + (samples[i] * 0.7 + twist * 0.35) * ampScale;
        const y2 = cy - (samples[i] * 0.7 + twist * 0.35) * ampScale;
        ctx.strokeStyle = this.hsl(this.getHue(i / len, style), 95, 62, 0.45);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x, y2);
        ctx.stroke();
      }
      drawTrace(0.85, 0, grad, 2.8);
      drawTrace(-0.85, 0, this.hsl(this.getHue(0.85, style), 100, 66, 0.85), 2.4);
    } else if (v === 9) {
      // Multi-echo ribbons
      for (let k = -2; k <= 2; k++) {
        drawTrace(1 - Math.abs(k) * 0.16, k * 14, this.hsl(this.getHue((k + 2) / 4, style), 98, 62, 0.65), 2.2);
      }
    } else {
      // Classic neon phosphor
      ctx.save();
      ctx.globalAlpha = 0.24 + frame.beatImpulse * 0.2;
      drawTrace(1.05, 0, grad, 11 + frame.bass * 8);
      ctx.restore();
      drawTrace(1, 0, grad, 2.8 + frame.beatImpulse * 1.4);
      drawTrace(1, 0, 'rgba(240,253,255,0.8)', 1.1);
    }
  }

  // ==================== FAMILY 4: RADIAL STARBURST (10 variants) ====================
  private drawRadialFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const minDim = Math.min(w, h);
    const innerR = minDim * 0.08 * (1 + frame.subBass * 0.45);
    const maxR = minDim * 0.42;
    const n = frame.barCount;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.phaseTime * (v === 3 ? 0.55 : 0.22));

    if (v === 1 || v === 6 || v === 8) {
      // Sharp rays / crosshair / sunburst corona
      const step = v === 6 ? 4 : 1;
      for (let i = 0; i < n; i += step) {
        const val = frame.bars[i];
        const a = (i / n) * Math.PI * 2;
        const r = innerR + val * (maxR - innerR) * (v === 8 ? 1.1 : 1);
        const hue = this.getHue(i / (n - 1), style);
        ctx.strokeStyle = this.hsl(hue, 100, 66, 0.88);
        ctx.lineWidth = v === 6 ? 3.2 : 1.5 + val * 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
    } else if (v === 4) {
      // 6-fold kaleidoscope hex star
      for (let fold = 0; fold < 6; fold++) {
        ctx.save();
        ctx.rotate((fold / 6) * Math.PI * 2);
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const val = frame.bars[i * 3];
          const a = (i / 16) * (Math.PI / 3);
          const r = innerR + val * (maxR - innerR);
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.strokeStyle = this.hsl(this.getHue(fold / 6, style), 100, 66, 0.9);
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Petal / mandala / spiral / diamond polygon layers
      const layers = v === 7 || v === 9 ? 3 : 2;
      for (let layer = 0; layer < layers; layer++) {
        const sign = layer % 2 === 0 ? 1 : -1;
        const scale = 1 - layer * 0.24;
        const twist = v === 3 ? 0.45 : 0;

        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const idx = i % n;
          const val = frame.bars[idx];
          const a = (idx / n) * Math.PI * 2 * sign + val * twist;
          const r = innerR + val * (maxR - innerR) * scale;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else if (v === 2) {
            const prevA = ((idx - 0.5) / n) * Math.PI * 2 * sign;
            ctx.quadraticCurveTo(Math.cos(prevA) * r * 1.12, Math.sin(prevA) * r * 1.12, x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.closePath();
        const lh = this.getHue(layer * 0.35, style);
        ctx.fillStyle = this.hsl(lh, 96, 56, 0.16);
        ctx.fill();
        ctx.strokeStyle = this.hsl(lh, 100, 68, 0.9);
        ctx.lineWidth = layer === 0 ? 2.4 : 1.5;
        ctx.stroke();
      }
    }

    ctx.fillStyle = this.hsl(this.getHue(0.05, style), 100, 74, 0.9);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(5, innerR * 0.55), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ==================== FAMILY 5: MIRRORED SPECTRUM (10 variants) ====================
  private drawMirroredFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const padX = Math.max(20, w * 0.04);
    const n = frame.barCount;

    // Variant 3: Vertical spine left/right mirror
    if (v === 3) {
      const cx = w * 0.5;
      const topY = 48;
      const spanH = h - 84;
      const maxHalfW = w * 0.4;
      const slotH = spanH / n;
      for (let i = 0; i < n; i++) {
        const val = frame.bars[i];
        const barLen = Math.max(2, val * maxHalfW);
        const y = topY + i * slotH;
        const hue = this.getHue(i / (n - 1), style);
        ctx.fillStyle = this.hsl(hue, 98, 60, 0.92);
        ctx.fillRect(cx - barLen, y, barLen, Math.max(1.5, slotH * 0.72));
        ctx.fillRect(cx + 1, y, barLen, Math.max(1.5, slotH * 0.72));
      }
      return;
    }

    const cy = h * 0.5;
    const chartW = w - padX * 2;
    const maxHalfH = h * 0.38;
    const slotW = chartW / n;
    const gap = Math.max(1.2, slotW * 0.24);
    const barW = Math.max(1.8, slotW - gap);
    const canyonOffset = v === 6 ? 16 + frame.beatImpulse * 14 : 1;

    // Variant 5: Smooth filled mirrored area
    if (v === 5) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = padX + (i / (n - 1)) * chartW;
        const y = cy - frame.bars[i] * maxHalfH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = n - 1; i >= 0; i--) {
        const x = padX + (i / (n - 1)) * chartW;
        const y = cy + frame.bars[i] * maxHalfH;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const fg = ctx.createLinearGradient(padX, 0, w - padX, 0);
      fg.addColorStop(0, this.hsl(this.getHue(0, style), 98, 56, 0.42));
      fg.addColorStop(0.5, this.hsl(this.getHue(0.5, style), 98, 58, 0.42));
      fg.addColorStop(1, this.hsl(this.getHue(1, style), 98, 56, 0.42));
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.strokeStyle = this.hsl(this.getHue(0.2, style), 100, 74, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();
      return;
    }

    // Center horizon rail
    ctx.strokeStyle = this.hsl(this.getHue(0.3, style), 100, 66, 0.65);
    ctx.lineWidth = 1.4 + frame.beatImpulse * 1.8;
    ctx.beginPath();
    ctx.moveTo(padX, cy);
    ctx.lineTo(w - padX, cy);
    ctx.stroke();

    for (let i = 0; i < n; i++) {
      const srcIdx = v === 1 || v === 7 ? Math.floor(Math.abs((i - n / 2) / (n / 2)) * (n - 1)) : i;
      const norm = srcIdx / (n - 1);
      const val = frame.bars[srcIdx];
      const peak = frame.peaks[srcIdx];
      const halfH = Math.max(2, val * maxHalfH);
      const x = padX + i * slotW + gap * 0.5;
      const hue = this.getHue(norm, style);

      if (v === 2) {
        const seg = 6;
        const cnt = Math.max(1, Math.floor(halfH / 8));
        ctx.fillStyle = this.hsl(hue, 98, 60, 0.92);
        for (let s = 0; s < cnt; s++) {
          ctx.fillRect(x, cy - canyonOffset - (s + 1) * 8, barW, seg);
          ctx.fillRect(x, cy + canyonOffset + s * 8, barW, seg);
        }
      } else if (v === 4) {
        // Diamond peak mirror
        ctx.fillStyle = this.hsl(hue, 100, 62, 0.9);
        ctx.beginPath();
        ctx.moveTo(x + barW * 0.5, cy - halfH);
        ctx.lineTo(x + barW, cy);
        ctx.lineTo(x + barW * 0.5, cy + halfH);
        ctx.lineTo(x, cy);
        ctx.closePath();
        ctx.fill();
      } else {
        const ug = ctx.createLinearGradient(0, cy, 0, cy - halfH);
        ug.addColorStop(0, this.hsl(hue, 92, 46, 0.95));
        ug.addColorStop(1, this.hsl(hue - 14, 100, 74, 1));
        ctx.fillStyle = ug;
        ctx.fillRect(x, cy - canyonOffset - halfH, barW, halfH);

        const dg = ctx.createLinearGradient(0, cy, 0, cy + halfH);
        dg.addColorStop(0, this.hsl(hue, 92, 46, 0.85));
        dg.addColorStop(1, this.hsl(hue + 14, 100, 60, 0.35));
        ctx.fillStyle = dg;
        ctx.fillRect(x, cy + canyonOffset, barW, halfH);
      }

      if (peak > 0.02 && v !== 4) {
        const py = canyonOffset + peak * maxHalfH + 4;
        ctx.fillStyle = this.hsl(hue, 100, 84, 0.9);
        ctx.fillRect(x, cy - py - 2, barW, 2);
        ctx.fillRect(x, cy + py, barW, 1.8);
      }
    }
  }

  // ==================== FAMILY 6: PARTICLE BEAT (10 variants) ====================
  private drawParticlesFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec,
    dt: number
  ): void {
    const v = style.variant;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = Math.min(w, h);
    const count = this.beatParticles.length;
    const xs = new Float32Array(count);
    const ys = new Float32Array(count);
    const amps = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const p = this.beatParticles[i];
      const barIdx = Math.min(frame.barCount - 1, Math.floor(p.bandNorm * frame.barCount));
      const amp = frame.bars[barIdx];
      amps[i] = amp;

      if (v === 4 || v === 7) {
        // Rising embers (v=4) or falling beat rain (v=7)
        if (frame.isPlaying) {
          const dir = v === 4 ? -1 : 1;
          p.y += dir * (0.08 + amp * 0.55 + frame.beatImpulse * 0.5) * dt;
          if (p.y < -0.02) p.y = 1.02;
          if (p.y > 1.02) p.y = -0.02;
        }
        xs[i] = p.x * w;
        ys[i] = p.y * h;
      } else {
        if (frame.isPlaying) {
          if (frame.isBeat && (v === 1 || p.bandNorm < 0.5)) {
            p.radialVel += (v === 1 ? 0.7 : 0.45) + frame.bass * 0.5;
          }
          const targetDist =
            v === 5
              ? Math.max(0.05, 0.42 - amp * 0.3)
              : 0.08 + p.bandNorm * 0.35 + amp * 0.16;
          p.radialVel += (targetDist - p.dist) * 4.2 * dt;
          p.radialVel *= Math.exp(-dt * 4.5);
          p.dist = Math.max(0.04, Math.min(0.56, p.dist + p.radialVel * dt));
          const spinDir = v === 8 && i % 2 === 0 ? -1 : 1;
          p.angle += spinDir * p.angularVel * (0.25 + frame.overallEnergy * 1.9 + amp * 1.4) * dt;
        } else {
          p.dist += (0.1 + p.bandNorm * 0.32 - p.dist) * Math.min(1, dt * 4);
          p.radialVel *= Math.exp(-dt * 8);
        }

        const spiralAngle = v === 2 ? p.angle + p.dist * 6 : p.angle;
        xs[i] = cx + Math.cos(spiralAngle) * p.dist * scale * 1.15;
        ys[i] = cy + Math.sin(spiralAngle) * p.dist * scale * 0.9;
      }
    }

    // Filaments for constellation / web variants
    if ((v === 0 || v === 3 || v === 8 || v === 9) && frame.overallEnergy > 0.05) {
      const maxD = scale * (v === 3 ? 0.14 : 0.095);
      const maxDSq = maxD * maxD;
      ctx.lineWidth = 1;
      for (let i = 0; i < count; i += 2) {
        if (amps[i] < 0.1) continue;
        for (let j = i + 2; j < Math.min(count, i + 18); j += 2) {
          const dx = xs[i] - xs[j];
          const dy = ys[i] - ys[j];
          const dSq = dx * dx + dy * dy;
          if (dSq < maxDSq) {
            const a = (1 - Math.sqrt(dSq) / maxD) * 0.35 * (amps[i] + amps[j]);
            ctx.strokeStyle = this.hsl(this.getHue(this.beatParticles[i].bandNorm, style), 96, 65, a);
            ctx.beginPath();
            ctx.moveTo(xs[i], ys[i]);
            ctx.lineTo(xs[j], ys[j]);
            ctx.stroke();
          }
        }
      }
    }

    for (let i = 0; i < count; i++) {
      const p = this.beatParticles[i];
      const amp = amps[i];
      const hue = this.getHue(p.bandNorm, style);
      const r = p.size * (0.75 + amp * 1.45 + frame.beatImpulse * 0.5);
      ctx.fillStyle = this.hsl(hue, 100, 68, Math.min(1, 0.24 + amp * 0.76));

      if (v === 6) {
        // Diamond shards
        ctx.beginPath();
        ctx.moveTo(xs[i], ys[i] - r * 1.4);
        ctx.lineTo(xs[i] + r, ys[i]);
        ctx.lineTo(xs[i], ys[i] + r * 1.4);
        ctx.lineTo(xs[i] - r, ys[i]);
        ctx.closePath();
        ctx.fill();
      } else if (v === 7) {
        // Rain streaks
        ctx.fillRect(xs[i], ys[i], 2, 6 + amp * 22);
      } else {
        ctx.beginPath();
        ctx.arc(xs[i], ys[i], r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ==================== FAMILY 7: NEON BASS PULSE (10 variants) ====================
  private drawPulseFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec,
    dt: number
  ): void {
    const v = style.variant;
    const minDim = Math.min(w, h);
    const centers =
      v === 7
        ? [
            { cx: w * 0.33, cy: h * 0.5 },
            { cx: w * 0.67, cy: h * 0.5 },
          ]
        : [{ cx: w * 0.5, cy: h * 0.5 }];

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed * dt;
      sw.alpha -= dt * 0.9;
      if (sw.alpha <= 0.01 || sw.radius >= sw.maxRadius) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (const c of centers) {
      // Render shockwaves
      for (const sw of this.shockwaves) {
        ctx.strokeStyle = this.hsl(sw.hue, 100, 66, sw.alpha);
        ctx.lineWidth = sw.lineWidth * sw.alpha;
        if (sw.sides >= 3) {
          this.drawPolygon(ctx, c.cx, c.cy, sw.radius, sw.sides, sw.rotation + this.phaseTime * 0.25);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(c.cx, c.cy, sw.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Concentric frequency band arcs / polygons
      const bands = [
        { energy: frame.bass, r: minDim * (v === 7 ? 0.16 : 0.21), norm: 0.08, width: 6 },
        { energy: frame.mid, r: minDim * (v === 7 ? 0.22 : 0.29), norm: 0.5, width: 4.5 },
        { energy: frame.treble, r: minDim * (v === 7 ? 0.27 : 0.36), norm: 0.9, width: 3 },
      ];

      ctx.lineCap = 'round';
      bands.forEach((b, idx) => {
        const hue = this.getHue(b.norm, style);
        const r = b.r * (1 + b.energy * 0.14);
        ctx.strokeStyle = this.hsl(hue, 100, 64, 0.9);
        ctx.lineWidth = b.width + b.energy * 3;
        if (v === 1 || v === 3 || v === 6) {
          const sides = v === 1 ? 6 : v === 3 ? 4 : 3;
          this.drawPolygon(ctx, c.cx, c.cy, r, sides, this.phaseTime * (idx % 2 === 0 ? 0.4 : -0.35));
          ctx.stroke();
        } else {
          const sweep = Math.max(0.08, b.energy * Math.PI * 0.95);
          const off = -Math.PI / 2 + idx * 0.6 + (v === 5 ? this.phaseTime * 0.5 : 0);
          ctx.beginPath();
          ctx.arc(c.cx, c.cy, r, off - sweep, off + sweep);
          ctx.stroke();
        }
      });

      // Supernova flare beams for v === 8
      if (v === 8 && frame.beatImpulse > 0.08) {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + this.phaseTime * 0.4;
          const len = minDim * (0.18 + frame.beatImpulse * 0.34);
          ctx.strokeStyle = this.hsl(this.getHue(k / 12, style), 100, 72, frame.beatImpulse * 0.75);
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(c.cx, c.cy);
          ctx.lineTo(c.cx + Math.cos(a) * len, c.cy + Math.sin(a) * len);
          ctx.stroke();
        }
      }

      // Resonance sub-bass core
      const coreR = minDim * (0.09 + frame.subBass * 0.085 + frame.beatImpulse * 0.055);
      const coreHue = this.getHue(0.05, style);
      const grad = ctx.createRadialGradient(c.cx, c.cy, coreR * 0.1, c.cx, c.cy, coreR * 1.8);
      grad.addColorStop(0, this.hsl(coreHue, 100, 88, 0.95));
      grad.addColorStop(0.45, this.hsl(coreHue, 100, 58, 0.72));
      grad.addColorStop(1, 'rgba(6,8,15,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, coreR * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ==================== FAMILY 8: FREQUENCY TUNNEL (10 variants) ====================
  private drawTunnelFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec,
    dt: number
  ): void {
    const v = style.variant;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(w, h) * 0.62;
    const zSpeed = frame.isPlaying ? 0.18 + frame.overallEnergy * 0.75 + frame.beatImpulse * 0.85 : 0;

    for (let i = 0; i < this.tunnelRings.length; i++) {
      const ring = this.tunnelRings[i];
      if (zSpeed > 0) {
        ring.z -= zSpeed * dt;
        ring.rotation += (0.14 + frame.treble * 0.65) * dt * (v === 6 ? 1.8 : i % 2 === 0 ? 1 : -1);
        if (ring.z <= 0.02) ring.z += 1;
      }
    }

    const sorted = [...this.tunnelRings].sort((a, b) => b.z - a.z);
    const polyMap: Record<number, number> = { 1: 6, 2: 4, 3: 3, 4: 10, 5: 8, 8: 4 };
    const segments = polyMap[v] ?? 64;

    for (const ring of sorted) {
      const persp = 1 / (ring.z * 3.8 + 0.18);
      const baseR = Math.min(maxR, persp * Math.min(w, h) * 0.17);
      const alpha = Math.max(0.06, Math.min(0.95, (1 - ring.z) * 1.15));
      const hue = this.getHue((1 - ring.z) * 0.85 + ring.hueOffset / 360, style);

      if (v === 7) {
        // Dotted starfield warp ring
        ctx.fillStyle = this.hsl(hue, 100, 72, alpha);
        for (let s = 0; s < 32; s++) {
          const barIdx = Math.min(frame.barCount - 1, Math.floor((s / 32) * frame.barCount));
          const a = (s / 32) * Math.PI * 2 + ring.rotation;
          const r = baseR * (1 + frame.bars[barIdx] * 0.45);
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(1.2, persp * 0.65), 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      ctx.beginPath();
      for (let s = 0; s <= segments; s++) {
        const segIdx = s % segments;
        const barIdx = Math.min(frame.barCount - 1, Math.floor((segIdx / segments) * frame.barCount));
        const amp = frame.bars[barIdx];
        const starFactor = v === 4 && segIdx % 2 === 1 ? 0.58 : 1;
        const angle = (segIdx / segments) * Math.PI * 2 + ring.rotation + (v === 8 ? Math.PI / 4 : 0);
        const r = baseR * starFactor * (1 + amp * (0.36 + frame.beatImpulse * 0.24));
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      ctx.strokeStyle = this.hsl(hue, 98, 62, alpha * (0.45 + frame.overallEnergy * 0.55));
      ctx.lineWidth = Math.max(1, persp * 0.68 + frame.beatImpulse * 1.2);
      ctx.stroke();
    }
  }

  // ==================== FAMILY 9: MATRIX & GRID (10 variants) ====================
  private drawMatrixFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;

    if (v === 0 || v === 2 || v === 8 || v === 9) {
      // 3D Synthwave Perspective Grid (floor, highway, or dual ceiling+floor)
      const horizonY = h * (v === 8 ? 0.5 : 0.44);
      const drawGridPlane = (dir: 1 | -1) => {
        const maxSpan = dir === 1 ? h - horizonY : horizonY;
        const cols = v === 2 ? 12 : 20;
        for (let c = -cols / 2; c <= cols / 2; c++) {
          const norm = (c + cols / 2) / cols;
          const barIdx = Math.min(frame.barCount - 1, Math.floor(norm * frame.barCount));
          const amp = frame.bars[barIdx];
          const topX = w * 0.5 + c * (w * 0.032);
          const botX = w * 0.5 + c * (w * 0.14);
          ctx.strokeStyle = this.hsl(this.getHue(norm, style), 98, 60, 0.35 + amp * 0.6);
          ctx.lineWidth = 1 + amp * 2;
          ctx.beginPath();
          ctx.moveTo(topX, horizonY);
          ctx.lineTo(botX, horizonY + dir * maxSpan);
          ctx.stroke();
        }
        const rows = 14;
        for (let r = 0; r < rows; r++) {
          const t = ((r + this.gridScroll) / rows);
          const depth = t * t;
          const y = horizonY + dir * depth * maxSpan;
          const hue = this.getHue(depth, style);
          ctx.strokeStyle = this.hsl(hue, 96, 62, 0.2 + depth * (0.45 + frame.beatImpulse * 0.4));
          ctx.lineWidth = 1 + depth * 1.8;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      };

      drawGridPlane(1);
      if (v === 8 || v === 9) drawGridPlane(-1);

      // Rising horizon spectrum line
      ctx.beginPath();
      for (let i = 0; i < frame.barCount; i++) {
        const x = (i / (frame.barCount - 1)) * w;
        const y = horizonY - frame.bars[i] * h * 0.28;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = this.hsl(this.getHue(0.15, style), 100, 72, 0.95);
      ctx.lineWidth = 2.6;
      ctx.stroke();
      return;
    }

    // Wall Matrix / Cubes / Honeycomb / Checkerboard / Cyber Rain
    const cols = v === 5 ? 18 : v === 3 ? 24 : 32;
    const rows = v === 5 ? 10 : 14;
    const padX = Math.max(20, w * 0.04);
    const padY = 54;
    const cellW = (w - padX * 2) / cols;
    const cellH = (h - padY * 1.6) / rows;

    for (let c = 0; c < cols; c++) {
      const norm = c / (cols - 1);
      const barIdx = Math.min(frame.barCount - 1, Math.floor(norm * frame.barCount));
      const amp = frame.bars[barIdx];
      const activeRows = Math.round(amp * rows);
      const hue = this.getHue(norm, style);

      for (let r = 0; r < rows; r++) {
        const fromBottom = rows - 1 - r;
        const lit = v === 6 ? (c + r) % 2 === 0 && fromBottom < activeRows : fromBottom < activeRows;
        const cx = padX + c * cellW + cellW * 0.5;
        const cy = padY + r * cellH + cellH * 0.5;

        if (!lit) {
          ctx.fillStyle = 'rgba(148,163,184,0.05)';
          ctx.fillRect(cx - cellW * 0.25, cy - cellH * 0.25, cellW * 0.5, cellH * 0.5);
          continue;
        }

        const heightRatio = fromBottom / rows;
        ctx.fillStyle = this.hsl(hue - heightRatio * 20, 98, 52 + heightRatio * 24, 0.92);

        if (v === 1) {
          // Circular LED dots
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(cellW, cellH) * 0.34, 0, Math.PI * 2);
          ctx.fill();
        } else if (v === 5) {
          // Honeycomb hexes
          const xOff = r % 2 === 0 ? 0 : cellW * 0.5;
          this.drawPolygon(ctx, cx + xOff, cy, Math.min(cellW, cellH) * 0.44, 6, Math.PI / 6);
          ctx.fill();
        } else if (v === 3) {
          // Isometric diamond cubes
          ctx.beginPath();
          ctx.moveTo(cx, cy - cellH * 0.42);
          ctx.lineTo(cx + cellW * 0.42, cy);
          ctx.lineTo(cx, cy + cellH * 0.42);
          ctx.lineTo(cx - cellW * 0.42, cy);
          ctx.closePath();
          ctx.fill();
        } else {
          // Pixel towers / cyber rain / checkerboard
          ctx.fillRect(cx - cellW * 0.38, cy - cellH * 0.38, cellW * 0.76, cellH * 0.76);
        }
      }
    }
  }

  // ==================== FAMILY 10: WAVE TERRAIN & RIBBONS (10 variants) ====================
  private drawTerrainFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const padX = Math.max(16, w * 0.03);
    const spanW = w - padX * 2;
    const rows = this.terrainHistory.length;

    // Variant 3: Plucked harmonic strings
    if (v === 3) {
      const stringCount = 12;
      for (let s = 0; s < stringCount; s++) {
        const yBase = 64 + (s / (stringCount - 1)) * (h - 110);
        const barIdx = Math.min(frame.barCount - 1, Math.floor((s / stringCount) * frame.barCount));
        const amp = frame.bars[barIdx];
        const hue = this.getHue(s / (stringCount - 1), style);
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const t = i / 48;
          const env = Math.sin(t * Math.PI);
          const y = yBase + Math.sin(t * Math.PI * (2 + (s % 4)) + this.phaseTime * 5) * amp * 42 * env;
          const x = padX + t * spanW;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = this.hsl(hue, 100, 64, 0.35 + amp * 0.65);
        ctx.lineWidth = 1.4 + amp * 2.5;
        ctx.stroke();
      }
      return;
    }

    // Layered ridges / aurora curtains / dunes / silk ribbons
    for (let r = rows - 1; r >= 0; r--) {
      const data = this.terrainHistory[r];
      const depth = r / (rows - 1); // 0 = front/live, 1 = back
      const baseY =
        v === 5
          ? h * 0.5
          : h * (0.32 + (1 - depth) * 0.56);
      const ridgeH = h * (0.26 * (1 - depth * 0.45));
      const hue = this.getHue(depth * 0.85, style);

      ctx.beginPath();
      for (let i = 0; i < data.length; i++) {
        const x = padX + (i / (data.length - 1)) * spanW;
        const val = data[i];
        const waveMod =
          v === 1 || v === 7 || v === 8
            ? Math.sin(i * 0.25 + this.phaseTime * 2 + r) * 14 * (0.2 + frame.overallEnergy)
            : 0;
        const y = baseY - val * ridgeH + waveMod;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      if (v === 0 || v === 2 || v === 4 || v === 8 || v === 9) {
        ctx.lineTo(w - padX, h);
        ctx.lineTo(padX, h);
        ctx.closePath();
        ctx.fillStyle = this.hsl(hue, 92, 34, 0.16 + (1 - depth) * 0.18);
        ctx.fill();
      }

      ctx.strokeStyle = this.hsl(hue, 100, 66, 0.28 + (1 - depth) * 0.72);
      ctx.lineWidth = 1.2 + (1 - depth) * 2.1;
      ctx.stroke();

      // Mirror below for Twin Valley (v === 5)
      if (v === 5) {
        ctx.beginPath();
        for (let i = 0; i < data.length; i++) {
          const x = padX + (i / (data.length - 1)) * spanW;
          const y = baseY + data[i] * ridgeH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = this.hsl((hue + 40) % 360, 100, 64, 0.22 + (1 - depth) * 0.55);
        ctx.stroke();
      }
    }
  }

  // ==================== FAMILY 11: SACRED GEOMETRY (10 variants) ====================
  private drawGeometricFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const minDim = Math.min(w, h);

    if (v === 0 || v === 4) {
      // Lissajous Audio Knot (v=0) or Spirograph Orbit (v=4)
      const aFreq = v === 0 ? 3 : 5;
      const bFreq = v === 0 ? 4 : 7;
      const maxR = minDim * (0.28 + frame.bass * 0.12 + frame.beatImpulse * 0.06);
      ctx.beginPath();
      const steps = 220;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const barIdx = Math.min(frame.barCount - 1, Math.floor((i / steps) * frame.barCount));
        const mod = 1 + frame.bars[barIdx] * 0.35;
        const x = cx + Math.sin(t * aFreq + this.phaseTime) * maxR * mod;
        const y = cy + Math.sin(t * bFreq + this.phaseTime * 0.7) * maxR * mod;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = this.hsl(this.getHue(0.25, style), 100, 66, 0.92);
      ctx.lineWidth = 2.4 + frame.beatImpulse * 2;
      ctx.stroke();
      return;
    }

    if (v === 7) {
      // Pendulum beat wave dots
      const dots = 28;
      const padX = w * 0.1;
      for (let i = 0; i < dots; i++) {
        const norm = i / (dots - 1);
        const barIdx = Math.min(frame.barCount - 1, Math.floor(norm * frame.barCount));
        const amp = frame.bars[barIdx];
        const x = padX + norm * (w - padX * 2);
        const y = cy + Math.sin(this.phaseTime * (1.2 + norm * 2.2)) * h * (0.12 + amp * 0.28);
        const hue = this.getHue(norm, style);
        ctx.strokeStyle = this.hsl(hue, 90, 56, 0.25);
        ctx.beginPath();
        ctx.moveTo(x, cy);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = this.hsl(hue, 100, 70, 0.95);
        ctx.beginPath();
        ctx.arc(x, y, 4 + amp * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (v === 5) {
      // Sacred Flower-of-Life Rings
      const petals = 8;
      const ringR = minDim * (0.13 + frame.bass * 0.08 + frame.beatImpulse * 0.04);
      for (let p = 0; p < petals; p++) {
        const a = (p / petals) * Math.PI * 2 + this.phaseTime * 0.3;
        const barIdx = Math.min(frame.barCount - 1, p * 7);
        const amp = frame.bars[barIdx];
        const px = cx + Math.cos(a) * ringR * (0.85 + amp * 0.4);
        const py = cy + Math.sin(a) * ringR * (0.85 + amp * 0.4);
        ctx.strokeStyle = this.hsl(this.getHue(p / petals, style), 100, 66, 0.78);
        ctx.lineWidth = 1.8 + amp * 2.4;
        ctx.beginPath();
        ctx.arc(px, py, ringR * (0.85 + amp * 0.35), 0, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }

    // Nested Rotating Polygons (Triangles v=1, Squares v=2, Pentagons v=3, Octagons v=6, Shards v=8, Hyper v=9)
    const sides = v === 1 ? 3 : v === 2 ? 4 : v === 3 ? 5 : v === 6 ? 8 : 6;
    const layers = 12;
    for (let i = 0; i < layers; i++) {
      const norm = i / (layers - 1);
      const barIdx = Math.min(frame.barCount - 1, Math.floor(norm * frame.barCount));
      const amp = frame.bars[barIdx];
      const r = minDim * (0.06 + norm * 0.34) * (1 + amp * 0.28 + frame.beatImpulse * 0.12);
      const rot = this.phaseTime * (i % 2 === 0 ? 0.35 : -0.3) + i * (v === 8 ? 0.45 : 0.14);
      const hue = this.getHue(norm, style);

      this.drawPolygon(ctx, cx, cy, r, sides, rot);
      ctx.strokeStyle = this.hsl(hue, 100, 64, 0.35 + amp * 0.65);
      ctx.lineWidth = 1.4 + amp * 2.6;
      ctx.stroke();
    }
  }

  // ==================== FAMILY 12: CLUB LASERS & BEAMS (10 variants) ====================
  private drawLasersFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec
  ): void {
    const v = style.variant;
    const beamCount = v === 3 || v === 7 ? 16 : 12;

    if (v === 3 || v === 7) {
      // Vertical Light Pillars (v=3) or Strobe Beat Columns (v=7)
      const colW = w / beamCount;
      for (let i = 0; i < beamCount; i++) {
        const norm = i / (beamCount - 1);
        const barIdx = Math.min(frame.barCount - 1, Math.floor(norm * frame.barCount));
        const amp = frame.bars[barIdx];
        const alpha = v === 7 ? amp * (0.25 + frame.beatImpulse * 0.75) : 0.08 + amp * 0.65;
        const hue = this.getHue(norm, style);
        const gx = i * colW;
        const g = ctx.createLinearGradient(0, h, 0, 0);
        g.addColorStop(0, this.hsl(hue, 100, 62, alpha));
        g.addColorStop(0.65, this.hsl(hue, 100, 64, alpha * 0.45));
        g.addColorStop(1, 'rgba(6,8,15,0)');
        ctx.fillStyle = g;
        ctx.fillRect(gx + colW * 0.15, 0, colW * 0.7, h);
      }
      return;
    }

    if (v === 5) {
      // Horizontal Horizon Scan Sweeps
      for (let i = 0; i < beamCount; i++) {
        const norm = i / (beamCount - 1);
        const barIdx = Math.min(frame.barCount - 1, Math.floor(norm * frame.barCount));
        const amp = frame.bars[barIdx];
        const y = h * (0.12 + norm * 0.76) + Math.sin(this.phaseTime * 2 + i) * amp * 28;
        const hue = this.getHue(norm, style);
        ctx.strokeStyle = this.hsl(hue, 100, 66, 0.25 + amp * 0.75);
        ctx.lineWidth = 1.5 + amp * 6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      return;
    }

    // Sweeping Stage Searchlights / Fan / Crossed / Corner / Overhead DJ Rig / Spotlight Cones
    const origins =
      v === 4
        ? [
            { x: 0, y: 0 },
            { x: w, y: 0 },
            { x: 0, y: h },
            { x: w, y: h },
          ]
        : v === 2
          ? [
              { x: w * 0.15, y: h },
              { x: w * 0.85, y: h },
            ]
          : v === 6
            ? [
                { x: w * 0.2, y: 0 },
                { x: w * 0.5, y: 0 },
                { x: w * 0.8, y: 0 },
              ]
            : [{ x: w * 0.5, y: h }];

    const maxLen = Math.hypot(w, h) * 1.15;
    origins.forEach((origin, oIdx) => {
      const perOrigin = Math.max(4, Math.floor(beamCount / origins.length));
      for (let i = 0; i < perOrigin; i++) {
        const norm = (oIdx * perOrigin + i) / Math.max(1, origins.length * perOrigin - 1);
        const barIdx = Math.min(frame.barCount - 1, Math.floor(norm * frame.barCount));
        const amp = frame.bars[barIdx];
        const baseDir = origin.y === 0 ? Math.PI / 2 : -Math.PI / 2;
        const spread = (i / Math.max(1, perOrigin - 1) - 0.5) * 1.65;
        const sway = Math.sin(this.phaseTime * (1.2 + oIdx * 0.3) + i * 0.7) * (0.28 + amp * 0.35);
        const angle = baseDir + spread + sway;
        const coneHalf = v === 8 ? 0.055 + amp * 0.08 : 0.014 + amp * 0.032;
        const hue = this.getHue(norm, style);

        const g = ctx.createLinearGradient(
          origin.x,
          origin.y,
          origin.x + Math.cos(angle) * maxLen * 0.85,
          origin.y + Math.sin(angle) * maxLen * 0.85
        );
        g.addColorStop(0, this.hsl(hue, 100, 72, 0.25 + amp * 0.65 + frame.beatImpulse * 0.2));
        g.addColorStop(0.7, this.hsl(hue, 100, 60, 0.08 + amp * 0.25));
        g.addColorStop(1, 'rgba(6,8,15,0)');

        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(origin.x + Math.cos(angle - coneHalf) * maxLen, origin.y + Math.sin(angle - coneHalf) * maxLen);
        ctx.lineTo(origin.x + Math.cos(angle + coneHalf) * maxLen, origin.y + Math.sin(angle + coneHalf) * maxLen);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  // ==================== FAMILY 13: HACKER CYBER-TERMINAL (10 variants) ====================
  private drawHackerFamily(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: AudioAnalysisFrame,
    style: VisualizerStyleSpec,
    dt: number
  ): void {
    const v = style.variant;
    const n = frame.barCount;
    const hexChars = '0123456789ABCDEF#$%&@*<>';
    const matrixChars = '01アイウエオカキクケコサシスセソタチツテト019F7A';

    if (frame.isPlaying) {
      this.hackerGlyphTick += dt * (8 + frame.overallEnergy * 24 + frame.beatImpulse * 36);
    }
    const tickInt = Math.floor(this.hackerGlyphTick);

    ctx.save();

    // Subtle CRT scanlines overlay helper
    const drawScanlines = (alpha = 0.08) => {
      ctx.fillStyle = `rgba(0, 255, 102, ${alpha})`;
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1);
      }
    };

    // Variant 0: Matrix Code Rain EQ (falling glowing hacker glyphs powered by FFT bars)
    if (v === 0) {
      const cols = Math.min(56, n);
      const colW = w / cols;
      const fontSize = Math.max(11, Math.min(16, Math.floor(colW * 0.85)));
      ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = 0; c < cols; c++) {
        const binIdx = Math.min(n - 1, Math.floor((c / cols) * n));
        const amp = frame.bars[binIdx];
        const peak = frame.peaks[binIdx];

        if (frame.isPlaying) {
          this.hackerDropY[c] =
            (this.hackerDropY[c] + dt * (0.12 + amp * 1.15 + frame.beatImpulse * 0.55)) % 1.25;
        }

        const x = c * colW + colW * 0.5;
        // 1. Falling code rain tail driven by column FFT energy
        const headY = this.hackerDropY[c] * h;
        const tailLen = 5 + Math.floor(amp * 14);
        for (let k = 0; k < tailLen; k++) {
          const gy = headY - k * (fontSize + 2);
          if (gy < -fontSize || gy > h + fontSize) continue;
          const fade = Math.max(0, 1 - k / tailLen);
          const ch = matrixChars[(c * 13 + k * 7 + tickInt) % matrixChars.length];
          if (k === 0) {
            ctx.fillStyle = `rgba(215, 255, 232, ${0.45 + amp * 0.55})`;
          } else {
            ctx.fillStyle = this.hsl(this.getHue(c / cols, style), 100, 52, fade * (0.18 + amp * 0.72));
          }
          ctx.fillText(ch, x, gy);
        }

        // 2. Bottom rising terminal equalizer column synced directly to bar height
        const barRows = Math.max(1, Math.floor(amp * (h * 0.58) / (fontSize + 1)));
        for (let r = 0; r < barRows; r++) {
          const ry = h - 14 - r * (fontSize + 1);
          const ratio = r / Math.max(1, barRows);
          const ch = hexChars[(c * 5 + r * 3 + tickInt) % 16];
          ctx.fillStyle = this.hsl(
            this.getHue(ratio * 0.6 + (c / cols) * 0.4, style),
            100,
            45 + ratio * 35,
            0.35 + ratio * 0.65
          );
          ctx.fillText(ch, x, ry);
        }

        // Glowing peak indicator bracket
        if (peak > 0.03) {
          const py = h - 14 - peak * (h * 0.58);
          ctx.fillStyle = '#E2FFE8';
          ctx.fillRect(x - colW * 0.34, py, colW * 0.68, 2);
        }
      }

      drawScanlines(0.05);
      ctx.restore();
      return;
    }

    // Variant 1: Binary Breach Bars (vertical 0/1 spectrum stacks with red overflow peak alerts)
    if (v === 1) {
      const cols = Math.min(48, n);
      const padX = Math.max(16, w * 0.03);
      const colW = (w - padX * 2) / cols;
      const fontSize = Math.max(10, Math.min(15, Math.floor(colW * 0.75)));
      const rowH = fontSize + 2;
      const maxRows = Math.floor((h - 56) / rowH);

      ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = 0; c < cols; c++) {
        const binIdx = Math.min(n - 1, Math.floor((c / cols) * n));
        const amp = frame.bars[binIdx];
        const peak = frame.peaks[binIdx];
        const litRows = Math.round(amp * maxRows);
        const x = padX + c * colW + colW * 0.5;

        for (let r = 0; r < litRows; r++) {
          const y = h - 24 - r * rowH;
          const normR = r / Math.max(1, maxRows);
          const bit = (c + r + tickInt) % 2 === 0 ? '1' : '0';
          const isHot = normR > 0.78;
          ctx.fillStyle = isHot
            ? `rgba(255, 59, 92, ${0.7 + frame.beatImpulse * 0.3})`
            : this.hsl(126 + normR * 18, 100, 44 + normR * 32, 0.5 + normR * 0.5);
          ctx.fillText(bit, x, y);
        }

        if (peak > 0.04) {
          const py = h - 24 - Math.round(peak * maxRows) * rowH;
          ctx.fillStyle = peak > 0.75 ? '#FF3B5C' : '#A7FFB8';
          ctx.fillRect(x - colW * 0.36, py - rowH * 0.4, colW * 0.72, 2.5);
        }
      }

      // Top hacker status strip driven strictly by real audio bands
      ctx.textAlign = 'left';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = frame.beatImpulse > 0.35 ? '#FF3B5C' : '#00FF66';
      ctx.fillText(
        `SYS://BINARY_EQ  SUB:${Math.round(frame.subBass * 100)}%  BASS:${Math.round(frame.bass * 100)}%  MID:${Math.round(frame.mid * 100)}%  HI:${Math.round(frame.treble * 100)}%${frame.beatImpulse > 0.45 ? '  [BEAT_BREACH]' : ''}`,
        padX,
        20
      );
      drawScanlines(0.05);
      ctx.restore();
      return;
    }

    // Variant 2: Hex Dump Oscilloscope (live hex memory dump + glowing green/cyan CRT waveform)
    if (v === 2) {
      const wf = frame.waveform;
      const rows = Math.min(18, Math.floor((h - 30) / 22));
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      for (let r = 0; r < rows; r++) {
        const barIdx = Math.min(n - 1, Math.floor((r / rows) * n));
        const val = frame.bars[barIdx];
        const addr = ((r * 16 + tickInt * 2) & 0xffff).toString(16).toUpperCase().padStart(4, '0');
        let line = `0x${addr}: `;
        for (let b = 0; b < 8; b++) {
          const sampleBin = Math.min(n - 1, (barIdx + b * 4) % n);
          const byteVal = Math.min(255, Math.floor(frame.bars[sampleBin] * 255));
          line += `${byteVal.toString(16).toUpperCase().padStart(2, '0')} `;
        }
        ctx.fillStyle = `rgba(16, 185, 129, ${0.14 + val * 0.45})`;
        ctx.fillText(line, 18, 16 + r * ((h - 32) / rows));
      }

      // Main CRT Phosphor Oscilloscope
      const midY = h * 0.5;
      const ampScale = h * (0.32 + frame.bass * 0.14);
      ctx.strokeStyle = 'rgba(0, 255, 136, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      ctx.shadowColor = '#00FF88';
      ctx.shadowBlur = 14 + frame.beatImpulse * 16;
      ctx.strokeStyle = '#00FF88';
      ctx.lineWidth = 2.4 + frame.bass * 1.6;
      ctx.beginPath();
      for (let i = 0; i < wf.length; i++) {
        const x = (i / (wf.length - 1)) * w;
        const y = midY + wf[i] * ampScale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Secondary cyan harmonic ghost trace
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(0, 245, 255, ${0.35 + frame.treble * 0.5})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < wf.length; i++) {
        const x = (i / (wf.length - 1)) * w;
        const y = midY - wf[i] * ampScale * 0.55;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      drawScanlines(0.06);
      ctx.restore();
      return;
    }

    // Variant 3: Cyber Radar Trace (rotating hacker radar sweep + polar FFT blips & target lock)
    if (v === 3) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.min(w, h) * 0.42;
      const sweepAngle = this.phaseTime * 1.9;

      // Range rings & crosshair
      ctx.strokeStyle = 'rgba(0, 255, 102, 0.22)';
      ctx.lineWidth = 1;
      for (let ring = 1; ring <= 4; ring++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (maxR * ring) / 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx - maxR - 12, cy);
      ctx.lineTo(cx + maxR + 12, cy);
      ctx.moveTo(cx, cy - maxR - 12);
      ctx.lineTo(cx, cy + maxR + 12);
      ctx.stroke();

      // Radar sweep wedge
      const wedgeSpan = 0.55;
      ctx.fillStyle = `rgba(0, 255, 102, ${0.14 + frame.bass * 0.18})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR, sweepAngle - wedgeSpan, sweepAngle);
      ctx.closePath();
      ctx.fill();

      // Leading sweep beam
      ctx.strokeStyle = '#6BFFB0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweepAngle) * maxR, cy + Math.sin(sweepAngle) * maxR);
      ctx.stroke();

      // Polar FFT radar blips & spectrum perimeter
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const val = frame.bars[i];
        const r = maxR * (0.2 + val * 0.82);
        const bx = cx + Math.cos(a) * r;
        const by = cy + Math.sin(a) * r;

        ctx.strokeStyle = this.hsl(this.getHue(i / n, style), 100, 56, 0.45 + val * 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (maxR * 0.16), cy + Math.sin(a) * (maxR * 0.16));
        ctx.lineTo(bx, by);
        ctx.stroke();

        if (val > 0.35) {
          ctx.fillStyle = val > 0.72 ? '#00F5FF' : '#00FF66';
          ctx.beginPath();
          ctx.arc(bx, by, 2.2 + val * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Target lock square on beat hits
      if (frame.beatImpulse > 0.25) {
        const boxR = maxR * (0.14 + frame.beatImpulse * 0.16);
        ctx.strokeStyle = '#FF3B5C';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - boxR, cy - boxR, boxR * 2, boxR * 2);
      }

      drawScanlines(0.04);
      ctx.restore();
      return;
    }

    // Variant 4: Packet Sniffer Bars (horizontal cyber traffic streams per frequency band)
    if (v === 4) {
      const rows = 20;
      const padX = 24;
      const padY = 24;
      const rowH = (h - padY * 2) / rows;
      const protocols = ['TCP', 'UDP', 'SSH', 'TLS', 'DNS', 'ICMP', 'BGP', 'QUIC'];

      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < rows; r++) {
        const binIdx = Math.min(n - 1, Math.floor((r / rows) * n));
        const val = frame.bars[binIdx];
        const peak = frame.peaks[binIdx];
        const y = padY + r * rowH + rowH * 0.5;
        const label = `${protocols[r % protocols.length]}:${String(1024 + r * 37).padStart(4, '0')}`;

        ctx.textAlign = 'left';
        ctx.fillStyle = val > 0.65 ? '#FF3B5C' : '#4ADE80';
        ctx.fillText(label, padX, y);

        const barStartX = padX + 86;
        const maxBarW = Math.max(80, w - barStartX - 78);
        const barW = val * maxBarW;

        ctx.fillStyle = 'rgba(0, 255, 102, 0.08)';
        ctx.fillRect(barStartX, y - rowH * 0.3, maxBarW, rowH * 0.6);

        const g = ctx.createLinearGradient(barStartX, 0, barStartX + maxBarW, 0);
        g.addColorStop(0, '#00FF66');
        g.addColorStop(0.75, '#00E5FF');
        g.addColorStop(1, '#FF2A5F');
        ctx.fillStyle = g;
        ctx.fillRect(barStartX, y - rowH * 0.3, barW, rowH * 0.6);

        // Peak marker
        const px = barStartX + peak * maxBarW;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(px, y - rowH * 0.35, 2, rowH * 0.7);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#86EFAC';
        ctx.fillText(`${Math.round(val * 999)}kb/s`, w - padX, y);
      }

      drawScanlines(0.05);
      ctx.restore();
      return;
    }

    // Variant 5: Glitch Scanline Terminal (RGB chromatic waveform + beat-triggered glitch tears)
    if (v === 5) {
      const wf = frame.waveform;
      const midY = h * 0.5;
      const ampScale = h * (0.3 + frame.bass * 0.16);
      const glitchOffset = (frame.beatImpulse * 14 + frame.snareImpulse * 10);

      // Background subtle bar silhouettes
      const slotW = w / n;
      for (let i = 0; i < n; i++) {
        const bh = frame.bars[i] * h * 0.42;
        ctx.fillStyle = `rgba(0, 255, 136, ${0.08 + frame.bars[i] * 0.18})`;
        ctx.fillRect(i * slotW + 1, midY - bh * 0.5, Math.max(1, slotW - 2), bh);
      }

      // Chromatic RGB split traces
      const channels: Array<{ color: string; dx: number; dy: number }> = [
        { color: 'rgba(255, 0, 85, 0.82)', dx: -glitchOffset, dy: -glitchOffset * 0.25 },
        { color: 'rgba(0, 245, 255, 0.82)', dx: glitchOffset, dy: glitchOffset * 0.25 },
        { color: '#00FF88', dx: 0, dy: 0 },
      ];

      channels.forEach((ch) => {
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = ch.dx === 0 ? 2.6 : 1.6;
        ctx.beginPath();
        for (let i = 0; i < wf.length; i++) {
          const x = (i / (wf.length - 1)) * w + ch.dx;
          const y = midY + wf[i] * ampScale + ch.dy;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      // Horizontal glitch tear bars triggered strictly by beat/snare transients
      if (glitchOffset > 2.2) {
        const sliceCount = Math.min(12, Math.floor(glitchOffset));
        for (let s = 0; s < sliceCount; s++) {
          const sy = ((s * 97 + tickInt * 31) % Math.max(1, Math.floor(h - 14)));
          const sh = 2 + (s % 5);
          ctx.fillStyle = s % 2 === 0 ? 'rgba(0, 255, 136, 0.28)' : 'rgba(255, 0, 85, 0.28)';
          ctx.fillRect(0, sy, w, sh);
        }
      }

      drawScanlines(0.07);
      ctx.restore();
      return;
    }

    // Variant 6: Firewall Breach Grid (cyber node matrix lighting up per FFT band + beat shockwaves)
    if (v === 6) {
      const cols = 16;
      const rows = 8;
      const padX = 24;
      const padY = 24;
      const cellW = (w - padX * 2) / cols;
      const cellH = (h - padY * 2) / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const binIdx = Math.min(n - 1, Math.floor(((c + r * 0.5) / (cols + rows * 0.5)) * n));
          const val = frame.bars[binIdx];
          const x = padX + c * cellW + 3;
          const y = padY + r * cellH + 3;
          const cw = cellW - 6;
          const ch = cellH - 6;

          const active = val > (rows - 1 - r) / rows;
          if (active) {
            const isWarn = r <= 1 && val > 0.72;
            ctx.fillStyle = isWarn
              ? `rgba(250, 204, 21, ${0.4 + val * 0.55})`
              : `rgba(0, 255, 102, ${0.22 + val * 0.62})`;
            ctx.fillRect(x, y, cw, ch);
            ctx.strokeStyle = isWarn ? '#FACC15' : '#4ADE80';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(x, y, cw, ch);
          } else {
            ctx.strokeStyle = 'rgba(0, 255, 102, 0.14)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, cw, ch);
          }
        }
      }

      // Shockwaves on kicks
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.radius += sw.speed * dt;
        sw.alpha -= dt * 1.2;
        if (sw.alpha <= 0) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(250, 204, 21, ${sw.alpha * 0.7})`;
        ctx.lineWidth = 2;
        this.drawPolygon(ctx, w * 0.5, h * 0.5, sw.radius, 6, sw.rotation);
        ctx.stroke();
      }

      drawScanlines(0.05);
      ctx.restore();
      return;
    }

    // Variant 7: Root Shell Equalizer (ASCII terminal block bars + real-time telemetry header)
    if (v === 7) {
      const padX = 22;
      const topY = 44;
      const usableH = h - topY - 22;
      const barsToShow = Math.min(36, n);
      const slotW = (w - padX * 2) / barsToShow;
      const segH = 9;
      const maxSegs = Math.max(4, Math.floor(usableH / (segH + 3)));

      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#39FF14';
      ctx.fillText(
        `root@beat-sync:~# ./fft_monitor --bins=${n} --energy=${Math.round(frame.overallEnergy * 100)}% --kick=${frame.beatImpulse > 0.35 ? 'HIGH' : 'IDLE'}`,
        padX,
        24
      );

      for (let i = 0; i < barsToShow; i++) {
        const binIdx = Math.min(n - 1, Math.floor((i / barsToShow) * n));
        const val = frame.bars[binIdx];
        const peak = frame.peaks[binIdx];
        const lit = Math.round(val * maxSegs);
        const x = padX + i * slotW + 2;
        const bw = Math.max(4, slotW - 5);

        for (let s = 0; s < lit; s++) {
          const y = h - 22 - (s + 1) * (segH + 3);
          const ratio = s / maxSegs;
          ctx.fillStyle = this.hsl(115 + ratio * 35, 100, 42 + ratio * 30, 0.88);
          ctx.fillRect(x, y, bw, segH);
        }

        if (peak > 0.04) {
          const py = h - 22 - Math.round(peak * maxSegs) * (segH + 3);
          ctx.fillStyle = '#E2FFE8';
          ctx.fillRect(x, py, bw, 2.5);
        }
      }

      drawScanlines(0.05);
      ctx.restore();
      return;
    }

    // Variant 8: Crypto Hash Vortex (concentric rotating hex rings expanding with FFT bands)
    if (v === 8) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.min(w, h) * 0.44;
      const ringCount = 6;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < ringCount; r++) {
        const binStart = Math.floor((r / ringCount) * n);
        const val = frame.bars[Math.min(n - 1, binStart)];
        const radius = maxR * (0.18 + (r / ringCount) * 0.72) + val * (maxR * 0.14) + frame.beatImpulse * 8;
        const charsInRing = 14 + r * 8;
        const rot = this.phaseTime * (r % 2 === 0 ? 0.65 : -0.65) + r * 0.4;

        ctx.strokeStyle = this.hsl(this.getHue(r / ringCount, style), 100, 56, 0.16 + val * 0.35);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < charsInRing; i++) {
          const a = (i / charsInRing) * Math.PI * 2 + rot;
          const bIdx = Math.min(n - 1, Math.floor((i / charsInRing) * n));
          const bAmp = frame.bars[bIdx];
          const gx = cx + Math.cos(a) * radius;
          const gy = cy + Math.sin(a) * radius;
          const ch = hexChars[(r * 11 + i * 3 + tickInt) % 16];
          ctx.fillStyle = this.hsl(
            this.getHue((i / charsInRing) * 0.5 + (r / ringCount) * 0.5, style),
            100,
            52 + bAmp * 34,
            0.35 + bAmp * 0.65
          );
          ctx.fillText(ch, gx, gy);
        }
      }

      drawScanlines(0.04);
      ctx.restore();
      return;
    }

    // Variant 9: Zero-Day Pulse Core (hexagonal lock reactor + orbiting binary arcs + crimson bass shock)
    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseR = Math.min(w, h) * (0.15 + frame.bass * 0.09 + frame.beatImpulse * 0.06);

    // Radiating cyber-green / red-alert frequency spikes
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.phaseTime * 0.35;
      const val = frame.bars[i];
      const innerR = baseR + 10;
      const outerR = innerR + val * Math.min(w, h) * 0.25;
      const isSpike = val > 0.72 || frame.beatImpulse > 0.6;
      ctx.strokeStyle = isSpike
        ? `rgba(255, 42, 95, ${0.7 + val * 0.3})`
        : this.hsl(132 + (i / n) * 28, 100, 56, 0.55 + val * 0.45);
      ctx.lineWidth = Math.max(2, (Math.PI * 2 * baseR) / n * 0.55);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
      ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
      ctx.stroke();
    }

    // Hexagonal armored core
    ctx.fillStyle = '#040A07';
    this.drawPolygon(ctx, cx, cy, baseR, 6, this.phaseTime * 0.4);
    ctx.fill();
    ctx.strokeStyle = frame.beatImpulse > 0.45 ? '#FF2A5F' : '#00FF66';
    ctx.lineWidth = 2.6 + frame.beatImpulse * 2;
    ctx.stroke();

    // Inner counter-rotating hex
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.55)';
    ctx.lineWidth = 1.4;
    this.drawPolygon(ctx, cx, cy, baseR * 0.68, 6, -this.phaseTime * 0.7);
    ctx.stroke();

    // Center terminal readout
    ctx.font = `700 ${Math.max(11, Math.round(baseR * 0.24))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = frame.beatImpulse > 0.45 ? '#FF2A5F' : '#00FF66';
    ctx.fillText(frame.beatImpulse > 0.45 ? 'LOCKED' : '0xSYNC', cx, cy);

    // Shockwave polygons on kicks
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed * dt;
      sw.alpha -= dt * 1.15;
      if (sw.alpha <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(255, 42, 95, ${sw.alpha * 0.75})`;
      ctx.lineWidth = 2;
      this.drawPolygon(ctx, cx, cy, sw.radius, 6, sw.rotation);
      ctx.stroke();
    }

    drawScanlines(0.05);
    ctx.restore();
  }
}
