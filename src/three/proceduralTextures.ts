import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createCeramicTileTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#edeae1';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle ceramic tile tonal variation across 2x2 tiles in the texture repeat
  const shades = ['#f0ede4', '#eae7de', '#eeebe2', '#ece9e0'];
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      ctx.fillStyle = shades[(gx + gy * 2) % shades.length];
      ctx.fillRect(gx * 256 + 3, gy * 256 + 3, 250, 250);

      // Faint mineral speckle
      ctx.fillStyle = 'rgba(180, 174, 162, 0.08)';
      for (let i = 0; i < 45; i++) {
        const px = gx * 256 + ((i * 73 + gx * 41) % 246) + 5;
        const py = gy * 256 + ((i * 137 + gy * 67) % 246) + 5;
        ctx.fillRect(px, py, 3, 2);
      }
    }
  }

  // Grout lines (60x60cm tiles)
  ctx.strokeStyle = '#c5c1b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 512, 512);
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7.5, 7); // 15 x 14 tiles of 60x60cm on 9m x 8.4m floor
  tex.anisotropy = maxAniso;
  return tex;
}

export function createWalnutWoodTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#4e2f24';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 140; i++) {
    const x = (i * 3.7) % 512;
    const alpha = 0.08 + ((i * 17) % 10) * 0.012;
    ctx.fillStyle = i % 2 === 0 ? `rgba(32, 16, 11, ${alpha})` : `rgba(110, 68, 48, ${alpha * 0.8})`;
    ctx.fillRect(x, 0, 2 + (i % 5), 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createWallPlasterTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dce6f2';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(148,163,184,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createProjectorScreenTexture(maxAniso: number) {
  const [canvas, ctx] = makeCanvas(1024, 768);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const update = (isOn: boolean, temp: number, lux: number) => {
    if (!isOn) {
      ctx.fillStyle = '#e8ecee';
      ctx.fillRect(0, 0, 1024, 768);
      // Subtle matte fabric sheen
      const grad = ctx.createLinearGradient(0, 0, 0, 768);
      grad.addColorStop(0, 'rgba(0,0,0,0.04)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.03)');
      grad.addColorStop(1, 'rgba(0,0,0,0.05)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 768);
    } else {
      // Crisp classroom projection matching Photo 5 aesthetic + live telemetry slide
      const bg = ctx.createLinearGradient(0, 0, 1024, 768);
      bg.addColorStop(0, '#c8d6df');
      bg.addColorStop(0.5, '#dde7ee');
      bg.addColorStop(1, '#bccbd6');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 768);

      // Subtle grid
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 64; x < 1024; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 768);
        ctx.stroke();
      }

      // Header
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SMART CLASSROOM — RUANG 01', 512, 230);

      ctx.fillStyle = '#0284c7';
      ctx.font = 'bold 58px sans-serif';
      ctx.fillText('DIGITAL TWIN & IOT', 512, 315);

      // Telemetry box on slide
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(212, 380, 600, 160);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(`SUHU: ${temp.toFixed(1)} °C   |   CAHAYA: ${Math.round(lux)} Lux`, 512, 452);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '24px sans-serif';
      ctx.fillText('ESP32 + MQTT WSS · AC DAIKIN & 9 LAMP RELAY', 512, 505);

      ctx.fillStyle = '#334155';
      ctx.font = '22px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('Sumber : HDMI (Acer X118H)', 54, 675);
      ctx.fillText('Status : Proyeksi Aktif', 54, 712);
    }
    tex.needsUpdate = true;
  };

  update(true, 24.4, 465);
  return { texture: tex, update };
}

