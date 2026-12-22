import * as THREE from 'three';
import { PlateConfig } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(16, anisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Uzbek License Plate Texture (white plate, region box, letters, flag + UZ) */
export function createUzbekPlateTexture(plate: PlateConfig, anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 112);

  ctx.fillStyle = '#f5f7f8';
  ctx.fillRect(0, 0, c.width, c.height);

  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, 'rgba(255,255,255,0.52)');
  grad.addColorStop(1, 'rgba(0,0,0,0.09)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#181c20';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);

  ctx.fillStyle = '#181c20';
  ctx.fillRect(102, 4, 6, c.height - 8);

  ctx.fillStyle = '#111417';
  ctx.font = 'bold 66px "Chakra Petch", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((plate.region || '01').padStart(2, '0').slice(0, 2), 54, 60);

  ctx.font = 'bold 62px "Chakra Petch", "Arial Narrow", sans-serif';
  ctx.fillText((plate.series || 'A 777 AA').toUpperCase().slice(0, 9), 274, 60);

  const fx = 442;
  const fy = 16;
  const fw = 52;
  const fh = 32;
  ctx.fillStyle = '#0099b5';
  ctx.fillRect(fx, fy, fw, fh * 0.31);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(fx, fy + fh * 0.31, fw, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx, fy + fh * 0.35, fw, fh * 0.29);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(fx, fy + fh * 0.64, fw, 2);
  ctx.fillStyle = '#1eb53a';
  ctx.fillRect(fx, fy + fh * 0.68, fw, fh * 0.32);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(fx, fy, fw, fh);

  ctx.fillStyle = '#0078a8';
  ctx.font = 'bold 34px "Chakra Petch", Arial, sans-serif';
  ctx.fillText('UZ', fx + fw / 2, 78);

  return finalizeTexture(c, anisotropy);
}

/** Floating crisp multiplayer nameplate sprite texture */
export function createNameplateTexture(name: string, carShort: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 112);
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(10, 16, 26, 0.82)';
  ctx.beginPath();
  ctx.roundRect(16, 12, 480, 88, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 38px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 18), 256, 46);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(carShort, 256, 80);

  return finalizeTexture(c, 4);
}

/** Live dynamic dashboard instrument cluster canvas drawer */
export interface LiveDashState {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  fuel: number; // 0..100
  gearLabel: string;
  leftSignal: boolean;
  rightSignal: boolean;
  headlights: boolean;
  odometerKm: number;
}

