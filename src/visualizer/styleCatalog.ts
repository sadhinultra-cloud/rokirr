import { StyleFamily, VisualizerStyleSpec } from '../types/audio';

interface FamilyDefinition {
  family: StyleFamily;
  label: string;
  variants: Array<{
    name: string;
    hueStart: number;
    hueRange: number;
    hueSpeed: number;
    glow: number;
    accent: string;
    secondary: string;
  }>;
}

export const STYLE_FAMILIES: Array<{ id: StyleFamily | 'all'; label: string }> = [
  { id: 'all', label: 'All (130)' },
  { id: 'hacker', label: 'Hacker' },
  { id: 'bars', label: 'Equalizer' },
  { id: 'circular', label: 'Circular' },
  { id: 'waveform', label: 'Waveform' },
  { id: 'radial', label: 'Radial' },
  { id: 'mirrored', label: 'Mirrored' },
  { id: 'particles', label: 'Particles' },
  { id: 'pulse', label: 'Bass Pulse' },
  { id: 'tunnel', label: 'Tunnel' },
  { id: 'matrix', label: 'Matrix' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'geometric', label: 'Geometric' },
  { id: 'lasers', label: 'Lasers' },
];

const FAMILY_DEFINITIONS: FamilyDefinition[] = [
  {
    family: 'bars',
    label: 'Equalizer',
    variants: [
      { name: 'Neon Spectrum Bars', hueStart: 185, hueRange: 145, hueSpeed: 0, glow: 0.9, accent: '#00F5FF', secondary: '#EC4899' },
      { name: 'LED Segmented Stack', hueStart: 190, hueRange: 120, hueSpeed: 0.2, glow: 0.85, accent: '#22D3EE', secondary: '#A855F7' },
      { name: 'Rounded Capsule EQ', hueStart: 205, hueRange: 130, hueSpeed: 0.4, glow: 0.9, accent: '#3B82F6', secondary: '#F43F5E' },
      { name: 'Inverted Ceiling Drop', hueStart: 270, hueRange: 110, hueSpeed: 0.25, glow: 0.85, accent: '#A855F7', secondary: '#06B6D4' },
      { name: 'Tapered Needle EQ', hueStart: 170, hueRange: 155, hueSpeed: 0.5, glow: 0.95, accent: '#2DD4BF', secondary: '#E879F9' },
      { name: 'Hollow Wireframe Bars', hueStart: 195, hueRange: 95, hueSpeed: 0.15, glow: 0.75, accent: '#38BDF8', secondary: '#818CF8' },
      { name: 'Center-Out Bass EQ', hueStart: 315, hueRange: 150, hueSpeed: 0.35, glow: 1.0, accent: '#EC4899', secondary: '#00F5FF' },
      { name: 'Peak Ribbon Spectrum', hueStart: 160, hueRange: 160, hueSpeed: 0.45, glow: 0.85, accent: '#34D399', secondary: '#60A5FA' },
      { name: 'Dual-Layer Ghost EQ', hueStart: 230, hueRange: 130, hueSpeed: 0.6, glow: 0.9, accent: '#6366F1', secondary: '#FB7185' },
      { name: 'Hyper RGB Shift EQ', hueStart: 0, hueRange: 300, hueSpeed: 1.2, glow: 1.0, accent: '#F472B6', secondary: '#22D3EE' },
    ],
  },
  {
    family: 'circular',
    label: 'Circular',
    variants: [
      { name: 'Solar Halo Spectrum', hueStart: 185, hueRange: 145, hueSpeed: 0.1, glow: 0.9, accent: '#00F5FF', secondary: '#C084FC' },
      { name: 'Double Orbit Ring', hueStart: 210, hueRange: 130, hueSpeed: 0.3, glow: 0.95, accent: '#60A5FA', secondary: '#F472B6' },
      { name: 'Inward Implosion Ring', hueStart: 280, hueRange: 120, hueSpeed: 0.25, glow: 0.9, accent: '#C084FC', secondary: '#22D3EE' },
      { name: 'Orbital Dot Crown', hueStart: 165, hueRange: 150, hueSpeed: 0.4, glow: 0.85, accent: '#2DD4BF', secondary: '#818CF8' },
      { name: 'Twin Counter-Spin Halo', hueStart: 325, hueRange: 160, hueSpeed: 0.55, glow: 1.0, accent: '#FB7185', secondary: '#38BDF8' },
      { name: 'Arc Segment Compass', hueStart: 195, hueRange: 110, hueSpeed: 0.2, glow: 0.8, accent: '#06B6D4', secondary: '#A78BFA' },
      { name: 'Horizon Semi-Circle', hueStart: 220, hueRange: 135, hueSpeed: 0.15, glow: 0.85, accent: '#3B82F6', secondary: '#EC4899' },
      { name: 'Radar Sweep Ring', hueStart: 150, hueRange: 95, hueSpeed: 0.35, glow: 0.9, accent: '#10B981', secondary: '#06B6D4' },
      { name: 'Liquid Blob Ring', hueStart: 255, hueRange: 155, hueSpeed: 0.65, glow: 0.95, accent: '#8B5CF6', secondary: '#F43F5E' },
      { name: 'Prism Rainbow Ring', hueStart: 0, hueRange: 340, hueSpeed: 1.1, glow: 1.0, accent: '#F59E0B', secondary: '#00F5FF' },
    ],
  },
  {
    family: 'waveform',
    label: 'Waveform',
    variants: [
      { name: 'Neon Phosphor Scope', hueStart: 185, hueRange: 140, hueSpeed: 0, glow: 0.9, accent: '#00F5FF', secondary: '#A855F7' },
      { name: 'Filled Horizon Wave', hueStart: 205, hueRange: 130, hueSpeed: 0.2, glow: 0.85, accent: '#38BDF8', secondary: '#EC4899' },
      { name: 'Triple RGB Chromatic', hueStart: 180, hueRange: 180, hueSpeed: 0.5, glow: 1.0, accent: '#22D3EE', secondary: '#F43F5E' },
      { name: 'Mirror Symmetry Wave', hueStart: 265, hueRange: 115, hueSpeed: 0.3, glow: 0.9, accent: '#A855F7', secondary: '#38BDF8' },
      { name: 'Dotted Pulse Scope', hueStart: 165, hueRange: 145, hueSpeed: 0.25, glow: 0.8, accent: '#34D399', secondary: '#818CF8' },
      { name: 'Digital Stepped Wave', hueStart: 195, hueRange: 100, hueSpeed: 0.15, glow: 0.85, accent: '#06B6D4', secondary: '#6366F1' },
      { name: 'DNA Double Helix Wave', hueStart: 300, hueRange: 160, hueSpeed: 0.6, glow: 0.95, accent: '#E879F9', secondary: '#00F5FF' },
      { name: 'Polar Circle Scope', hueStart: 225, hueRange: 140, hueSpeed: 0.45, glow: 0.9, accent: '#60A5FA', secondary: '#F472B6' },
      { name: 'Vertical Spine Scope', hueStart: 335, hueRange: 140, hueSpeed: 0.35, glow: 0.9, accent: '#FB7185', secondary: '#22D3EE' },
      { name: 'Multi-Echo Ribbon Scope', hueStart: 10, hueRange: 280, hueSpeed: 0.95, glow: 1.0, accent: '#F97316', secondary: '#A855F7' },
    ],
  },
  {
    family: 'radial',
    label: 'Radial',
    variants: [
      { name: 'Cyber Starburst', hueStart: 185, hueRange: 145, hueSpeed: 0.15, glow: 0.9, accent: '#00F5FF', secondary: '#EC4899' },
      { name: 'Sharp Laser Rays', hueStart: 200, hueRange: 135, hueSpeed: 0.3, glow: 0.95, accent: '#38BDF8', secondary: '#C084FC' },
      { name: 'Blooming Lotus', hueStart: 290, hueRange: 120, hueSpeed: 0.25, glow: 0.9, accent: '#D946EF', secondary: '#22D3EE' },
      { name: 'Spiral Pinwheel', hueStart: 170, hueRange: 155, hueSpeed: 0.5, glow: 0.95, accent: '#2DD4BF', secondary: '#F472B6' },
      { name: 'Kaleidoscope Hex', hueStart: 235, hueRange: 130, hueSpeed: 0.4, glow: 0.9, accent: '#818CF8', secondary: '#34D399' },
      { name: 'Diamond Spike Nova', hueStart: 320, hueRange: 150, hueSpeed: 0.6, glow: 1.0, accent: '#EC4899', secondary: '#06B6D4' },
      { name: 'Crosshair Pulse Star', hueStart: 190, hueRange: 110, hueSpeed: 0.2, glow: 0.85, accent: '#00F5FF', secondary: '#3B82F6' },
      { name: 'Twin Mirror Mandala', hueStart: 260, hueRange: 140, hueSpeed: 0.45, glow: 0.9, accent: '#8B5CF6', secondary: '#FB7185' },
      { name: 'Sunburst Corona', hueStart: 35, hueRange: 160, hueSpeed: 0.55, glow: 0.95, accent: '#F59E0B', secondary: '#EC4899' },
      { name: 'Hyper Prism Flower', hueStart: 0, hueRange: 320, hueSpeed: 1.15, glow: 1.0, accent: '#F472B6', secondary: '#22D3EE' },
    ],
  },
  {
    family: 'mirrored',
    label: 'Mirrored',
    variants: [
      { name: 'Horizon Dual Spectrum', hueStart: 185, hueRange: 145, hueSpeed: 0, glow: 0.9, accent: '#00F5FF', secondary: '#EC4899' },
      { name: 'Butterfly Wing EQ', hueStart: 280, hueRange: 130, hueSpeed: 0.3, glow: 0.95, accent: '#C084FC', secondary: '#38BDF8' },
      { name: 'LED Split Mirror', hueStart: 175, hueRange: 140, hueSpeed: 0.2, glow: 0.85, accent: '#2DD4BF', secondary: '#A855F7' },
      { name: 'Center Spine Vertical', hueStart: 215, hueRange: 135, hueSpeed: 0.35, glow: 0.9, accent: '#60A5FA', secondary: '#F43F5E' },
      { name: 'Peak Diamond Mirror', hueStart: 325, hueRange: 150, hueSpeed: 0.45, glow: 0.95, accent: '#F472B6', secondary: '#22D3EE' },
      { name: 'Smooth Area Reflection', hueStart: 195, hueRange: 120, hueSpeed: 0.25, glow: 0.85, accent: '#06B6D4', secondary: '#818CF8' },
      { name: 'Canyon Gap Mirror', hueStart: 250, hueRange: 135, hueSpeed: 0.4, glow: 0.9, accent: '#8B5CF6', secondary: '#FB7185' },
      { name: 'Stereo Wing Blades', hueStart: 155, hueRange: 155, hueSpeed: 0.5, glow: 0.9, accent: '#34D399', secondary: '#EC4899' },
      { name: 'Neon Curtain Dual', hueStart: 300, hueRange: 165, hueSpeed: 0.65, glow: 0.95, accent: '#E879F9', secondary: '#00F5FF' },
      { name: 'Chromatic Horizon', hueStart: 0, hueRange: 310, hueSpeed: 1.1, glow: 1.0, accent: '#22D3EE', secondary: '#F59E0B' },
    ],
  },
  {
    family: 'particles',
    label: 'Particles',
    variants: [
      { name: 'Orbital Constellation', hueStart: 185, hueRange: 145, hueSpeed: 0.15, glow: 0.9, accent: '#00F5FF', secondary: '#A855F7' },
      { name: 'Kick Shock Fireworks', hueStart: 320, hueRange: 150, hueSpeed: 0.4, glow: 1.0, accent: '#EC4899', secondary: '#22D3EE' },
      { name: 'Galaxy Spiral Swirl', hueStart: 225, hueRange: 135, hueSpeed: 0.3, glow: 0.95, accent: '#60A5FA', secondary: '#E879F9' },
      { name: 'Neon Web Filaments', hueStart: 170, hueRange: 140, hueSpeed: 0.25, glow: 0.85, accent: '#2DD4BF', secondary: '#818CF8' },
      { name: 'Rising Bass Embers', hueStart: 15, hueRange: 110, hueSpeed: 0.35, glow: 0.95, accent: '#FB923C', secondary: '#F43F5E' },
      { name: 'Vortex Singularity', hueStart: 265, hueRange: 145, hueSpeed: 0.55, glow: 1.0, accent: '#A855F7', secondary: '#00F5FF' },
      { name: 'Diamond Shard Field', hueStart: 195, hueRange: 125, hueSpeed: 0.3, glow: 0.9, accent: '#38BDF8', secondary: '#F472B6' },
      { name: 'Gravity Beat Rain', hueStart: 155, hueRange: 120, hueSpeed: 0.2, glow: 0.85, accent: '#34D399', secondary: '#06B6D4' },
      { name: 'Twin Orbit Swarm', hueStart: 295, hueRange: 160, hueSpeed: 0.65, glow: 0.95, accent: '#D946EF', secondary: '#38BDF8' },
      { name: 'Hyper RGB Nebula', hueStart: 0, hueRange: 340, hueSpeed: 1.2, glow: 1.0, accent: '#F472B6', secondary: '#00F5FF' },
    ],
  },
  {
    family: 'pulse',
    label: 'Bass Pulse',
    variants: [
      { name: 'Neon Sub-Bass Core', hueStart: 185, hueRange: 145, hueSpeed: 0.1, glow: 1.0, accent: '#00F5FF', secondary: '#EC4899' },
      { name: 'Hexagon Shock Reactor', hueStart: 215, hueRange: 130, hueSpeed: 0.3, glow: 0.95, accent: '#3B82F6', secondary: '#C084FC' },
      { name: 'Sonar Ripple Rings', hueStart: 165, hueRange: 125, hueSpeed: 0.2, glow: 0.85, accent: '#2DD4BF', secondary: '#38BDF8' },
      { name: 'Diamond Frame Shock', hueStart: 295, hueRange: 140, hueSpeed: 0.4, glow: 0.95, accent: '#E879F9', secondary: '#06B6D4' },
      { name: 'Plasma Corona Orb', hueStart: 330, hueRange: 155, hueSpeed: 0.55, glow: 1.0, accent: '#FB7185', secondary: '#A855F7' },
      { name: 'Triple Band Arcs', hueStart: 190, hueRange: 140, hueSpeed: 0.25, glow: 0.9, accent: '#22D3EE', secondary: '#F472B6' },
      { name: 'Triangle Bass Beacon', hueStart: 250, hueRange: 135, hueSpeed: 0.35, glow: 0.9, accent: '#8B5CF6', secondary: '#2DD4BF' },
      { name: 'Dual Stereo Cores', hueStart: 200, hueRange: 150, hueSpeed: 0.45, glow: 0.95, accent: '#38BDF8', secondary: '#EC4899' },
      { name: 'Supernova Kick Flash', hueStart: 30, hueRange: 160, hueSpeed: 0.6, glow: 1.0, accent: '#F59E0B', secondary: '#F43F5E' },
      { name: 'Prism Reactor Pulse', hueStart: 0, hueRange: 330, hueSpeed: 1.15, glow: 1.0, accent: '#00F5FF', secondary: '#E879F9' },
    ],
  },
  {
    family: 'tunnel',
    label: 'Tunnel',
    variants: [
      { name: 'Circular Warp Tunnel', hueStart: 185, hueRange: 145, hueSpeed: 0.2, glow: 0.95, accent: '#00F5FF', secondary: '#EC4899' },
      { name: 'Hex Cyber Corridor', hueStart: 210, hueRange: 130, hueSpeed: 0.35, glow: 0.9, accent: '#3B82F6', secondary: '#A855F7' },
      { name: 'Square Matrix Shaft', hueStart: 165, hueRange: 130, hueSpeed: 0.25, glow: 0.85, accent: '#2DD4BF', secondary: '#60A5FA' },
      { name: 'Triangle Prism Warp', hueStart: 285, hueRange: 140, hueSpeed: 0.45, glow: 0.95, accent: '#C084FC', secondary: '#22D3EE' },
      { name: 'Star Polygon Vortex', hueStart: 325, hueRange: 155, hueSpeed: 0.55, glow: 1.0, accent: '#EC4899', secondary: '#38BDF8' },
      { name: 'Octagon Laser Tube', hueStart: 195, hueRange: 120, hueSpeed: 0.3, glow: 0.9, accent: '#06B6D4', secondary: '#818CF8' },
      { name: 'Spiral Wormhole', hueStart: 255, hueRange: 150, hueSpeed: 0.65, glow: 0.95, accent: '#8B5CF6', secondary: '#FB7185' },
      { name: 'Dotted Star Warp', hueStart: 180, hueRange: 160, hueSpeed: 0.4, glow: 0.9, accent: '#22D3EE', secondary: '#F472B6' },
      { name: 'Diamond Portal Rush', hueStart: 340, hueRange: 145, hueSpeed: 0.5, glow: 1.0, accent: '#F43F5E', secondary: '#00F5FF' },
      { name: 'Hyper RGB Singularity', hueStart: 0, hueRange: 340, hueSpeed: 1.25, glow: 1.0, accent: '#F59E0B', secondary: '#A855F7' },
    ],
  },
  {
    family: 'matrix',
    label: 'Matrix',
    variants: [
      { name: 'Synthwave Horizon Grid', hueStart: 295, hueRange: 145, hueSpeed: 0.15, glow: 0.95, accent: '#E879F9', secondary: '#00F5FF' },
      { name: 'LED Dot Matrix Wall', hueStart: 185, hueRange: 135, hueSpeed: 0.2, glow: 0.9, accent: '#00F5FF', secondary: '#8B5CF6' },
      { name: 'Audio Highway Floor', hueStart: 210, hueRange: 140, hueSpeed: 0.3, glow: 0.95, accent: '#3B82F6', secondary: '#EC4899' },
      { name: 'Isometric Cube EQ', hueStart: 170, hueRange: 145, hueSpeed: 0.25, glow: 0.85, accent: '#2DD4BF', secondary: '#A855F7' },
      { name: 'Pixel Skyline Towers', hueStart: 250, hueRange: 135, hueSpeed: 0.35, glow: 0.9, accent: '#8B5CF6', secondary: '#38BDF8' },
      { name: 'Hex Honeycomb Matrix', hueStart: 195, hueRange: 125, hueSpeed: 0.4, glow: 0.9, accent: '#06B6D4', secondary: '#F472B6' },
      { name: 'Beat Checkerboard', hueStart: 320, hueRange: 150, hueSpeed: 0.5, glow: 0.95, accent: '#EC4899', secondary: '#22D3EE' },
      { name: 'Cyber Rain Columns', hueStart: 145, hueRange: 95, hueSpeed: 0.2, glow: 0.85, accent: '#10B981', secondary: '#06B6D4' },
      { name: 'Dual Ceiling-Floor Grid', hueStart: 270, hueRange: 155, hueSpeed: 0.55, glow: 1.0, accent: '#A855F7', secondary: '#FB7185' },
      { name: 'Rainbow Lattice Mesh', hueStart: 0, hueRange: 320, hueSpeed: 1.1, glow: 1.0, accent: '#22D3EE', secondary: '#F59E0B' },
    ],
  },
  {
    family: 'terrain',
    label: 'Terrain',
    variants: [
      { name: 'Neon Mountain Ridges', hueStart: 185, hueRange: 145, hueSpeed: 0.15, glow: 0.9, accent: '#00F5FF', secondary: '#C084FC' },
      { name: 'Aurora Silk Curtains', hueStart: 155, hueRange: 150, hueSpeed: 0.3, glow: 0.95, accent: '#34D399', secondary: '#818CF8' },
      { name: 'Liquid Horizon Waves', hueStart: 205, hueRange: 135, hueSpeed: 0.25, glow: 0.9, accent: '#38BDF8', secondary: '#EC4899' },
      { name: 'Harmonic Guitar Strings', hueStart: 270, hueRange: 130, hueSpeed: 0.35, glow: 0.85, accent: '#A855F7', secondary: '#22D3EE' },
      { name: 'Sunset Synth Dunes', hueStart: 325, hueRange: 120, hueSpeed: 0.25, glow: 0.95, accent: '#FB7185', secondary: '#F59E0B' },
      { name: 'Twin Valley Reflections', hueStart: 195, hueRange: 140, hueSpeed: 0.3, glow: 0.9, accent: '#06B6D4', secondary: '#D946EF' },
      { name: 'Stacked Contour Lines', hueStart: 230, hueRange: 130, hueSpeed: 0.4, glow: 0.85, accent: '#6366F1', secondary: '#2DD4BF' },
      { name: 'Bezier Silk Ribbons', hueStart: 295, hueRange: 155, hueSpeed: 0.55, glow: 0.95, accent: '#E879F9', secondary: '#38BDF8' },
      { name: 'Ocean Swell Frequency', hueStart: 180, hueRange: 95, hueSpeed: 0.2, glow: 0.9, accent: '#22D3EE', secondary: '#3B82F6' },
      { name: 'Chromatic Ridge Stack', hueStart: 0, hueRange: 320, hueSpeed: 1.05, glow: 1.0, accent: '#F472B6', secondary: '#00F5FF' },
    ],
  },
  {
    family: 'geometric',
    label: 'Geometric',
    variants: [
      { name: 'Lissajous Audio Knot', hueStart: 185, hueRange: 145, hueSpeed: 0.2, glow: 0.95, accent: '#00F5FF', secondary: '#EC4899' },
      { name: 'Nested Triangle Spin', hueStart: 215, hueRange: 135, hueSpeed: 0.35, glow: 0.9, accent: '#60A5FA', secondary: '#A855F7' },
      { name: 'Rotating Square Nest', hueStart: 280, hueRange: 130, hueSpeed: 0.3, glow: 0.9, accent: '#C084FC', secondary: '#22D3EE' },
      { name: 'Pentagon Harmonic Web', hueStart: 165, hueRange: 145, hueSpeed: 0.25, glow: 0.85, accent: '#2DD4BF', secondary: '#F472B6' },
      { name: 'Spirograph Beat Loops', hueStart: 320, hueRange: 155, hueSpeed: 0.55, glow: 1.0, accent: '#EC4899', secondary: '#38BDF8' },
      { name: 'Sacred Flower Rings', hueStart: 245, hueRange: 140, hueSpeed: 0.4, glow: 0.9, accent: '#818CF8', secondary: '#34D399' },
      { name: 'Octagon Pulse Cage', hueStart: 195, hueRange: 120, hueSpeed: 0.3, glow: 0.9, accent: '#06B6D4', secondary: '#E879F9' },
      { name: 'Pendulum Beat Wave', hueStart: 175, hueRange: 150, hueSpeed: 0.35, glow: 0.85, accent: '#34D399', secondary: '#60A5FA' },
      { name: 'Kaleido Mirror Shards', hueStart: 300, hueRange: 165, hueSpeed: 0.65, glow: 0.95, accent: '#D946EF', secondary: '#00F5FF' },
      { name: 'Hyper Prism Geometry', hueStart: 0, hueRange: 330, hueSpeed: 1.15, glow: 1.0, accent: '#F59E0B', secondary: '#00F5FF' },
    ],
  },
  {
    family: 'lasers',
    label: 'Lasers',
    variants: [
      { name: 'Club Stage Searchlights', hueStart: 185, hueRange: 145, hueSpeed: 0.2, glow: 1.0, accent: '#00F5FF', secondary: '#EC4899' },
      { name: 'Fan Laser Array', hueStart: 205, hueRange: 135, hueSpeed: 0.35, glow: 0.95, accent: '#38BDF8', secondary: '#A855F7' },
      { name: 'Crossed Arena Beams', hueStart: 315, hueRange: 155, hueSpeed: 0.5, glow: 1.0, accent: '#EC4899', secondary: '#22D3EE' },
      { name: 'Vertical Light Pillars', hueStart: 255, hueRange: 130, hueSpeed: 0.25, glow: 0.9, accent: '#8B5CF6', secondary: '#2DD4BF' },
      { name: 'Corner Converge Rig', hueStart: 170, hueRange: 145, hueSpeed: 0.4, glow: 0.95, accent: '#2DD4BF', secondary: '#F43F5E' },
      { name: 'Horizon Scan Sweeps', hueStart: 195, hueRange: 125, hueSpeed: 0.3, glow: 0.9, accent: '#06B6D4', secondary: '#C084FC' },
      { name: 'Overhead DJ Rig Beams', hueStart: 285, hueRange: 150, hueSpeed: 0.45, glow: 0.95, accent: '#D946EF', secondary: '#38BDF8' },
      { name: 'Strobe Beat Columns', hueStart: 340, hueRange: 140, hueSpeed: 0.6, glow: 1.0, accent: '#FB7185', secondary: '#00F5FF' },
      { name: 'Spotlight Cone Pulse', hueStart: 220, hueRange: 135, hueSpeed: 0.35, glow: 0.9, accent: '#60A5FA', secondary: '#F472B6' },
      { name: 'Festival Prism Lasers', hueStart: 0, hueRange: 340, hueSpeed: 1.2, glow: 1.0, accent: '#F59E0B', secondary: '#22D3EE' },
    ],
  },
  {
    family: 'hacker',
    label: 'Hacker',
    variants: [
      { name: 'Matrix Code Rain EQ', hueStart: 132, hueRange: 32, hueSpeed: 0, glow: 0.95, accent: '#00FF66', secondary: '#00E5A0' },
      { name: 'Binary Breach Bars', hueStart: 124, hueRange: 26, hueSpeed: 0.05, glow: 0.9, accent: '#00FF41', secondary: '#EF4444' },
      { name: 'Hex Dump Oscilloscope', hueStart: 148, hueRange: 44, hueSpeed: 0.08, glow: 0.9, accent: '#10B981', secondary: '#00F5FF' },
      { name: 'Cyber Radar Trace', hueStart: 128, hueRange: 30, hueSpeed: 0.05, glow: 0.95, accent: '#00FF66', secondary: '#22D3EE' },
      { name: 'Packet Sniffer Bars', hueStart: 136, hueRange: 38, hueSpeed: 0.1, glow: 0.9, accent: '#22C55E', secondary: '#F43F5E' },
      { name: 'Glitch Scanline Terminal', hueStart: 145, hueRange: 45, hueSpeed: 0.15, glow: 1.0, accent: '#00FF88', secondary: '#FF0055' },
      { name: 'Firewall Breach Grid', hueStart: 125, hueRange: 45, hueSpeed: 0.1, glow: 0.95, accent: '#00FF66', secondary: '#FACC15' },
      { name: 'Root Shell Equalizer', hueStart: 118, hueRange: 24, hueSpeed: 0, glow: 0.9, accent: '#39FF14', secondary: '#10B981' },
      { name: 'Crypto Hash Vortex', hueStart: 152, hueRange: 52, hueSpeed: 0.18, glow: 0.95, accent: '#00FF9D', secondary: '#38BDF8' },
      { name: 'Zero-Day Pulse Core', hueStart: 130, hueRange: 36, hueSpeed: 0.12, glow: 1.0, accent: '#00FF66', secondary: '#FF2A5F' },
    ],
  },
];

export const ALL_STYLES: VisualizerStyleSpec[] = (() => {
  const list: VisualizerStyleSpec[] = [];
  let idx = 1;
  for (const fam of FAMILY_DEFINITIONS) {
    fam.variants.forEach((v, variantIdx) => {
      list.push({
        id: `${fam.family}-${variantIdx + 1}`,
        index: idx++,
        name: v.name,
        family: fam.family,
        familyLabel: fam.label,
        variant: variantIdx,
        hueStart: v.hueStart,
        hueRange: v.hueRange,
        hueSpeed: v.hueSpeed,
        glowStrength: v.glow,
        accentHex: v.accent,
        secondaryHex: v.secondary,
      });
    });
  }
  return list;
})();

export const STYLE_BY_ID = new Map<string, VisualizerStyleSpec>(
  ALL_STYLES.map((s) => [s.id, s])
);
