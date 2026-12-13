import * as THREE from "three";

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: THREE.Color;
}

interface ShardSlot {
  active: boolean;
  age: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  scale: number;
}

export class ParticleSystem {
  public readonly group = new THREE.Group();

  private readonly maxParticles = 240;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;

  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly points: THREE.Points;

  private readonly shardCount = 24;
  private readonly shards: ShardSlot[] = [];
  private readonly shardMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();

  private ambientSources: THREE.Vector3[] = [];
  private ambientTimer = 0;

  constructor() {
    this.group.name = "AtmosphereParticles";

    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);
    this.sizes = new Float32Array(this.maxParticles);
    this.alphas = new Float32Array(this.maxParticles);

    for (let i = 0; i < this.maxParticles; i++) {
      this.slots.push({
        active: false,
        age: 0,
        life: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 8,
        color: new THREE.Color("#FFB347"),
      });
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("aColor", new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute("aSize", new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute("aAlpha", new THREE.BufferAttribute(this.alphas, 1));

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (260.0 / max(0.3, -mvPos.z));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float mask = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(vColor, mask * vAlpha);
        }
      `,
    });

    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    // Pre-allocated obsidian shatter shards
    const shardGeo = new THREE.TetrahedronGeometry(0.015, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: "#181216",
      roughness: 0.45,
      metalness: 0.3,
    });
    this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, this.shardCount);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;

    for (let i = 0; i < this.shardCount; i++) {
      this.shards.push({
        active: false,
        age: 0,
        life: 1.4,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        spin: new THREE.Vector3(),
        scale: 0,
      });
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(this.shardMesh);
  }

  public setAmbientSources(sources: THREE.Vector3[]): void {
    this.ambientSources = sources;
  }

  public spawnParticle(
    origin: THREE.Vector3,
    velocity: THREE.Vector3,
    colorHex: string,
    size: number,
    life: number,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;

    const slot = this.slots[idx];
    slot.active = true;
    slot.age = 0;
    slot.life = life;
    slot.vx = velocity.x;
    slot.vy = velocity.y;
    slot.vz = velocity.z;
    slot.size = size;
    slot.color.set(colorHex);

    this.positions[idx * 3] = origin.x;
    this.positions[idx * 3 + 1] = origin.y;
    this.positions[idx * 3 + 2] = origin.z;
    this.colors[idx * 3] = slot.color.r;
    this.colors[idx * 3 + 1] = slot.color.g;
    this.colors[idx * 3 + 2] = slot.color.b;
    this.sizes[idx] = size;
    this.alphas[idx] = 1.0;
  }

  public burstReveal(origin: THREE.Vector3, isVenom: boolean): void {
    const color = isVenom ? "#00FFA3" : "#FFD166";
    const count = isVenom ? 36 : 28;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.25 + Math.random() * 0.65;
      this.spawnParticle(
        origin,
        new THREE.Vector3(Math.cos(ang) * spd, 0.35 + Math.random() * 0.85, Math.sin(ang) * spd),
        color,
        0.09 + Math.random() * 0.08,
        0.75 + Math.random() * 0.7,
      );
    }
  }

  public burstSmoke(origin: THREE.Vector3): void {
    for (let i = 0; i < 16; i++) {
      this.spawnParticle(
        origin,
        new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.22 + Math.random() * 0.25, (Math.random() - 0.5) * 0.14),
        "#8A7E78",
        0.11 + Math.random() * 0.09,
        0.9 + Math.random() * 0.6,
      );
    }
  }

  public burstObsidianShards(origin: THREE.Vector3): void {
    for (let i = 0; i < this.shardCount; i++) {
      const s = this.shards[i];
      const ang = (i / this.shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const radial = 0.45 + Math.random() * 0.85;
      s.active = true;
      s.age = 0;
      s.life = 1.1 + Math.random() * 0.5;
      s.pos.set(origin.x + Math.cos(ang) * 0.03, origin.y, origin.z + Math.sin(ang) * 0.03);
      s.vel.set(Math.cos(ang) * radial, 0.7 + Math.random() * 1.1, Math.sin(ang) * radial);
      s.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      s.spin.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      s.scale = 0.7 + Math.random() * 0.7;
    }
  }

  public update(dt: number): void {
    // Emit rising candle/brazier embers gently
    this.ambientTimer += dt;
    if (this.ambientTimer > 0.09 && this.ambientSources.length > 0) {
      this.ambientTimer = 0;
      const src = this.ambientSources[Math.floor(Math.random() * this.ambientSources.length)];
      this.spawnParticle(
        new THREE.Vector3(src.x + (Math.random() - 0.5) * 0.05, src.y, src.z + (Math.random() - 0.5) * 0.05),
        new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.18 + Math.random() * 0.22, (Math.random() - 0.5) * 0.06),
        Math.random() > 0.35 ? "#FFB347" : "#D4884A",
        0.045 + Math.random() * 0.04,
        1.4 + Math.random() * 1.1,
      );
    }

    for (let i = 0; i < this.maxParticles; i++) {
      const slot = this.slots[i];
      if (!slot.active) {
        this.alphas[i] = 0;
        continue;
      }
      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.active = false;
        this.alphas[i] = 0;
        continue;
      }
      const p = slot.age / slot.life;
      this.positions[i * 3] += slot.vx * dt;
      this.positions[i * 3 + 1] += slot.vy * dt;
      this.positions[i * 3 + 2] += slot.vz * dt;
      slot.vx *= 0.985;
      slot.vz *= 0.985;
      this.alphas[i] = Math.sin(p * Math.PI) * 0.78;
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;

    let anyShard = false;
    for (let i = 0; i < this.shardCount; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      anyShard = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.vel.y -= 4.8 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < 0.01) {
        s.pos.y = 0.01;
        s.vel.y *= -0.35;
        s.vel.x *= 0.72;
        s.vel.z *= 0.72;
      }
      s.rot.x += s.spin.x * dt;
      s.rot.y += s.spin.y * dt;
      s.rot.z += s.spin.z * dt;

      const fade = 1 - Math.max(0, (s.age - s.life * 0.65) / (s.life * 0.35));
      this.dummy.position.copy(s.pos);
      this.dummy.rotation.copy(s.rot);
      this.dummy.scale.setScalar(s.scale * fade);
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyShard) {
      this.shardMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.shardMesh.geometry.dispose();
    (this.shardMesh.material as THREE.Material).dispose();
  }
}