export function drawLiveDashboardCluster(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: LiveDashState
): void {
  ctx.fillStyle = '#090e14';
  ctx.fillRect(0, 0, w, h);

  // Brushed metallic outer frame
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  const drawGauge = (
    cx: number,
    cy: number,
    r: number,
    value: number,
    maxVal: number,
    step: number,
    label: string,
    redStart?: number,
    subFmt?: (v: number) => string
  ) => {
    const bg = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    bg.addColorStop(0, '#162230');
    bg.addColorStop(1, '#0b1118');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#526b85';
    ctx.stroke();

    const startA = Math.PI * 0.78;
    const endA = Math.PI * 2.22;
    const ticks = Math.floor(maxVal / step);
    for (let i = 0; i <= ticks; i++) {
      const t = i / ticks;
      const a = startA + (endA - startA) * t;
      const val = i * step;
      const isRed = redStart !== undefined && val >= redStart;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
      ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
      ctx.strokeStyle = isRed ? '#ef4444' : '#e2e8f0';
      ctx.lineWidth = i % 2 === 0 ? 3.2 : 1.6;
      ctx.stroke();

      if (subFmt && i % 2 === 0) {
        ctx.fillStyle = isRed ? '#f87171' : '#cbd5e1';
        ctx.font = 'bold 11px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(subFmt(val), cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24));
      }
    }

    // Live animated needle
    const ratio = Math.max(0, Math.min(1, value / Math.max(1, maxVal)));
    const na = startA + (endA - startA) * ratio;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
    ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
    ctx.strokeStyle = '#ff5722';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#93c5fd';
    ctx.font = 'bold 12px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + 32);
  };

  drawGauge(112, 92, 66, st.rpm, Math.max(7000, st.redlineRpm + 500), 1000, 'RPM', st.redlineRpm * 0.9, (v) => String(v / 1000));
  drawGauge(400, 92, 66, st.speedKmh, 240, 20, 'KM/H', undefined, (v) => String(v));

  // Center digital MID display
  ctx.fillStyle = '#061c26';
  ctx.fillRect(190, 24, 132, 114);
  ctx.strokeStyle = '#1f6482';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(190, 24, 132, 114);

  // Turn signal & headlight icons
  ctx.fillStyle = st.leftSignal ? '#22c55e' : '#1e293b';
  ctx.beginPath();
  ctx.moveTo(202, 42);
  ctx.lineTo(214, 34);
  ctx.lineTo(214, 50);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = st.rightSignal ? '#22c55e' : '#1e293b';
  ctx.beginPath();
  ctx.moveTo(310, 42);
  ctx.lineTo(298, 34);
  ctx.lineTo(298, 50);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = st.headlights ? '#38bdf8' : '#1e293b';
  ctx.beginPath();
  ctx.arc(256, 42, 6, 0, Math.PI * 2);
  ctx.fill();

  // Digital speed & gear
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 38px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.round(st.speedKmh)), 256, 78);

  ctx.fillStyle = st.gearLabel === 'R' ? '#f87171' : '#fbbf24';
  ctx.font = 'bold 20px "Chakra Petch", sans-serif';
  ctx.fillText(`GEAR ${st.gearLabel}`, 256, 108);

  // Fuel gauge bar + ODO
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(202, 124, 62, 7);
  ctx.fillStyle = st.fuel < 20 ? '#ef4444' : '#22c55e';
  ctx.fillRect(202, 124, 62 * Math.max(0, Math.min(1, st.fuel / 100)), 7);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${st.odometerKm.toFixed(1)}k`, 314, 129);
}

export function createDashboardClusterTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 168);
  drawLiveDashboardCluster(ctx, 512, 168, {
    speedKmh: 0,
    rpm: 800,
    redlineRpm: 6500,
    fuel: 86,
    gearLabel: '1',
    leftSignal: false,
    rightSignal: false,
    headlights: false,
    odometerKm: 0,
  });
  return finalizeTexture(c, anisotropy);
}

/** Chorsu Bazaar turquoise ceramic mosaic dome texture */
export function createChorsuDomeTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#0d8aa3';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const colW = 512 / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * colW;
    ctx.fillStyle = i % 2 === 0 ? '#0c9cb5' : '#087f96';
    ctx.fillRect(x, 0, colW, 512);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(x + 2, 0, 2, 512);
    ctx.fillStyle = 'rgba(0,30,50,0.22)';
    ctx.fillRect(x + colW - 3, 0, 3, 512);
  }

  for (const by of [64, 180, 310, 430]) {
    ctx.fillStyle = '#0d3d5e';
    ctx.fillRect(0, by, 512, 28);
    ctx.fillStyle = '#e8c170';
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x + 16, by + 3);
      ctx.lineTo(x + 28, by + 14);
      ctx.lineTo(x + 16, by + 25);
      ctx.lineTo(x + 4, by + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#26d0ce';
      ctx.beginPath();
      ctx.arc(x + 16, by + 14, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8c170';
    }
  }

  return finalizeTexture(c, anisotropy, 2, 1);
}

/** High-resolution realistic asphalt texture + bump map */
export function createAsphaltPBR(anisotropy = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);

  ctx.fillStyle = '#32373d';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Fine mineral aggregate speckle
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    const sz = Math.random() > 0.7 ? 2 : 1;
    ctx.fillRect(x, y, sz, sz);
    const bv = 90 + Math.floor(Math.random() * 90);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Realistic subtle tire track polish & tar seal lines
  ctx.fillStyle = 'rgba(18, 20, 24, 0.24)';
  ctx.fillRect(92, 0, 68, 512);
  ctx.fillRect(352, 0, 68, 512);
  ctx.strokeStyle = 'rgba(15, 17, 20, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();

  // Edge shoulder line dust tint
  ctx.fillStyle = 'rgba(185, 165, 132, 0.14)';
  ctx.fillRect(0, 0, 28, 512);
  ctx.fillRect(484, 0, 28, 512);

  return {
    map: finalizeTexture(c, anisotropy, 1, 1, true),
    bumpMap: finalizeTexture(b, anisotropy, 1, 1, false),
  };
}

/** Backwards-compatible wrapper */
export function createAsphaltTexture(anisotropy = 4): THREE.CanvasTexture {
  return createAsphaltPBR(anisotropy).map;
}

/** Realistic lush Uzbek grass / meadow texture */
export function createGrassTexture(anisotropy = 8): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#537b3b';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const l = Math.random() > 0.5 ? '#618f44' : '#446830';
    ctx.fillStyle = l;
    ctx.fillRect(x, y, 3, 6);
  }
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = 'rgba(176, 152, 92, 0.18)';
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy, 10, 10);
}

/** Desert sand texture with subtle wind ripples */
export function createDesertTexture(anisotropy = 8): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#ccb48a';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 8) {
    const a = 0.04 + Math.sin(y * 0.08) * 0.025;
    ctx.fillStyle = `rgba(110, 82, 46, ${Math.max(0.01, a)})`;
    ctx.fillRect(0, y, 512, 3);
  }
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,245,220,0.12)' : 'rgba(120,90,50,0.1)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  return finalizeTexture(c, anisotropy, 22, 16);
}

/** Sidewalk stone paving texture + bump */
export function createSidewalkTexture(anisotropy = 8): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#ccc3b4';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#928878';
  ctx.lineWidth = 4;
  const s = 64;
  for (let y = 0; y < 512; y += s) {
    for (let x = 0; x < 512; x += s) {
      const shade = 192 + Math.floor((Math.sin(x * 0.09 + y * 0.17) * 0.5 + 0.5) * 20);
      ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 19})`;
      ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
      ctx.strokeRect(x, y, s, s);
    }
  }
  return finalizeTexture(c, anisotropy, 6, 6);
}

