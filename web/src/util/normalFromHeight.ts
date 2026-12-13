import * as THREE from "three";

/**
 * Computes a tangent-space normal map (blue-purple encoding) and optional wet-streak
 * roughness map from an image's luminance using a 3x3 Sobel filter on an offscreen canvas.
 */
export function buildNormalAndRoughnessFromImage(
  img: HTMLImageElement | HTMLCanvasElement,
  strength = 2.4,
  size = 512,
  wetStreaks = false,
): { normalCanvas: HTMLCanvasElement; roughnessCanvas: HTMLCanvasElement } {
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = size;
  srcCanvas.height = size;
  const sCtx = srcCanvas.getContext("2d");
  if (!sCtx) throw new Error("2D canvas unavailable for Sobel normal generation");
  sCtx.drawImage(img, 0, 0, size, size);
  const srcData = sCtx.getImageData(0, 0, size, size).data;

  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    height[i] = (srcData[o] * 0.299 + srcData[o + 1] * 0.587 + srcData[o + 2] * 0.114) / 255;
  }

  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext("2d")!;
  const nImg = nCtx.createImageData(size, size);
  const nOut = nImg.data;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;
  const rImg = rCtx.createImageData(size, size);
  const rOut = rImg.data;

  const sample = (x: number, y: number): number => {
    const wx = (x + size) % size;
    const wy = (y + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const c = sample(x, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      nOut[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nOut[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nOut[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nOut[idx + 3] = 255;

      // Wet-streak roughness: recessed pores & streaked patches are darker (shinier)
      let rough = 0.42 + c * 0.44;
      if (wetStreaks) {
        const streak = Math.sin(x * 0.045 + Math.sin(y * 0.02) * 3.0) * 0.5 + 0.5;
        rough = Math.max(0.08, Math.min(0.85, rough - streak * 0.28));
      }
      const rv = Math.round(rough * 255);
      rOut[idx] = rv;
      rOut[idx + 1] = rv;
      rOut[idx + 2] = rv;
      rOut[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return { normalCanvas, roughnessCanvas: roughCanvas };
}

/**
 * Creates a full-size (512x512) linear CanvasTexture upfront so WebGL2 immutable
 * texStorage2D allocates the full 512x512 GPU texture and updates cleanly on onload!
 */
export function createSobelDerivedTextures(
  albedoUrl: string,
  anisotropy: number,
  repeatX: number,
  repeatY: number,
  strength: number,
  wetStreaks = false,
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const flatN = document.createElement("canvas");
  flatN.width = size;
  flatN.height = size;
  const nCtx = flatN.getContext("2d")!;
  nCtx.fillStyle = "#8080ff";
  nCtx.fillRect(0, 0, size, size);

  const flatR = document.createElement("canvas");
  flatR.width = size;
  flatR.height = size;
  const rCtx = flatR.getContext("2d")!;
  rCtx.fillStyle = "#707070";
  rCtx.fillRect(0, 0, size, size);

  const normalMap = new THREE.CanvasTexture(flatN);
  const roughnessMap = new THREE.CanvasTexture(flatR);
  for (const t of [normalMap, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = anisotropy;
    t.colorSpace = THREE.NoColorSpace;
  }

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const { normalCanvas, roughnessCanvas } = buildNormalAndRoughnessFromImage(
      img,
      strength,
      size,
      wetStreaks,
    );
    nCtx.clearRect(0, 0, size, size);
    nCtx.drawImage(normalCanvas, 0, 0);
    normalMap.needsUpdate = true;

    rCtx.clearRect(0, 0, size, size);
    rCtx.drawImage(roughnessCanvas, 0, 0);
    roughnessMap.needsUpdate = true;
  };
  img.src = albedoUrl;

  return { normalMap, roughnessMap };
}