export function createAcDisplayTexture(maxAniso: number) {
  const [canvas, ctx] = makeCanvas(256, 96);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const update = (power: 'ON' | 'OFF', temp: number, mode: string) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 96);

    // Status LED dot
    ctx.fillStyle = power === 'ON' ? '#38bdf8' : '#334155';
    ctx.beginPath();
    ctx.arc(34, 48, 10, 0, Math.PI * 2);
    ctx.fill();

    if (power === 'ON') {
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 46px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${temp}°C`, 236, 58);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(mode, 236, 82);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 32px monospace';
      ctx.textAlign = 'right';
      ctx.fillText('OFF', 236, 58);
    }
    tex.needsUpdate = true;
  };

  update('ON', 22, 'COOL');
  return { texture: tex, update };
}

export function createNoticeTextures(maxAniso: number) {
  // Certificate frame
  const [c1, ctx1] = makeCanvas(256, 340);
  ctx1.fillStyle = '#fdfbf7';
  ctx1.fillRect(0, 0, 256, 340);
  ctx1.strokeStyle = '#92400e';
  ctx1.lineWidth = 10;
  ctx1.strokeRect(12, 12, 232, 316);
  ctx1.fillStyle = '#1e293b';
  ctx1.font = 'bold 18px serif';
  ctx1.textAlign = 'center';
  ctx1.fillText('PIAGAM STANDAR', 128, 74);
  ctx1.fillText('RUANG KULIAH', 128, 98);
  ctx1.fillStyle = '#64748b';
  for (let y = 140; y < 270; y += 18) {
    ctx1.fillRect(46, y, 164, 5);
  }
  const certTex = new THREE.CanvasTexture(c1);
  certTex.colorSpace = THREE.SRGBColorSpace;
  certTex.anisotropy = maxAniso;

  // Notice board with flyers
  const [c2, ctx2] = makeCanvas(320, 240);
  ctx2.fillStyle = '#f1f5f9';
  ctx2.fillRect(0, 0, 320, 240);
  ctx2.fillStyle = '#ffffff';
  ctx2.fillRect(18, 22, 125, 175);
  ctx2.fillStyle = '#0284c7';
  ctx2.fillRect(28, 34, 105, 22);
  ctx2.fillStyle = '#475569';
  for (let y = 72; y < 180; y += 16) {
    ctx2.fillRect(28, y, 100, 5);
  }
  ctx2.save();
  ctx2.translate(215, 115);
  ctx2.rotate(-0.18);
  ctx2.fillStyle = '#ffffff';
  ctx2.fillRect(-52, -70, 104, 140);
  ctx2.fillStyle = '#1d4ed8';
  ctx2.fillRect(-42, -56, 84, 24);
  ctx2.restore();

  const boardTex = new THREE.CanvasTexture(c2);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = maxAniso;

  return { certTex, boardTex };
}

export function createCourtyardBackdropTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  // Warm sunlit courtyard & blue columns visible outside window (Photo 3)
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#bae6fd');
  sky.addColorStop(0.45, '#e0f2fe');
  sky.addColorStop(1, '#f5f0e6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 256);

  // Opposite building facade with blue columns
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 70, 512, 140);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(50, 40, 32, 190);
  ctx.fillRect(220, 40, 32, 190);
  ctx.fillRect(395, 40, 32, 190);
  // Subtle greenery & windows across courtyard
  ctx.fillStyle = '#475569';
  ctx.fillRect(105, 105, 90, 55);
  ctx.fillRect(275, 105, 90, 55);
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(150, 210, 28, 0, Math.PI * 2);
  ctx.arc(320, 212, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createHeatmapCanvasTexture() {
  const [canvas, ctx] = makeCanvas(256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const update = (
    roomTemp: number,
    outdoorTemp: number,
    ac1On: boolean,
    ac1Temp: number,
    ac2On: boolean,
    ac2Temp: number,
  ) => {
    // Map temp (16°C..36°C) to color
    const tempToHue = (t: number) => {
      const clamped = Math.max(16, Math.min(36, t));
      const norm = (clamped - 16) / 20; // 0 = 16°C (blue), 1 = 36°C (red)
      return 215 - norm * 215; // 215 blue -> 120 green -> 45 yellow -> 0 red
    };

    const baseHue = tempToHue(roomTemp);
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = `hsla(${baseHue}, 85%, 52%, 0.45)`;
    ctx.fillRect(0, 0, 256, 256);

    // Outdoor window warmth along left & right edges
    const edgeHue = tempToHue((roomTemp + outdoorTemp) * 0.55);
    const leftGrad = ctx.createLinearGradient(0, 0, 64, 0);
    leftGrad.addColorStop(0, `hsla(${edgeHue}, 90%, 54%, 0.45)`);
    leftGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, 64, 256);

    const rightGrad = ctx.createLinearGradient(256, 0, 192, 0);
    rightGrad.addColorStop(0, `hsla(${edgeHue}, 90%, 54%, 0.4)`);
    rightGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(192, 0, 64, 256);

    // Cool plumes from AC 1 (right-front: x ~ 225, y ~ 72) and AC 2 (right-back: x ~ 225, y ~ 184)
    const drawCoolPlume = (cx: number, cy: number, targetTemp: number) => {
      const coolHue = tempToHue(targetTemp);
      const rad = ctx.createRadialGradient(cx, cy, 8, cx - 70, cy, 130);
      rad.addColorStop(0, `hsla(${coolHue}, 95%, 55%, 0.78)`);
      rad.addColorStop(0.55, `hsla(${coolHue}, 88%, 55%, 0.35)`);
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, 256, 256);
    };

    if (ac1On) drawCoolPlume(238, 72, ac1Temp);
    if (ac2On) drawCoolPlume(238, 184, ac2Temp);

    tex.needsUpdate = true;
  };

  return { texture: tex, update };
}

export function createDeskWoodTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#e5d5bc';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 160; i++) {
    const y = (i * 3.2) % 512;
    const alpha = 0.04 + ((i * 13) % 8) * 0.008;
    ctx.fillStyle =
      i % 2 === 0
        ? `rgba(166, 136, 98, ${alpha})`
        : `rgba(255, 248, 236, ${alpha})`;
    ctx.fillRect(0, y, 512, 1.5 + (i % 3));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createDaikinLogoTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);

  // Small blue Daikin triangle icon
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.moveTo(18, 44);
  ctx.lineTo(36, 20);
  ctx.lineTo(44, 44);
  ctx.closePath();
  ctx.fill();

  // Crisp DAIKIN wordmark
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DAIKIN', 56, 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createAcerTopTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 384);
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, 512, 384);

  // Subtle matte chassis panel seam
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 180);
  ctx.lineTo(512, 180);
  ctx.stroke();

  // Focus wheel recess slot near front
  ctx.fillStyle = '#0f1014';
  ctx.fillRect(210, 42, 92, 42);
  ctx.fillStyle = '#64748b';
  for (let x = 222; x <= 290; x += 8) {
    ctx.fillRect(x, 48, 4, 30);
  }

  // Silver 'acer' logo on top-left
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('acer', 56, 130);

  // 3x3 tactile keypad grid on rear-right
  ctx.fillStyle = '#272a33';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(300, 215, 136, 110);
  ctx.strokeRect(300, 215, 136, 110);

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = r === 1 && c === 1 ? '#38bdf8' : '#475569';
      ctx.fillRect(318 + c * 38, 232 + r * 30, 24, 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBackWallSymbolsTextures(maxAniso: number) {
  const loadCroppedRefTexture = (
    src: string,
    crop: { sx: number; sy: number; sw: number; sh: number },
    w: number,
    h: number,
    fallbackDraw: (ctx: CanvasRenderingContext2D) => void,
    postDraw?: (ctx: CanvasRenderingContext2D) => void,
  ): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(w, h);
    fallbackDraw(ctx);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;

    const img = new Image();
    img.onload = () => {
      const ix = img.naturalWidth * crop.sx;
      const iy = img.naturalHeight * crop.sy;
      const iw = img.naturalWidth * crop.sw;
      const ih = img.naturalHeight * crop.sh;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, ix, iy, iw, ih, 0, 0, w, h);
      if (postDraw) postDraw(ctx);
      tex.needsUpdate = true;
    };
    img.src = src;

    return tex;
  };

  // Fallback minimalist renders while local image decodes (<5ms)
  const fallbackFill = (bg: string, label: string) => (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, ctx.canvas.width / 2, ctx.canvas.height / 2);
  };

  // 1. Presiden RI (Prabowo Subianto) — cropped cleanly to the inner frame
  const presidentTex = loadCroppedRefTexture(
    '/assets/aistudio/images__4__dda9a3d7.jpg',
    { sx: 0.165, sy: 0.015, sw: 0.66, sh: 0.95 },
    512,
    660,
    fallbackFill('#334155', 'PRESIDEN RI'),
  );

  // 2. Garuda Pancasila — cropped to the ornate gold frame + dark backdrop, covering faint bottom-right watermark corner
  const garudaTex = loadCroppedRefTexture(
    '/assets/aistudio/id-11134207-7rasj-m1m9xkunruep5f_ff47f37b.jpg',
    { sx: 0.262, sy: 0.207, sw: 0.46, sh: 0.62 },
    512,
    640,
    fallbackFill('#090b10', 'GARUDA PANCASILA'),
    (ctx) => {
      // Mask out subtle watermark artifact in bottom-right black background corner inside the gold frame
      ctx.fillStyle = '#040507';
      ctx.fillRect(365, 445, 92, 132);
    },
  );

  // 3. Wakil Presiden RI (Gibran Rakabuming Raka) — cropped cleanly to light-oak frame & portrait
  const vicePresidentTex = loadCroppedRefTexture(
    '/assets/aistudio/a91ec184-3841-46f1-bf68-e2d2470535f8.jpg_f846377b.jpg',
    { sx: 0.265, sy: 0.148, sw: 0.464, sh: 0.696 },
    512,
    660,
    fallbackFill('#475569', 'WAKIL PRESIDEN RI'),
  );

  return {
    presidentTex,
    garudaTex,
    vicePresidentTex,
  };
}

export function createDbrTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 340);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 340);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 332);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KEMENTERIAN PERHUBUNGAN', 128, 22);
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('DAFTAR BARANG RUANGAN (DBR)', 128, 38);

  // Blue table header matching photo
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(16, 52, 224, 18);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 52, 224, 130);
  for (let y = 70; y < 182; y += 18) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(240, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#334155';
  ctx.font = '9px sans-serif';
  ctx.fillText('TNU XV · POLTEKBANG MAKASSAR', 128, 210);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}