/** Metal corrugated roof sheet texture for realistic Uzbek homes */
export function createRoofTileTexture(baseHex: string, anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, 0, 4, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 12, 0, 4, 256);
  }
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, 256, 2);
  }
  return finalizeTexture(c, anisotropy, 2, 2);
}

/** Carved Uzbek wooden courtyard gate texture */
export function createWoodGateTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5c381f';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#331d0f';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  ctx.fillStyle = '#331d0f';
  ctx.fillRect(124, 0, 8, 256);
  // Decorative carved panels
  for (const px of [24, 146]) {
    ctx.strokeStyle = '#8f6037';
    ctx.lineWidth = 5;
    ctx.strokeRect(px, 24, 86, 92);
    ctx.strokeRect(px, 138, 86, 92);
    ctx.fillStyle = '#d4a353';
    ctx.beginPath();
    ctx.arc(px + (px < 100 ? 74 : 12), 128, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy);
}

/** Apartment block facade texture */
export function createApartmentFacadeTexture(baseHex: string, anisotropy = 8): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 3;
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
  }

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * 64 + 10;
      const y = row * 64 + 14;
      if (col % 2 === 1) {
        ctx.fillStyle = 'rgba(18,26,34,0.58)';
        ctx.fillRect(x - 2, y - 2, 48, 38);
        ctx.fillStyle = '#e2e6ea';
        ctx.fillRect(x - 4, y + 20, 52, 20);
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.strokeRect(x - 4, y + 20, 52, 20);
      } else {
        ctx.fillStyle = (row + col * 3) % 5 === 0 ? '#5c84a3' : '#253747';
        ctx.fillRect(x + 4, y + 2, 36, 32);
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 4, y + 2, 36, 32);
        ctx.beginPath(); ctx.moveTo(x + 22, y + 2); ctx.lineTo(x + 22, y + 34); ctx.stroke();
      }
      if ((row * 7 + col * 11) % 6 === 0) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(x + 42, y + 26, 12, 8);
      }
    }
  }
  return finalizeTexture(c, anisotropy, 1, 1);
}

