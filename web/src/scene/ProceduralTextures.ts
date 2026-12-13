import * as THREE from "three";

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface SealTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export interface SanctumTextureLibrary {
  irokoWood: PbrTextureSet;
  hammeredBronze: PbrTextureSet;
  yorubaBandBump: THREE.CanvasTexture;
  obsidianSeal: SealTextureSet;
  sanctuaryStone: PbrTextureSet;
  contactShadow: THREE.CanvasTexture;
  irokoTablePhoto: THREE.Texture;
  asoOkeCloth: THREE.Texture;
  beninMask: THREE.Texture;
  terracottaWall: THREE.Texture;
  wetBasalt: THREE.Texture;
  beninBronzePhoto: THREE.Texture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable");
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createSanctumTextures(maxAnisotropy: number): SanctumTextureLibrary {
  const anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  const tracked: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    tracked.push(t);
    return t;
  };
  const loader = new THREE.TextureLoader();
  const loadPhoto = (
    url: string,
    wrap: THREE.Wrapping,
    repeatX = 1,
    repeatY = 1,
  ): THREE.Texture => {
    const tex = loader.load(url);
    tex.wrapS = wrap;
    tex.wrapT = wrap;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return track(tex);
  };

  // 1. Aged Iroko Wood (1024x1024)
  const irokoWood = (() => {
    const size = 512;
    const [colC, colX] = makeCanvas(size, size);
    const [bmpC, bmpX] = makeCanvas(size, size);
    const [rghC, rghX] = makeCanvas(size, size);
    const rand = seededRand(4109);

    colX.fillStyle = "#1A0E09";
    colX.fillRect(0, 0, size, size);
    bmpX.fillStyle = "#808080";
    bmpX.fillRect(0, 0, size, size);
    rghX.fillStyle = "#989898";
    rghX.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.045) * 6 + Math.cos(y * 0.13) * 2.5;
      const shade = 0.62 + rand() * 0.45;
      const r = Math.min(255, Math.floor(34 * shade));
      const g = Math.min(255, Math.floor(17 * shade));
      const b = Math.min(255, Math.floor(10 * shade));
      colX.strokeStyle = `rgb(${r},${g},${b})`;
      colX.lineWidth = 1.2 + rand() * 1.4;
      colX.beginPath();
      colX.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) {
        colX.lineTo(x, y + Math.sin(x * 0.02 + wave) * 2.2);
      }
      colX.stroke();

      const bVal = Math.floor(110 + rand() * 50);
      bmpX.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
      bmpX.lineWidth = 1.1;
      bmpX.beginPath();
      bmpX.moveTo(0, y);
      bmpX.lineTo(size, y + Math.sin(wave) * 1.5);
      bmpX.stroke();

      const rVal = Math.floor(105 + rand() * 65);
      rghX.strokeStyle = `rgb(${rVal},${rVal},${rVal})`;
      rghX.lineWidth = 1.3;
      rghX.beginPath();
      rghX.moveTo(0, y);
      rghX.lineTo(size, y);
      rghX.stroke();
    }

    // Subtle dark knots & radial oiled polish toward table center
    for (let k = 0; k < 5; k++) {
      const kx = rand() * size;
      const ky = rand() * size;
      const rad = 14 + rand() * 22;
      const grad = colX.createRadialGradient(kx, ky, 2, kx, ky, rad);
      grad.addColorStop(0, "rgba(18, 10, 6, 0.7)");
      grad.addColorStop(1, "rgba(42, 26, 18, 0)");
      colX.fillStyle = grad;
      colX.beginPath();
      colX.ellipse(kx, ky, rad * 1.8, rad * 0.7, 0, 0, Math.PI * 2);
      colX.fill();
    }

    return {
      map: track(finalizeTexture(colC, true, anisotropy, 2, 2)),
      bumpMap: track(finalizeTexture(bmpC, false, anisotropy, 2, 2)),
      roughnessMap: track(finalizeTexture(rghC, false, anisotropy, 2, 2)),
    };
  })();

  // 2. Hammered Bronze (512x512)
  const hammeredBronze = (() => {
    const size = 512;
    const [colC, colX] = makeCanvas(size, size);
    const [bmpC, bmpX] = makeCanvas(size, size);
    const [rghC, rghX] = makeCanvas(size, size);
    const rand = seededRand(8821);

    colX.fillStyle = "#C48F3B";
    colX.fillRect(0, 0, size, size);
    bmpX.fillStyle = "#909090";
    bmpX.fillRect(0, 0, size, size);
    rghX.fillStyle = "#484848";
    rghX.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 6 + rand() * 14;

      const cGrad = colX.createRadialGradient(cx, cy, 1, cx, cy, r);
      const warm = rand() > 0.45 ? "rgba(228, 178, 86, 0.28)" : "rgba(74, 48, 18, 0.34)";
      cGrad.addColorStop(0, warm);
      cGrad.addColorStop(1, "rgba(196, 143, 59, 0)");
      colX.fillStyle = cGrad;
      colX.beginPath();
      colX.arc(cx, cy, r, 0, Math.PI * 2);
      colX.fill();

      const bGrad = bmpX.createRadialGradient(cx, cy, 0, cx, cy, r);
      bGrad.addColorStop(0, "rgba(65, 65, 65, 0.55)");
      bGrad.addColorStop(0.85, "rgba(195, 195, 195, 0.35)");
      bGrad.addColorStop(1, "rgba(144, 144, 144, 0)");
      bmpX.fillStyle = bGrad;
      bmpX.beginPath();
      bmpX.arc(cx, cy, r, 0, Math.PI * 2);
      bmpX.fill();

      const rGrad = rghX.createRadialGradient(cx, cy, 0, cx, cy, r);
      rGrad.addColorStop(0, "rgba(120, 120, 120, 0.3)");
      rGrad.addColorStop(1, "rgba(70, 70, 70, 0)");
      rghX.fillStyle = rGrad;
      rghX.beginPath();
      rghX.arc(cx, cy, r, 0, Math.PI * 2);
      rghX.fill();
    }

    return {
      map: track(finalizeTexture(colC, true, anisotropy, 2, 2)),
      bumpMap: track(finalizeTexture(bmpC, false, anisotropy, 2, 2)),
      roughnessMap: track(finalizeTexture(rghC, false, anisotropy, 2, 2)),
    };
  })();

  // 3. Yoruba-Inspired Geometric Motif Band (512x128)
  const yorubaBandBump = (() => {
    const w = 512;
    const h = 128;
    const [c, ctx] = makeCanvas(w, h);
    ctx.fillStyle = "#606060";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#EAEAEA";
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 10, w, h - 20);

    const step = 64;
    for (let x = 0; x < w; x += step) {
      const mx = x + step / 2;
      const my = h / 2;
      ctx.beginPath();
      ctx.moveTo(mx, 18);
      ctx.lineTo(x + step - 8, my);
      ctx.lineTo(mx, h - 18);
      ctx.lineTo(x + 8, my);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = "#D8D8D8";
      ctx.beginPath();
      ctx.arc(mx, my, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, false, anisotropy, 4, 1));
  })();

  // 4. Obsidian Wax Seal Lid + Glowing Cipher Ring (512x512)
  const obsidianSeal = (() => {
    const size = 512;
    const [colC, colX] = makeCanvas(size, size);
    const [bmpC, bmpX] = makeCanvas(size, size);
    const [emiC, emiX] = makeCanvas(size, size);
    const rand = seededRand(9012);

    colX.fillStyle = "#0B090C";
    colX.fillRect(0, 0, size, size);
    bmpX.fillStyle = "#808080";
    bmpX.fillRect(0, 0, size, size);
    emiX.fillStyle = "#000000";
    emiX.fillRect(0, 0, size, size);

    // Subtle volcanic sheen speckles
    for (let i = 0; i < 900; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = Math.floor(10 + rand() * 14);
      colX.fillStyle = `rgb(${v},${v - 2},${v + 1})`;
      colX.fillRect(x, y, 2, 2);

      const bv = Math.floor(100 + rand() * 55);
      bmpX.fillStyle = `rgb(${bv},${bv},${bv})`;
      bmpX.fillRect(x, y, 3, 3);
    }

    const cx = size / 2;
    const cy = size / 2;

    // Outer cryptographic perimeter ring
    emiX.strokeStyle = "#A3722E";
    emiX.lineWidth = 3;
    emiX.beginPath();
    emiX.arc(cx, cy, 178, 0, Math.PI * 2);
    emiX.stroke();

    // Authentic Odù Ifá divination stroke pairs (| || |) etched into the wax seal
    const drawOduCol = (xPos: number, doubleFlags: [boolean, boolean, boolean, boolean]) => {
      for (let row = 0; row < 4; row++) {
        const y0 = cy - 66 + row * 36;
        const y1 = y0 + 24;
        const isDouble = doubleFlags[row];
        const offsets = isDouble ? [-7, 7] : [0];
        for (const dx of offsets) {
          emiX.strokeStyle = "#F5B849";
          emiX.lineWidth = 5;
          emiX.lineCap = "round";
          emiX.beginPath();
          emiX.moveTo(xPos + dx, y0);
          emiX.lineTo(xPos + dx, y1);
          emiX.stroke();

          bmpX.strokeStyle = "#222222";
          bmpX.lineWidth = 6;
          bmpX.lineCap = "round";
          bmpX.beginPath();
          bmpX.moveTo(xPos + dx, y0);
          bmpX.lineTo(xPos + dx, y1);
          bmpX.stroke();
        }
      }
    };
    drawOduCol(cx - 26, [false, true, false, false]);
    drawOduCol(cx + 26, [true, false, true, false]);

    return {
      map: track(finalizeTexture(colC, true, anisotropy, 1, 1)),
      bumpMap: track(finalizeTexture(bmpC, false, anisotropy, 1, 1)),
      emissiveMap: track(finalizeTexture(emiC, true, anisotropy, 1, 1)),
    };
  })();

  // 5. Sanctuary Stone Floor (512x512)
  const sanctuaryStone = (() => {
    const size = 512;
    const [colC, colX] = makeCanvas(size, size);
    const [bmpC, bmpX] = makeCanvas(size, size);
    const [rghC, rghX] = makeCanvas(size, size);
    const rand = seededRand(3377);

    colX.fillStyle = "#121014";
    colX.fillRect(0, 0, size, size);
    bmpX.fillStyle = "#808080";
    bmpX.fillRect(0, 0, size, size);
    rghX.fillStyle = "#C8C8C8";
    rghX.fillRect(0, 0, size, size);

    for (let i = 0; i < 1400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 2 + rand() * 8;
      const v = Math.floor(14 + rand() * 14);
      colX.fillStyle = `rgba(${v},${v - 1},${v + 3},0.35)`;
      colX.beginPath();
      colX.arc(x, y, r, 0, Math.PI * 2);
      colX.fill();

      const b = Math.floor(90 + rand() * 70);
      bmpX.fillStyle = `rgba(${b},${b},${b},0.3)`;
      bmpX.beginPath();
      bmpX.arc(x, y, r, 0, Math.PI * 2);
      bmpX.fill();
    }

    return {
      map: track(finalizeTexture(colC, true, anisotropy, 4, 4)),
      bumpMap: track(finalizeTexture(bmpC, false, anisotropy, 4, 4)),
      roughnessMap: track(finalizeTexture(rghC, false, anisotropy, 4, 4)),
    };
  })();

  // 6. Soft Radial Contact Shadow Texture (128x128)
  const contactShadow = (() => {
    const size = 128;
    const [c, ctx] = makeCanvas(size, size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.72)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.34)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return track(finalizeTexture(c, true, 1, 1, 1));
  })();

  // 7. Photorealistic Generated PBR Textures
  const irokoTablePhoto = loadPhoto("./textures/iroko_table.jpg", THREE.ClampToEdgeWrapping, 1, 1);
  const asoOkeCloth = loadPhoto("./textures/aso_oke_cloth.jpg", THREE.RepeatWrapping, 1, 2.2);
  const beninMask = loadPhoto("./textures/benin_mask.jpg", THREE.ClampToEdgeWrapping, 1, 1);
  const terracottaWall = loadPhoto("./textures/terracotta_wall.jpg", THREE.RepeatWrapping, 2.5, 1.5);
  const wetBasalt = loadPhoto("./textures/wet_basalt.jpg", THREE.RepeatWrapping, 2, 2);
  const beninBronzePhoto = loadPhoto("./textures/benin_bronze.jpg", THREE.RepeatWrapping, 1.5, 1.5);

  return {
    irokoWood,
    hammeredBronze,
    yorubaBandBump,
    obsidianSeal,
    sanctuaryStone,
    contactShadow,
    irokoTablePhoto,
    asoOkeCloth,
    beninMask,
    terracottaWall,
    wetBasalt,
    beninBronzePhoto,
    dispose: () => {
      for (const tex of tracked) tex.dispose();
    },
  };
}
