import * as THREE from "three";
import { createSobelDerivedTextures } from "../util/normalFromHeight";

export interface SanctumTextureLibrary {
  basaltAlbedo: THREE.Texture;
  basaltNormal: THREE.CanvasTexture;
  basaltRoughness: THREE.CanvasTexture;
  goldAlbedo: THREE.Texture;
  goldNormal: THREE.CanvasTexture;
  bronzeAlbedo: THREE.Texture;
  bronzeNormal: THREE.CanvasTexture;
  terracottaAlbedo: THREE.Texture;
  maskAlbedo: THREE.CanvasTexture;
  maskNormal: THREE.CanvasTexture;
  asoOkeCloth: THREE.Texture;
  oduAtlas: THREE.CanvasTexture;
  skyEquirect: THREE.CanvasTexture;
  haloRing: THREE.CanvasTexture;
  rainStreak: THREE.CanvasTexture;
  spark: THREE.CanvasTexture;
  steamPuff: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable");
  return [c, ctx];
}

function finalizeCanvas(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSanctumTextures(maxAnisotropy: number): SanctumTextureLibrary {
  const anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  const tracked: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    tracked.push(t);
    return t;
  };
  const loader = new THREE.TextureLoader();

  const loadAlbedo = (url: string, wrap: THREE.Wrapping, rx = 1, ry = 1): THREE.Texture => {
    const t = loader.load(url);
    t.wrapS = wrap;
    t.wrapT = wrap;
    t.repeat.set(rx, ry);
    t.anisotropy = anisotropy;
    t.colorSpace = THREE.SRGBColorSpace;
    return track(t);
  };

  // 1. Photorealistic PBR Albedos + Sobel Normal / Wet Roughness Maps
  const basaltAlbedo = loadAlbedo("./assets/basalt_albedo.jpg", THREE.RepeatWrapping, 6, 6);
  const basaltDerived = createSobelDerivedTextures("./assets/basalt_albedo.jpg", anisotropy, 6, 6, 2.8, true);
  track(basaltDerived.normalMap);
  track(basaltDerived.roughnessMap);

  const goldAlbedo = loadAlbedo("./assets/gold_hammered_albedo.jpg", THREE.RepeatWrapping, 2, 2);
  const goldDerived = createSobelDerivedTextures("./assets/gold_hammered_albedo.jpg", anisotropy, 2, 2, 1.9, false);
  track(goldDerived.normalMap);
  track(goldDerived.roughnessMap);

  const bronzeAlbedo = loadAlbedo("./assets/bronze_albedo.jpg", THREE.RepeatWrapping, 2, 2);
  const bronzeDerived = createSobelDerivedTextures("./assets/bronze_albedo.jpg", anisotropy, 2, 2, 2.4, false);
  track(bronzeDerived.normalMap);
  track(bronzeDerived.roughnessMap);

  const terracottaAlbedo = loadAlbedo("./assets/terracotta_albedo.jpg", THREE.RepeatWrapping, 2, 2);

  // Allocate full 1024x1024 canvas upfront so WebGL2 texStorage2D uploads the keyed Ife bronze head cleanly!
  const maskAlbedo = (() => {
    const sz = 1024;
    const [mc, mCtx] = makeCanvas(sz, sz);
    mCtx.clearRect(0, 0, sz, sz);
    const tex = finalizeCanvas(mc, true, anisotropy, THREE.ClampToEdgeWrapping);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      mCtx.clearRect(0, 0, sz, sz);
      mCtx.drawImage(img, 0, 0, sz, sz);
      const id = mCtx.getImageData(0, 0, sz, sz);
      const d = id.data;
      const half = sz * 0.5;
      for (let py = 0; py < sz; py++) {
        for (let px = 0; px < sz; px++) {
          const idx = (py * sz + px) * 4;
          // Keep interior face pixels (eye sockets, nostrils, scarification shadows) 100% opaque!
          const nx = (px - half) / (sz * 0.25);
          const ny = (py - half) / (sz * 0.36);
          if (nx * nx + ny * ny < 0.82) {
            d[idx + 3] = 255;
            continue;
          }
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const maxC = Math.max(r, g, b);
          const lum = r * 0.299 + g * 0.587 + b * 0.114;
          const score = Math.max(lum, maxC * 0.85);
          if (score < 16) {
            d[idx + 3] = 0;
          } else if (score < 40) {
            d[idx + 3] = Math.round(((score - 16) / 24) * 255);
          } else {
            d[idx + 3] = 255;
          }
        }
      }
      mCtx.putImageData(id, 0, 0);
      tex.needsUpdate = true;
    };
    img.src = "./assets/mask_albedo.jpg";
    return track(tex);
  })();

  const maskDerived = createSobelDerivedTextures("./assets/mask_albedo.jpg", anisotropy, 1, 1, 2.2, false);
  maskDerived.normalMap.wrapS = THREE.ClampToEdgeWrapping;
  maskDerived.normalMap.wrapT = THREE.ClampToEdgeWrapping;
  track(maskDerived.normalMap);
  track(maskDerived.roughnessMap);

  const asoOkeCloth = loadAlbedo("./assets/aso_oke_cloth.jpg", THREE.RepeatWrapping, 2, 1);

  // 2. 4x4 Odù Ifá Cipher Glyph Atlas (1024x1024, pure white glyphs on black for shader tinting)
  const oduAtlas = (() => {
    const size = 1024;
    const cell = size / 4;
    const [c, ctx] = makeCanvas(size, size);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "#FFFFFF";
    ctx.fillStyle = "#FFFFFF";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let idx = 0; idx < 16; idx++) {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const cx = col * cell + cell * 0.5;
      const cy = row * cell + cell * 0.5;

      // Each of the 16 principal Odù Ifá patterns encoded as 4 rows of single (I) or double (II) strokes
      const drawHalf = (xOff: number, bits: number) => {
        for (let r = 0; r < 4; r++) {
          const y0 = cy - 72 + r * 44;
          const y1 = y0 + 26;
          const isDouble = ((bits >> r) & 1) === 1;
          ctx.lineWidth = 10;
          if (isDouble) {
            ctx.beginPath();
            ctx.moveTo(cx + xOff - 12, y0);
            ctx.lineTo(cx + xOff - 12, y1);
            ctx.moveTo(cx + xOff + 12, y0);
            ctx.lineTo(cx + xOff + 12, y1);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(cx + xOff, y0);
            ctx.lineTo(cx + xOff, y1);
            ctx.stroke();
          }
        }
      };

      drawHalf(-38, idx);
      drawHalf(38, (idx * 5 + 3) & 15);

      // Subtle Yoruba carved diamond accent framing each cell
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 102);
      ctx.lineTo(cx + 96, cy);
      ctx.lineTo(cx, cy + 102);
      ctx.lineTo(cx - 96, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    }

    return track(finalizeCanvas(c, false, anisotropy, THREE.ClampToEdgeWrapping));
  })();

  // 3. High-Contrast Storm Sky Equirectangular Environment (matches concept_master.jpg steel-blue storm clouds)
  const skyEquirect = (() => {
    const w = 2048;
    const h = 1024;
    const [c, ctx] = makeCanvas(w, h);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "#101a28");
    grad.addColorStop(0.24, "#1e3046");
    grad.addColorStop(0.46, "#344c66");
    grad.addColorStop(0.52, "#243242");
    grad.addColorStop(0.62, "#141d28");
    grad.addColorStop(1.0, "#090d14");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Layered volumetric-looking storm cloud banks in cool slate & silver-blue
    let s = 7711;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 75; i++) {
      const cx = rand() * w;
      const cy = h * (0.06 + rand() * 0.44);
      const rx = 140 + rand() * 340;
      const ry = 32 + rand() * 92;
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, rx);
      const bright = rand() > 0.62;
      g.addColorStop(0, bright ? "rgba(188, 214, 242, 0.34)" : "rgba(24, 38, 56, 0.45)");
      g.addColorStop(1, "rgba(16, 26, 40, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright stormy cloud opening (drives crisp metallic gold & wet stone specular reflections)
    const moonG = ctx.createRadialGradient(w * 0.38, h * 0.24, 8, w * 0.38, h * 0.24, 320);
    moonG.addColorStop(0, "rgba(245, 250, 255, 0.95)");
    moonG.addColorStop(0.25, "rgba(182, 210, 240, 0.55)");
    moonG.addColorStop(0.55, "rgba(110, 145, 185, 0.22)");
    moonG.addColorStop(1, "rgba(16, 26, 40, 0)");
    ctx.fillStyle = moonG;
    ctx.fillRect(0, 0, w, h);

    // Warm ember reflection bounce in lower hemisphere so gold chalices have rich warm undertones
    const emberRef = ctx.createRadialGradient(w * 0.5, h * 0.64, 12, w * 0.5, h * 0.64, 380);
    emberRef.addColorStop(0, "rgba(255, 158, 74, 0.62)");
    emberRef.addColorStop(0.5, "rgba(198, 96, 32, 0.24)");
    emberRef.addColorStop(1, "rgba(16, 26, 40, 0)");
    ctx.fillStyle = emberRef;
    ctx.fillRect(0, 0, w, h);

    const tex = finalizeCanvas(c, true, 1, THREE.ClampToEdgeWrapping);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    return track(tex);
  })();

  // 4. Ornate Gold Benin/Yoruba Halo Ring (1024x1024 transparent)
  const haloRing = (() => {
    const size = 1024;
    const [c, ctx] = makeCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    const ringGrad = ctx.createRadialGradient(cx, cy, 310, cx, cy, 480);
    ringGrad.addColorStop(0, "#B07C25");
    ringGrad.addColorStop(0.5, "#F2CA6B");
    ringGrad.addColorStop(1, "#9B6A1E");

    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 418, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, 355, 0, Math.PI * 2);
    ctx.stroke();

    // 24 Benin geometric diamond rosettes & radial sun spokes between inner & outer rings
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);

      ctx.strokeStyle = "#E6B854";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx + cos * 356, cy + sin * 356);
      ctx.lineTo(cx + cos * 458, cy + sin * 458);
      ctx.stroke();

      const rx = cx + cos * 386;
      const ry = cy + sin * 386;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(a);
      ctx.fillStyle = "#FFD678";
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-16, 0);
      ctx.lineTo(0, -11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    return track(finalizeCanvas(c, true, anisotropy, THREE.ClampToEdgeWrapping));
  })();

  // 5. Soft Vertical Rain Streak (64x512 transparent)
  const rainStreak = (() => {
    const [c, ctx] = makeCanvas(64, 512);
    const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
    vGrad.addColorStop(0.0, "rgba(255,255,255,0)");
    vGrad.addColorStop(0.25, "rgba(235,245,255,0.65)");
    vGrad.addColorStop(0.75, "rgba(255,255,255,0.95)");
    vGrad.addColorStop(1.0, "rgba(255,255,255,0)");

    const hGrad = ctx.createLinearGradient(0, 0, 64, 0);
    hGrad.addColorStop(0, "rgba(255,255,255,0)");
    hGrad.addColorStop(0.5, "rgba(255,255,255,1)");
    hGrad.addColorStop(1, "rgba(255,255,255,0)");

    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 64, 512);
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 64, 512);
    return track(finalizeCanvas(c, true, 1, THREE.ClampToEdgeWrapping));
  })();

  // 6. Spark Sprite (256x256)
  const spark = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(240,248,255,0.75)");
    g.addColorStop(0.6, "rgba(180,210,255,0.22)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return track(finalizeCanvas(c, true, 1, THREE.ClampToEdgeWrapping));
  })();

  // 7. Soft Steam Puff (256x256 transparent)
  const steamPuff = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    const blobs = [
      [128, 128, 86],
      [98, 118, 62],
      [154, 134, 64],
      [124, 96, 56],
    ];
    for (const [bx, by, br] of blobs) {
      const g = ctx.createRadialGradient(bx, by, 6, bx, by, br);
      g.addColorStop(0, "rgba(235, 240, 250, 0.34)");
      g.addColorStop(0.6, "rgba(195, 210, 230, 0.14)");
      g.addColorStop(1, "rgba(195, 210, 230, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeCanvas(c, true, 1, THREE.ClampToEdgeWrapping));
  })();

  // 8. Soft Radial Contact Shadow / Mask Alpha Vignette
  const contactShadow = (() => {
    const [c, ctx] = makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    g.addColorStop(0, "rgba(255, 255, 255, 1)");
    g.addColorStop(0.68, "rgba(255, 255, 255, 0.85)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return track(finalizeCanvas(c, false, 1, THREE.ClampToEdgeWrapping));
  })();

  return {
    basaltAlbedo,
    basaltNormal: basaltDerived.normalMap,
    basaltRoughness: basaltDerived.roughnessMap,
    goldAlbedo,
    goldNormal: goldDerived.normalMap,
    bronzeAlbedo,
    bronzeNormal: bronzeDerived.normalMap,
    terracottaAlbedo,
    maskAlbedo,
    maskNormal: maskDerived.normalMap,
    asoOkeCloth,
    oduAtlas,
    skyEquirect,
    haloRing,
    rainStreak,
    spark,
    steamPuff,
    contactShadow,
    dispose: () => {
      for (const t of tracked) t.dispose();
    },
  };
}