/** Modern glass office tower texture */
export function createGlassTowerTexture(tintHex: string, anisotropy = 8): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 32) {
    const skyReflect = Math.sin(y * 0.05) * 20;
    ctx.fillStyle = `rgba(190, 228, 255, ${0.18 + Math.max(0, skyReflect) * 0.01})`;
    ctx.fillRect(0, y + 3, 512, 26);
    ctx.fillStyle = 'rgba(12,22,34,0.68)';
    ctx.fillRect(0, y, 512, 3);
  }
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = 'rgba(18,28,42,0.5)';
    ctx.fillRect(x, 0, 3, 512);
  }
  return finalizeTexture(c, anisotropy, 1, 1);
}

/** Mahalla stucco wall with warm plaster grain & plinth */
export function createMahallaWallTexture(baseHex: string, anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.065)' : 'rgba(90,60,30,0.065)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 10, 5);
  }
  // Stone base plinth
  ctx.fillStyle = 'rgba(65,55,44,0.34)';
  ctx.fillRect(0, 424, 512, 88);
  ctx.strokeStyle = 'rgba(40,32,24,0.28)';
  ctx.lineWidth = 3;
  for (let x = 0; x < 512; x += 64) {
    ctx.strokeRect(x, 424, 64, 44);
    ctx.strokeRect(x + 32, 468, 64, 44);
  }
  return finalizeTexture(c, anisotropy, 2, 1);
}

/** Road sign texture */
export function createRoadSignTexture(lines: string[], bg: string, fg: string, anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 192);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 168);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (lines.length === 1) {
    ctx.font = 'bold 54px "Chakra Petch", sans-serif';
    ctx.fillText(lines[0], 256, 96);
  } else {
    ctx.font = 'bold 44px "Chakra Petch", sans-serif';
    lines.forEach((l, i) => ctx.fillText(l, 256, 64 + i * 62));
  }
  return finalizeTexture(c, anisotropy);
}

/** Speed limit sign */
export function createSpeedSignTexture(limit: string, anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 28;
  ctx.strokeStyle = '#dc2626';
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 112px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(limit, 128, 134);
  return finalizeTexture(c, anisotropy);
}

/** Gas station price totem texture */
export function createGasPriceBoardTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#073b5c';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#129855';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AYOQSH', 128, 52);
  ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('UZBEKNEFTEGAZ', 128, 80);

  const items = [['AI-80', '7 200'], ['AI-92', '10 500'], ['AI-95', '12 800'], ['METAN', '3 750']];
  items.forEach(([fuel, price], idx) => {
    const y = 148 + idx * 82;
    ctx.fillStyle = '#0d2230';
    ctx.fillRect(16, y - 28, 224, 62);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 28px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(fuel, 28, y + 12);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(price, 226, y + 12);
  });
  return finalizeTexture(c, anisotropy);
}

/** Uzbekistan flag texture */
export function createUzbekFlagTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#0099b5'; ctx.fillRect(0, 0, 512, 82);
  ctx.fillStyle = '#ce1126'; ctx.fillRect(0, 82, 512, 6);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 88, 512, 80);
  ctx.fillStyle = '#ce1126'; ctx.fillRect(0, 168, 512, 6);
  ctx.fillStyle = '#1eb53a'; ctx.fillRect(0, 174, 512, 82);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(64, 41, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0099b5'; ctx.beginPath(); ctx.arc(73, 41, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  const rows = [[136, 152, 168], [120, 136, 152, 168], [104, 120, 136, 152, 168]];
  rows.forEach((xs, r) => xs.forEach((x) => {
    ctx.beginPath(); ctx.arc(x, 22 + r * 18, 3.2, 0, Math.PI * 2); ctx.fill();
  }));
  return finalizeTexture(c, anisotropy);
}

/** Soft radial contact shadow beneath cars */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Garage bay checkered floor texture */
export function createGarageFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const s = 64;
  for (let y = 0; y < 512; y += s) {
    for (let x = 0; x < 512; x += s) {
      ctx.fillStyle = ((x / s) + (y / s)) % 2 === 0 ? '#272e36' : '#3a424d';
      ctx.fillRect(x, y, s, s);
    }
  }
  return finalizeTexture(c, anisotropy, 2, 2);
}

/** Plowed Uzbekistan cotton/wheat farmland row texture */
export function createFarmFieldTexture(isWheat: boolean, anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = isWheat ? '#c4a44d' : '#4a7031';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = isWheat ? '#a68737' : '#3a5724';
    ctx.fillRect(0, y, 256, 6);
    ctx.fillStyle = isWheat ? '#d9be6a' : '#659642';
    ctx.fillRect(0, y + 6, 256, 5);
  }
  return finalizeTexture(c, anisotropy, 2, 2);
}

/** Procedural spiderweb cracked windshield glass texture */
export function createCrackedWindshieldTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.clearRect(0, 0, c.width, c.height);

  const drawImpact = (ix: number, iy: number, rays: number, maxR: number) => {
    // Milky shattered center
    const glow = ctx.createRadialGradient(ix, iy, 2, ix, iy, maxR * 0.35);
    glow.addColorStop(0, 'rgba(240, 248, 255, 0.85)');
    glow.addColorStop(0.5, 'rgba(220, 236, 250, 0.42)');
    glow.addColorStop(1, 'rgba(220, 236, 250, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ix, iy, maxR * 0.38, 0, Math.PI * 2);
    ctx.fill();

    // Radial fracture lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    const angles: number[] = [];
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (Math.sin(i * 4.3 + ix) * 0.16);
      angles.push(a);
      const rLen = maxR * (0.62 + Math.abs(Math.cos(i * 3.1)) * 0.42);
      ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.4;
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      let cx = ix;
      let cy = iy;
      const segs = 4;
      for (let s = 1; s <= segs; s++) {
        const d = (rLen * s) / segs;
        const jit = (s < segs ? Math.sin(i * 7 + s * 3) * 9 : 0);
        cx = ix + Math.cos(a) * d - Math.sin(a) * jit;
        cy = iy + Math.sin(a) * d + Math.cos(a) * jit;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Concentric spiderweb rings
    ctx.strokeStyle = 'rgba(230, 244, 255, 0.72)';
    ctx.lineWidth = 1.25;
    for (const ringR of [maxR * 0.16, maxR * 0.32, maxR * 0.5]) {
      ctx.beginPath();
      angles.forEach((a, idx) => {
        const rr = ringR * (0.85 + Math.abs(Math.sin(idx * 2.7)) * 0.25);
        const px = ix + Math.cos(a) * rr;
        const py = iy + Math.sin(a) * rr;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.stroke();
    }
  };

  drawImpact(195, 138, 16, 118);
  drawImpact(348, 112, 11, 78);

  return finalizeTexture(c, anisotropy);
}

/** Procedural dark scrape, dent & metallic scratch overlay decal */
export function createScratchDecalTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.clearRect(0, 0, c.width, c.height);

  // Subtle dark bruised dent shadow
  const dent = ctx.createRadialGradient(128, 64, 10, 128, 64, 96);
  dent.addColorStop(0, 'rgba(22, 24, 28, 0.58)');
  dent.addColorStop(0.6, 'rgba(38, 40, 46, 0.28)');
  dent.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = dent;
  ctx.fillRect(0, 0, 256, 128);

  // Bare-metal scrape streaks
  for (let i = 0; i < 24; i++) {
    const y = 26 + ((i * 31) % 76);
    const x1 = 18 + ((i * 19) % 85);
    const len = 40 + ((i * 43) % 110);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(220, 226, 232, 0.72)' : 'rgba(28, 30, 34, 0.78)';
    ctx.lineWidth = i % 4 === 0 ? 3.0 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x1 + len, y + Math.sin(i * 1.9) * 8);
    ctx.stroke();
  }

  return finalizeTexture(c, anisotropy);
}

