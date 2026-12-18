import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GRID_H, GRID_N, GRID_W, TOOLS, WorldSimulation } from './simulation';
import {
  buildCityModel,
  buildExplorerAvatar,
  buildShipModel,
  CityVisualParts,
  createContactShadowTexture,
  createTerrainDetailTexture,
} from './models';
import type { ToolId } from './types';
import { worldAudio } from './audio';

export const CELL_SIZE = 1.2;
export const WORLD_W = GRID_W * CELL_SIZE;
export const WORLD_H = GRID_H * CELL_SIZE;

export interface CityLabel {
  id: number;
  name: string;
  kingdomName: string;
  color: string;
  pop: number;
  isCap: boolean;
  isSelected: boolean;
  x: number;
  y: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const MAX_TREES = GRID_N;
const MAX_UNITS = 220;
const MAX_ANIMALS = 180;
const MAX_PARTICLES = 240;

// Scratch math objects (zero per-frame GC)
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _ndc = new THREE.Vector2();

export function gridToWorldX(gx: number): number {
  return (gx - GRID_W / 2 + 0.5) * CELL_SIZE;
}

export function gridToWorldZ(gy: number): number {
  return (gy - GRID_H / 2 + 0.5) * CELL_SIZE;
}

export function worldToGridX(wx: number): number {
  return Math.floor(wx / CELL_SIZE + GRID_W / 2);
}

export function worldToGridZ(wz: number): number {
  return Math.floor(wz / CELL_SIZE + GRID_H / 2);
}

export function heightToElevation(h: number): number {
  if (h < 0.4) {
    return (h - 0.4) * 8.5 - 0.14;
  }
  if (h < 0.45) {
    return 0.24 + ((h - 0.4) / 0.05) * 0.24;
  }
  if (h < 0.78) {
    return 0.48 + ((h - 0.45) / 0.33) * 3.2;
  }
  return 3.68 + ((h - 0.78) / 0.22) * 6.5;
}

function terrainColorForCell(h: number, isForest: boolean, out: THREE.Color) {
  if (h < 0.25) {
    out.setRGB(0.02 + h * 0.12, 0.24 + h * 0.48, 0.62 + h * 0.56, THREE.SRGBColorSpace);
  } else if (h < 0.4) {
    out.setRGB(0.05, 0.62, 0.88, THREE.SRGBColorSpace);
  } else if (h < 0.45) {
    out.setRGB(0.97, 0.85, 0.45, THREE.SRGBColorSpace);
  } else if (h < 0.78) {
    if (isForest) {
      out.setRGB(0.11, 0.48, 0.18, THREE.SRGBColorSpace);
    } else {
      const t = (h - 0.45) / 0.33;
      out.setRGB(0.26 + t * 0.22, 0.78 - t * 0.1, 0.2 + t * 0.04, THREE.SRGBColorSpace);
    }
  } else if (h < 0.9) {
    const t = (h - 0.78) / 0.12;
    out.setRGB(0.5 + t * 0.18, 0.46 + t * 0.15, 0.43 + t * 0.14, THREE.SRGBColorSpace);
  } else {
    out.setRGB(0.98, 0.99, 1.0, THREE.SRGBColorSpace);
  }
}

export class World3DEngine {
  public readonly sim: WorldSimulation;
  private readonly container: HTMLElement;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();

  private readonly terrainGeo: THREE.PlaneGeometry;
  private readonly terrainMesh: THREE.Mesh;
  private readonly overlayGeo: THREE.PlaneGeometry;
  private readonly overlayMesh: THREE.Mesh;
  private readonly overlayData = new Uint8Array(GRID_N * 4);
  private readonly overlayTexture: THREE.DataTexture;
  private readonly overlayMat: THREE.ShaderMaterial;
  private readonly waterMat: THREE.MeshPhysicalMaterial;

  private readonly trunkInst: THREE.InstancedMesh;
  private readonly crownInst: THREE.InstancedMesh;
  private readonly unitBodyInst: THREE.InstancedMesh;
  private readonly unitBannerInst: THREE.InstancedMesh;
  private readonly animalBodyInst: THREE.InstancedMesh;
  private readonly particleInst: THREE.InstancedMesh;

  private readonly brushRing: THREE.Mesh;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly cityVisuals = new Map<number, { visual: CityVisualParts; k: number; cap: boolean }>();
  private readonly shipVisuals = new Map<string, { group: THREE.Group; sailMesh: THREE.Mesh; k: number; war: boolean }>();

  private readonly particles: Particle[] = [];
  private particleCursor = 0;

  // Explorer mode state
  public explorerMode = false;
  private explorerAvatar: ReturnType<typeof buildExplorerAvatar>;
  private explorerPos = new THREE.Vector3(0, 1.5, 0);
  private explorerVelY = 0;
  private explorerGrounded = true;
  private explorerYaw = 0;
  private explorerPitch = 0.38;
  private explorerDist = 11;
  private keysHeld = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private jumpQueued = false;
  private explorerDragging = false;
  private explorerLookPointerId: number | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Interaction state
  public activeTool: ToolId = 'inspect';
  public customKingdomName = '';
  public isTitleMode = true;
  public isPaused = false;
  private pointerDown = false;
  private pointerMovedDist = 0;
  private hoverGridX = -99;
  private hoverGridY = -99;
  private shakeTrauma = 0;

  private simAccumulator = 0;
  private lastFrameMs = performance.now();
  private lastLabelPushMs = 0;
  private frameId = 0;
  private disposed = false;

  public onStateSync?: () => void;
  public onLabelsUpdate?: (labels: CityLabel[]) => void;

  private readonly onResizeBound: () => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;
  private readonly onContextLostBound: (e: Event) => void;

  constructor(container: HTMLElement, sim: WorldSimulation) {
    this.container = container;
    this.sim = sim;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x52bbf5);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(skyColor.getHex(), 0.0024);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.3, 600);
    this.camera.position.set(0, 56, 74);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.minPolarAngle = 0.2;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 145;
    this.controls.target.set(0, 1, 0);

    // Vibrant sunlit three-point outdoor rig
    const hemi = new THREE.HemisphereLight(0xd9f4ff, 0x3b6e34, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0c8, 2.35);
    sun.position.set(62, 85, 48);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 240;
    sun.shadow.camera.left = -75;
    sun.shadow.camera.right = 75;
    sun.shadow.camera.top = 75;
    sun.shadow.camera.bottom = -75;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x5cd6ff, 0.5);
    rim.position.set(-55, 34, -60);
    this.scene.add(rim);

    // Procedural terrain mesh aligned 1:1 with gridToWorldX / gridToWorldZ
    const detailTex = createTerrainDetailTexture(this.renderer.capabilities.getMaxAnisotropy());
    this.shadowTex = createContactShadowTexture();

    const planeW = (GRID_W - 1) * CELL_SIZE;
    const planeH = (GRID_H - 1) * CELL_SIZE;
    this.terrainGeo = new THREE.PlaneGeometry(planeW, planeH, GRID_W - 1, GRID_H - 1);
    this.terrainGeo.rotateX(-Math.PI / 2);
    const count = this.terrainGeo.attributes.position.count;
    this.terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detailTex,
      roughness: 0.78,
      metalness: 0.02,
    });
    this.terrainMesh = new THREE.Mesh(this.terrainGeo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.castShadow = !this.isSoftwareGl;
    this.scene.add(this.terrainMesh);

    // Territory border overlay mesh (exact UV-to-grid mapping + land-only shoreline clip)
    this.overlayTexture = new THREE.DataTexture(this.overlayData, GRID_W, GRID_H, THREE.RGBAFormat);
    this.overlayTexture.magFilter = THREE.NearestFilter;
    this.overlayTexture.minFilter = THREE.NearestFilter;
    this.overlayTexture.flipY = false;
    this.overlayTexture.colorSpace = THREE.NoColorSpace;
    this.overlayTexture.needsUpdate = true;

    this.overlayGeo = new THREE.PlaneGeometry(planeW, planeH, GRID_W - 1, GRID_H - 1);
    this.overlayGeo.rotateX(-Math.PI / 2);
    const ovUv = this.overlayGeo.attributes.uv as THREE.BufferAttribute;
    for (let iy = 0; iy < GRID_H; iy++) {
      for (let ix = 0; ix < GRID_W; ix++) {
        ovUv.setXY(iy * GRID_W + ix, (ix + 0.5) / GRID_W, (iy + 0.5) / GRID_H);
      }
    }
    ovUv.needsUpdate = true;
    this.overlayGeo.setAttribute('aLand', new THREE.BufferAttribute(new Float32Array(GRID_N), 1));
    this.overlayGeo.setAttribute('aSel', new THREE.BufferAttribute(new Float32Array(GRID_N), 1));

    this.overlayMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.overlayTexture },
        uTime: { value: 0 },
      },
      vertexShader: `
        attribute float aLand;
        attribute float aSel;
        varying vec2 vUv;
        varying float vLand;
        varying float vSel;
        void main() {
          vUv = uv;
          vLand = aLand;
          vSel = aSel;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uTime;
        varying vec2 vUv;
        varying float vLand;
        varying float vSel;
        void main() {
          if (vLand < 0.72) discard;
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.01) discard;
          if (vSel > 0.5) {
            float pulse = 0.92 + 0.18 * sin(uTime * 4.5);
            tex.rgb = min(vec3(1.0), tex.rgb * pulse);
          }
          gl_FragColor = tex;
        }
      `,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.overlayMesh = new THREE.Mesh(this.overlayGeo, this.overlayMat);
    this.overlayMesh.position.y = 0.04;
    this.scene.add(this.overlayMesh);

    // Animated Ocean Plane clearly contrasted below coastal land
    const waterGeo = new THREE.PlaneGeometry(900, 900, 96, 96);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0572c4,
      roughness: 0.2,
      metalness: 0.06,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
      transparent: true,
      opacity: 0.88,
    });
    this.waterMat.userData.uTime = { value: 0 };
    this.waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterMat.userData.uTime;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float w1 = sin(transformed.x * 0.22 + uTime * 1.6) * 0.03;
          float w2 = cos(transformed.z * 0.26 - uTime * 1.3) * 0.025;
          transformed.y += w1 + w2;
          `,
        );
    };
    const waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    waterMesh.position.y = -0.06;
    waterMesh.receiveShadow = true;
    this.scene.add(waterMesh);

    // Instanced Forests (trunks + crowns)
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.55, 6);
    trunkGeo.translate(0, 0.275, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e28, roughness: 0.9 });
    this.trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX_TREES);
    this.trunkInst.castShadow = !this.isSoftwareGl;
    this.trunkInst.frustumCulled = false;
    this.scene.add(this.trunkInst);

    const crownGeo = new THREE.ConeGeometry(0.42, 1.05, 6);
    crownGeo.translate(0, 0.92, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.02 });
    this.crownInst = new THREE.InstancedMesh(crownGeo, crownMat, MAX_TREES);
    this.crownInst.castShadow = !this.isSoftwareGl;
    this.crownInst.frustumCulled = false;
    this.scene.add(this.crownInst);

    // Instanced Land Units (body + banner)
    const unitBodyGeo = new THREE.CapsuleGeometry(0.14, 0.28, 4, 8);
    unitBodyGeo.translate(0, 0.28, 0);
    const unitBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.15 });
    this.unitBodyInst = new THREE.InstancedMesh(unitBodyGeo, unitBodyMat, MAX_UNITS);
    this.unitBodyInst.castShadow = !this.isSoftwareGl;
    this.unitBodyInst.frustumCulled = false;
    this.scene.add(this.unitBodyInst);

    const unitBannerGeo = new THREE.BoxGeometry(0.08, 0.52, 0.22);
    unitBannerGeo.translate(0, 0.52, 0);
    const unitBannerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
    this.unitBannerInst = new THREE.InstancedMesh(unitBannerGeo, unitBannerMat, MAX_UNITS);
    this.unitBannerInst.frustumCulled = false;
    this.scene.add(this.unitBannerInst);

    // Instanced Wildlife
    const animalGeo = new THREE.BoxGeometry(0.32, 0.26, 0.44);
    animalGeo.translate(0, 0.16, 0);
    const animalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    this.animalBodyInst = new THREE.InstancedMesh(animalGeo, animalMat, MAX_ANIMALS);
    this.animalBodyInst.castShadow = !this.isSoftwareGl;
    this.animalBodyInst.frustumCulled = false;
    this.scene.add(this.animalBodyInst);

    // Pooled VFX Particles
    const partGeo = new THREE.OctahedronGeometry(0.28, 0);
    const partMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0x222222 });
    this.particleInst = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.particleInst.frustumCulled = false;
    this.particleInst.count = 0;
    this.scene.add(this.particleInst);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        color: new THREE.Color(0xffffff),
      });
    }

    // 3D Brush Ring Indicator
    const ringGeo = new THREE.RingGeometry(0.85, 1.0, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.brushRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf6d57a, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
    );
    this.brushRing.visible = false;
    this.scene.add(this.brushRing);

    // Explorer Avatar
    this.explorerAvatar = buildExplorerAvatar(!this.isSoftwareGl);
    this.explorerAvatar.group.visible = false;
    this.scene.add(this.explorerAvatar.group);

    // Initial sync
    this.syncTerrainAndForests();
    this.syncOverlay();
    this.syncCities(0);
    this.syncUnitsAndShips(0);
    this.syncAnimals(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    this.onResizeBound = this.handleResize.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = this.handleBlur.bind(this);
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
    };

    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResizeBound);
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    dom.addEventListener('webglcontextlost', this.onContextLostBound);

    this.startLoop();
  }

  public groundHeightAt(wx: number, wz: number): number {
    const gx = wx / CELL_SIZE + GRID_W / 2 - 0.5;
    const gy = wz / CELL_SIZE + GRID_H / 2 - 0.5;
    const ix = Math.max(0, Math.min(GRID_W - 2, Math.floor(gx)));
    const iy = Math.max(0, Math.min(GRID_H - 2, Math.floor(gy)));
    const tx = Math.max(0, Math.min(1, gx - ix));
    const ty = Math.max(0, Math.min(1, gy - iy));

    const h00 = heightToElevation(this.sim.hh[iy * GRID_W + ix]);
    const h10 = heightToElevation(this.sim.hh[iy * GRID_W + ix + 1]);
    const h01 = heightToElevation(this.sim.hh[(iy + 1) * GRID_W + ix]);
    const h11 = heightToElevation(this.sim.hh[(iy + 1) * GRID_W + ix + 1]);

    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * ty;
  }

  public toggleExplorerMode(enable: boolean) {
    this.explorerMode = enable;
    this.controls.enabled = !enable;
    this.explorerAvatar.group.visible = enable;
    if (enable) {
      this.brushRing.visible = false;
      // Place explorer at selected kingdom's capital or center habitable land
      const cap =
        this.sim.C.find((c) => c.k === this.sim.sel && c.cap) ||
        this.sim.C.find((c) => c.k === this.sim.sel) ||
        this.sim.C[0];
      const wx = cap ? gridToWorldX(cap.x) : 0;
      const wz = cap ? gridToWorldZ(cap.y) + 2.4 : 0;
      const wy = Math.max(0, this.groundHeightAt(wx, wz));
      this.explorerPos.set(wx, wy, wz);
      this.explorerVelY = 0;
      this.explorerGrounded = true;
      this.explorerYaw = 0;
      this.explorerPitch = 0.35;
      this.sim.setHint('Explorer Mode: WASD Move · Space Jump · Drag Look · Scroll Zoom');
    } else {
      this.controls.target.set(this.explorerPos.x, 1, this.explorerPos.z);
      this.camera.position.set(this.explorerPos.x, 42, this.explorerPos.z + 52);
      this.controls.update();
    }
  }

  public focusOnKingdom(kingdomId: number) {
    const cap =
      this.sim.C.find((c) => c.k === kingdomId && c.cap) ||
      this.sim.C.find((c) => c.k === kingdomId);
    if (!cap) return;
    const wx = gridToWorldX(cap.x);
    const wz = gridToWorldZ(cap.y);
    const wy = Math.max(0.5, this.groundHeightAt(wx, wz));
    if (this.explorerMode) {
      this.explorerPos.set(wx, wy, wz + 2.4);
    } else {
      this.controls.target.set(wx, wy, wz);
      this.camera.position.set(wx, wy + 26, wz + 32);
      this.controls.update();
    }
  }

  public resetCamera() {
    if (this.explorerMode) {
      this.toggleExplorerMode(false);
    }
    this.controls.target.set(0, 1, 0);
    this.camera.position.set(0, 56, 74);
    this.controls.update();
  }

  public syncTerrainAndForests() {
    const pos = this.terrainGeo.attributes.position as THREE.BufferAttribute;
    const col = this.terrainGeo.attributes.color as THREE.BufferAttribute;
    const ovPos = this.overlayGeo.attributes.position as THREE.BufferAttribute;
    const aLand = this.overlayGeo.attributes.aLand as THREE.BufferAttribute;

    let treeCount = 0;
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const i = y * GRID_W + x;
        const h = this.sim.hh[i];
        const elev = heightToElevation(h);
        const isLand = h >= 0.4;
        pos.setY(i, elev);
        ovPos.setY(i, isLand ? elev + 0.11 : -0.4);
        aLand.setX(i, isLand ? 1.0 : 0.0);

        const isForest = this.sim.ff[i] === 1 && h >= 0.45 && h < 0.78;
        terrainColorForCell(h, isForest, _color);
        col.setXYZ(i, _color.r, _color.g, _color.b);

        if (isForest && treeCount < MAX_TREES) {
          const jitterX = (((i * 73) % 100) / 100 - 0.5) * 0.65;
          const jitterZ = (((i * 137) % 100) / 100 - 0.5) * 0.65;
          const wx = gridToWorldX(x) + jitterX;
          const wz = gridToWorldZ(y) + jitterZ;
          const wy = elev;
          const s = 0.85 + (((i * 31) % 30) / 100); // ±15% scale variation

          _v3.set(wx, wy, wz);
          _quat.identity();
          _scale.set(s, s, s);
          _mat4.compose(_v3, _quat, _scale);
          this.trunkInst.setMatrixAt(treeCount, _mat4);
          this.crownInst.setMatrixAt(treeCount, _mat4);

          const hueShift = (((i * 19) % 100) / 100 - 0.5) * 0.06;
          _color.setHSL(0.35 + hueShift, 0.8, 0.35 + (((i * 11) % 14) / 100));
          this.crownInst.setColorAt(treeCount, _color);
          treeCount++;
        }
      }
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    ovPos.needsUpdate = true;
    aLand.needsUpdate = true;
    this.terrainGeo.computeVertexNormals();

    this.trunkInst.count = treeCount;
    this.crownInst.count = treeCount;
    this.trunkInst.instanceMatrix.needsUpdate = true;
    this.crownInst.instanceMatrix.needsUpdate = true;
    if (this.crownInst.instanceColor) this.crownInst.instanceColor.needsUpdate = true;
    this.trunkInst.computeBoundingSphere();
    this.crownInst.computeBoundingSphere();

    this.sim.terrainDirty = false;
  }

  public syncOverlay() {
    const kc: Record<number, [number, number, number]> = {};
    for (const k of this.sim.K) kc[k.id] = k.rgb;
    const sel = this.sim.sel;
    const draft = this.sim.allianceDraft;
    const hs = new Set<number>(draft && draft.length ? draft : this.sim.kget(sel) ? [sel] : []);
    const sb = new Set<number>(
      draft && draft.length
        ? []
        : this.sim.K.filter((z) => z.over === sel).map((z) => z.id),
    );
    const any = hs.size > 0;
    const aSel = this.overlayGeo.attributes.aSel as THREE.BufferAttribute;

    for (let i = 0; i < GRID_N; i++) {
      const o = this.sim.own[i];
      const p4 = i * 4;
      if (o < 0 || !kc[o] || this.sim.hh[i] < 0.4) {
        this.overlayData[p4] = 0;
        this.overlayData[p4 + 1] = 0;
        this.overlayData[p4 + 2] = 0;
        this.overlayData[p4 + 3] = 0;
        aSel.setX(i, 0);
        continue;
      }
      const a = i % GRID_W;
      const b = (i / GRID_W) | 0;
      const edge =
        (a > 0 && (this.sim.own[i - 1] !== o || this.sim.hh[i - 1] < 0.4)) ||
        (a < GRID_W - 1 && (this.sim.own[i + 1] !== o || this.sim.hh[i + 1] < 0.4)) ||
        (b > 0 && (this.sim.own[i - GRID_W] !== o || this.sim.hh[i - GRID_W] < 0.4)) ||
        (b < GRID_H - 1 && (this.sim.own[i + GRID_W] !== o || this.sim.hh[i + GRID_W] < 0.4));

      const outerTwo =
        !edge &&
        ((a > 1 && this.sim.own[i - 2] !== o) ||
          (a < GRID_W - 2 && this.sim.own[i + 2] !== o) ||
          (b > 1 && this.sim.own[i - GRID_W * 2] !== o) ||
          (b < GRID_H - 2 && this.sim.own[i + GRID_W * 2] !== o));

      let [r, g, bl] = kc[o];
      let alpha = edge ? 245 : 95;
      let isSel = 0;
      if (any) {
        if (hs.has(o)) {
          isSel = 1;
          if (edge) {
            alpha = 255;
            r = Math.min(255, r + ((255 - r) * 0.72) | 0);
            g = Math.min(255, g + ((255 - g) * 0.72) | 0);
            bl = Math.min(255, bl + ((255 - bl) * 0.72) | 0);
          } else if (outerTwo) {
            alpha = 245;
          } else {
            alpha = 158;
          }
        } else if (sb.has(o)) {
          alpha = edge ? 235 : 115;
        } else {
          alpha = edge ? 145 : 36;
        }
      }
      aSel.setX(i, isSel);
      this.overlayData[p4] = r;
      this.overlayData[p4 + 1] = g;
      this.overlayData[p4 + 2] = bl;
      this.overlayData[p4 + 3] = alpha;
    }

    aSel.needsUpdate = true;
    this.overlayTexture.needsUpdate = true;
    this.sim.overlayDirty = false;
  }

  private syncCities(elapsed: number) {
    const seen = new Set<number>();

    for (const c of this.sim.C) {
      seen.add(c.id);
      const k = this.sim.kget(c.k);
      if (!k) continue;

      let entry = this.cityVisuals.get(c.id);
      if (!entry || entry.cap !== c.cap) {
        if (entry) this.scene.remove(entry.visual.group);
        _color.setRGB(k.rgb[0] / 255, k.rgb[1] / 255, k.rgb[2] / 255, THREE.SRGBColorSpace);
        const visual = buildCityModel(_color, c.cap, this.shadowTex, !this.isSoftwareGl);
        this.scene.add(visual.group);
        entry = { visual, k: c.k, cap: c.cap };
        this.cityVisuals.set(c.id, entry);
      } else if (entry.k !== c.k) {
        entry.k = c.k;
        _color.setRGB(k.rgb[0] / 255, k.rgb[1] / 255, k.rgb[2] / 255, THREE.SRGBColorSpace);
        entry.visual.bannerMat.color.copy(_color);
        entry.visual.bannerMat.emissive.copy(_color);
        entry.visual.roofMat.color.copy(_color);
        entry.visual.roofMat.emissive.copy(_color);
        entry.visual.accentMat.color.copy(_color).lerp(new THREE.Color(0xffffff), 0.12);
        entry.visual.accentMat.emissive.copy(_color);
      }

      const wx = gridToWorldX(c.x);
      const wz = gridToWorldZ(c.y);
      const wy = Math.max(0.24, heightToElevation(this.sim.hh[this.sim.idx(c.x, c.y)]));
      const popScale = 0.85 + Math.min(c.pop / 38, 0.75);
      const isSelected = c.k === this.sim.sel || (this.sim.allianceDraft?.includes(c.k) ?? false);

      entry.visual.group.position.set(wx, wy, wz);
      entry.visual.group.scale.setScalar(popScale);
      entry.visual.selectionRing.visible = isSelected;
      if (isSelected) {
        const ringPulse = 1.0 + Math.sin(elapsed * 4.5 + c.id) * 0.12;
        entry.visual.selectionRing.scale.set(ringPulse, ringPulse, 1);
      }
      entry.visual.selectionBeacon.visible = isSelected && c.cap;
      if (entry.visual.selectionBeacon.visible) {
        entry.visual.selectionBeacon.rotation.y = elapsed * 2.2;
        entry.visual.selectionBeacon.position.y = (c.cap ? 2.55 : 2.1) + Math.sin(elapsed * 4.0) * 0.16;
      }
      entry.visual.bannerMesh.rotation.y = Math.sin(elapsed * 3.2 + c.id) * 0.16;
    }

    for (const [id, entry] of this.cityVisuals) {
      if (!seen.has(id)) {
        this.scene.remove(entry.visual.group);
        this.cityVisuals.delete(id);
      }
    }
  }

  private syncUnitsAndShips(elapsed: number) {
    let landIdx = 0;
    const activeShips = new Set<string>();

    for (let idxU = 0; idxU < this.sim.U.length; idxU++) {
      const u = this.sim.U[idxU];
      const k = this.sim.kget(u.k);
      if (!k) continue;
      _color.setRGB(k.rgb[0] / 255, k.rgb[1] / 255, k.rgb[2] / 255, THREE.SRGBColorSpace);

      const wx = gridToWorldX(u.x);
      const wz = gridToWorldZ(u.y);

      if (u.t === 'b' || u.t === 'ws' || u.t === 'wb') {
        const key = `${u.k}_${u.t}_${idxU}`;
        activeShips.add(key);
        const isWar = u.t === 'ws' || u.t === 'wb';
        let ship = this.shipVisuals.get(key);
        if (!ship || ship.k !== u.k || ship.war !== isWar) {
          if (ship) this.scene.remove(ship.group);
          const built = buildShipModel(_color, isWar, !this.isSoftwareGl);
          this.scene.add(built.group);
          ship = { ...built, k: u.k, war: isWar };
          this.shipVisuals.set(key, ship);
        }
        ship.group.position.set(wx, 0.05 + Math.sin(elapsed * 2.4 + idxU) * 0.08, wz);
        ship.group.rotation.z = Math.sin(elapsed * 2.1 + idxU) * 0.08;
        if (u.pi > 0 && u.pi < u.p.length) {
          const next = u.p[u.pi];
          const nx = gridToWorldX(next % GRID_W);
          const nz = gridToWorldZ((next / GRID_W) | 0);
          ship.group.rotation.y = Math.atan2(nx - wx, nz - wz);
        }
      } else if (landIdx < MAX_UNITS) {
        const wy = Math.max(0.15, heightToElevation(this.sim.hh[this.sim.idx(u.x, u.y)]));
        const bob = Math.abs(Math.sin(elapsed * 8 + idxU)) * 0.12;
        _v3.set(wx, wy + bob, wz);
        _quat.identity();
        const s = u.t === 'w' ? 1.15 : 0.9;
        _scale.set(s, s, s);
        _mat4.compose(_v3, _quat, _scale);
        this.unitBodyInst.setMatrixAt(landIdx, _mat4);
        this.unitBannerInst.setMatrixAt(landIdx, _mat4);

        this.unitBodyInst.setColorAt(landIdx, _color);
        if (u.t === 'w') _color.setHex(0xe34b42);
        else if (u.t === 's') _color.setHex(0xf4c45a);
        else _color.setHex(0xd4e2f0);
        this.unitBannerInst.setColorAt(landIdx, _color);
        landIdx++;
      }
    }

    for (const [key, ship] of this.shipVisuals) {
      if (!activeShips.has(key)) {
        this.scene.remove(ship.group);
        this.shipVisuals.delete(key);
      }
    }

    this.unitBodyInst.count = landIdx;
    this.unitBannerInst.count = landIdx;
    this.unitBodyInst.instanceMatrix.needsUpdate = true;
    this.unitBannerInst.instanceMatrix.needsUpdate = true;
    if (this.unitBodyInst.instanceColor) this.unitBodyInst.instanceColor.needsUpdate = true;
    if (this.unitBannerInst.instanceColor) this.unitBannerInst.instanceColor.needsUpdate = true;
  }

  private syncAnimals(elapsed: number) {
    let count = 0;
    for (let idxA = 0; idxA < this.sim.AN.length && count < MAX_ANIMALS; idxA++) {
      const a = this.sim.AN[idxA];
      if (a.dead) continue;
      const wx = gridToWorldX(a.x);
      const wz = gridToWorldZ(a.y);
      const cellElev = heightToElevation(this.sim.hh[this.sim.idx(a.x, a.y)]);
      const wy = a.t === 'fish' ? -0.05 + Math.sin(elapsed * 4 + idxA) * 0.06 : Math.max(0.15, cellElev) + Math.abs(Math.sin(elapsed * 5 + idxA)) * 0.06;

      _v3.set(wx, wy, wz);
      _euler.set(0, Math.sin(elapsed * 0.6 + idxA) * 1.4, 0);
      _quat.setFromEuler(_euler);

      if (a.t === 'sheep') {
        _scale.set(0.85, 0.85, 0.85);
        _color.setHex(0xf3f0e6);
      } else if (a.t === 'deer') {
        _scale.set(0.9, 1.2, 1.15);
        _color.setHex(0xb47b47);
      } else if (a.t === 'wolf') {
        _scale.set(0.95, 0.95, 1.2);
        _color.setHex(0x4b515b);
      } else {
        _scale.set(0.45, 0.45, 0.9);
        _color.setHex(0x7cc8e8);
      }

      _mat4.compose(_v3, _quat, _scale);
      this.animalBodyInst.setMatrixAt(count, _mat4);
      this.animalBodyInst.setColorAt(count, _color);
      count++;
    }

    this.animalBodyInst.count = count;
    this.animalBodyInst.instanceMatrix.needsUpdate = true;
    if (this.animalBodyInst.instanceColor) this.animalBodyInst.instanceColor.needsUpdate = true;
  }

  private spawnBurst(gx: number, gy: number, count: number, colorHex: number, speed: number, upward: number, scale: number) {
    const wx = gridToWorldX(gx);
    const wz = gridToWorldZ(gy);
    const wy = Math.max(0.3, this.groundHeightAt(wx, wz));
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      p.active = true;
      p.x = wx + (Math.random() - 0.5) * 1.4;
      p.y = wy + 0.4;
      p.z = wz + (Math.random() - 0.5) * 1.4;
      p.vx = Math.cos(ang) * sp;
      p.vy = upward * (0.6 + Math.random() * 0.7);
      p.vz = Math.sin(ang) * sp;
      p.life = 0;
      p.maxLife = 0.7 + Math.random() * 0.7;
      p.scale = scale * (0.7 + Math.random() * 0.6);
      p.color.setHex(colorHex);
    }
  }

  private consumeFx() {
    while (this.sim.pendingFx.length > 0) {
      const fx = this.sim.pendingFx.shift()!;
      if (fx.kind === 'meteor') {
        this.spawnBurst(fx.gx, fx.gy, 42, 0xff6b2b, 11, 14, 1.5);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.85);
      } else if (fx.kind === 'volcano') {
        this.spawnBurst(fx.gx, fx.gy, 48, 0xff4518, 9, 17, 1.4);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.7);
      } else if (fx.kind === 'quake') {
        this.spawnBurst(fx.gx, fx.gy, 34, 0x9b8e78, 8, 7, 1.2);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.9);
      } else if (fx.kind === 'fire') {
        this.spawnBurst(fx.gx, fx.gy, 36, 0xff9326, 6, 10, 1.1);
      } else if (fx.kind === 'plague') {
        this.spawnBurst(fx.gx, fx.gy, 32, 0x7c4dff, 6, 6, 1.15);
      } else if (fx.kind === 'flood') {
        this.spawnBurst(fx.gx, fx.gy, 32, 0x5cc9f5, 9, 8, 1.1);
      } else if (fx.kind === 'bless') {
        this.spawnBurst(fx.gx, fx.gy, 26, 0xf7d36b, 3.5, 9, 0.9);
      } else if (fx.kind === 'found' || fx.kind === 'capture') {
        this.spawnBurst(fx.gx, fx.gy, 24, fx.kind === 'capture' ? 0xff4c4c : 0xf4cf6e, 5, 10, 0.9);
      }
    }
  }

  private updateParticles(dt: number) {
    let activeCount = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      _v3.set(p.x, p.y, p.z);
      _euler.set(p.life * 4, p.life * 3, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(p.scale * t);
      _mat4.compose(_v3, _quat, _scale);
      this.particleInst.setMatrixAt(activeCount, _mat4);
      this.particleInst.setColorAt(activeCount, p.color);
      activeCount++;
    }
    this.particleInst.count = activeCount;
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
  }

  private updateExplorer(dt: number, elapsed: number) {
    if (!this.explorerMode) return;

    const fwdX = -Math.sin(this.explorerYaw);
    const fwdZ = -Math.cos(this.explorerYaw);
    const rightX = Math.cos(this.explorerYaw);
    const rightZ = -Math.sin(this.explorerYaw);

    let mx = 0;
    let mz = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      mx += fwdX;
      mz += fwdZ;
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      mx -= fwdX;
      mz -= fwdZ;
    }
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      mx -= rightX;
      mz -= rightZ;
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      mx += rightX;
      mz += rightZ;
    }

    if (Math.abs(this.touchMoveX) > 0.02 || Math.abs(this.touchMoveY) > 0.02) {
      mx += fwdX * -this.touchMoveY + rightX * this.touchMoveX;
      mz += fwdZ * -this.touchMoveY + rightZ * this.touchMoveX;
    }

    const len = Math.hypot(mx, mz);
    const moving = len > 0.01;
    if (moving) {
      mx /= len;
      mz /= len;
      const moveSpeed = (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight')) ? 13 : 8.2;
      this.explorerPos.x = THREE.MathUtils.clamp(this.explorerPos.x + mx * moveSpeed * dt, -WORLD_W / 2 + 2, WORLD_W / 2 - 2);
      this.explorerPos.z = THREE.MathUtils.clamp(this.explorerPos.z + mz * moveSpeed * dt, -WORLD_H / 2 + 2, WORLD_H / 2 - 2);
      const targetRot = Math.atan2(mx, mz);
      const diff = Math.atan2(Math.sin(targetRot - this.explorerAvatar.group.rotation.y), Math.cos(targetRot - this.explorerAvatar.group.rotation.y));
      this.explorerAvatar.group.rotation.y += diff * (1 - Math.exp(-12 * dt));
    }

    const groundY = Math.max(-0.15, this.groundHeightAt(this.explorerPos.x, this.explorerPos.z));
    if (this.jumpQueued && this.explorerGrounded) {
      this.explorerVelY = 7.4;
      this.explorerGrounded = false;
      worldAudio.playJump();
    }
    this.jumpQueued = false;

    this.explorerVelY -= 19.5 * dt;
    this.explorerPos.y += this.explorerVelY * dt;
    if (this.explorerPos.y <= groundY) {
      this.explorerPos.y = groundY;
      this.explorerVelY = 0;
      this.explorerGrounded = true;
    }

    this.explorerAvatar.group.position.copy(this.explorerPos);
    const swing = moving && this.explorerGrounded ? Math.sin(elapsed * 12) * 0.55 : 0;
    this.explorerAvatar.leftLeg.rotation.x = swing;
    this.explorerAvatar.rightLeg.rotation.x = -swing;
    this.explorerAvatar.cloak.rotation.x = moving ? 0.25 + Math.sin(elapsed * 10) * 0.08 : 0.06;

    // Smooth third-person damped camera
    const camTargetX = this.explorerPos.x + Math.sin(this.explorerYaw) * Math.cos(this.explorerPitch) * this.explorerDist;
    const camTargetY = this.explorerPos.y + 1.5 + Math.sin(this.explorerPitch) * this.explorerDist;
    const camTargetZ = this.explorerPos.z + Math.cos(this.explorerYaw) * Math.cos(this.explorerPitch) * this.explorerDist;

    const dampAlpha = 1 - Math.exp(-10 * dt);
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, camTargetX, dampAlpha);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, Math.max(camTargetY, this.groundHeightAt(camTargetX, camTargetZ) + 1.2), dampAlpha);
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, camTargetZ, dampAlpha);
    this.camera.lookAt(this.explorerPos.x, this.explorerPos.y + 1.1, this.explorerPos.z);
  }

  private pushLabels(now: number) {
    if (!this.onLabelsUpdate || now - this.lastLabelPushMs < 60) return;
    this.lastLabelPushMs = now;
    const width = this.renderer.domElement.clientWidth;
    const height = this.renderer.domElement.clientHeight;
    if (!width || !height) return;

    const out: CityLabel[] = [];
    for (const c of this.sim.C) {
      const k = this.sim.kget(c.k);
      if (!k) continue;
      const wx = gridToWorldX(c.x);
      const wz = gridToWorldZ(c.y);
      const wy = Math.max(0.2, heightToElevation(this.sim.hh[this.sim.idx(c.x, c.y)])) + 2.4;
      _v3.set(wx, wy, wz);
      const dist = _v3.distanceTo(this.camera.position);
      if (!c.cap && c.k !== this.sim.sel && dist > 62) continue;

      _v3.project(this.camera);
      if (_v3.z > 1) continue;
      const sx = ((_v3.x + 1) / 2) * width;
      const sy = ((-_v3.y + 1) / 2) * height;
      if (sx < -60 || sx > width + 60 || sy < -30 || sy > height + 30) continue;

      out.push({
        id: c.id,
        name: c.name,
        kingdomName: k.name,
        color: k.col,
        pop: Math.floor(c.pop),
        isCap: c.cap,
        isSelected: c.k === this.sim.sel,
        x: sx,
        y: sy,
      });
    }
    this.onLabelsUpdate(out.slice(0, 18));
  }

  private raycastTerrain(clientX: number, clientY: number): { gx: number; gy: number; point: THREE.Vector3 } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.terrainMesh, false);
    if (!hits.length) return null;
    const pt = hits[0].point;
    const gx = worldToGridX(pt.x);
    const gy = worldToGridZ(pt.z);
    if (!this.sim.ok(gx, gy)) return null;
    return { gx, gy, point: pt };
  }

  public setTouchMove(nx: number, ny: number) {
    this.touchMoveX = THREE.MathUtils.clamp(nx, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  public triggerTouchJump() {
    if (this.explorerMode) {
      this.jumpQueued = true;
    }
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.isTitleMode) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.explorerMode) {
      if (this.explorerLookPointerId === null) {
        this.explorerLookPointerId = e.pointerId;
        this.explorerDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
      return;
    }

    // Two or more fingers -> always yield to OrbitControls pinch/pan
    if (this.activePointers.size >= 2) {
      this.pointerDown = false;
      this.controls.enabled = true;
      return;
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const toolDef = TOOLS.find((t) => t.id === this.activeTool);
    const isBrushPaint = !!toolDef?.continuous && !this.sim.allianceDraft;

    this.pointerDown = true;
    this.pointerMovedDist = 0;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (isBrushPaint) {
      this.controls.enabled = false;
      const hit = this.raycastTerrain(e.clientX, e.clientY);
      if (hit) {
        this.hoverGridX = hit.gx;
        this.hoverGridY = hit.gy;
        this.sim.applyTool(this.activeTool, hit.gx, hit.gy, true, this.customKingdomName);
        this.onStateSync?.();
      }
    }
  }

  private handlePointerMove(e: PointerEvent) {
    if (this.isTitleMode) return;
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (this.explorerMode) {
      if (this.explorerDragging && e.pointerId === this.explorerLookPointerId) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.explorerYaw -= dx * 0.0065;
        this.explorerPitch = THREE.MathUtils.clamp(this.explorerPitch + dy * 0.0055, 0.08, 1.15);
      }
      return;
    }

    if (this.activePointers.size >= 2) {
      return;
    }

    if (this.pointerDown) {
      this.pointerMovedDist += Math.hypot(e.clientX - this.lastPointerX, e.clientY - this.lastPointerY);
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }

    const hit = this.raycastTerrain(e.clientX, e.clientY);
    if (hit) {
      this.hoverGridX = hit.gx;
      this.hoverGridY = hit.gy;
      const showRing =
        !this.sim.allianceDraft &&
        (TOOLS.find((t) => t.id === this.activeTool)?.continuous || this.activeTool === 'smite');
      this.brushRing.visible = showRing;
      if (showRing) {
        const radius = (this.activeTool === 'smite' ? Math.max(this.sim.brush, 3) : this.sim.brush) * CELL_SIZE;
        this.brushRing.scale.set(radius, 1, radius);
        this.brushRing.position.set(hit.point.x, Math.max(0.16, hit.point.y + 0.16), hit.point.z);
      }

      if (this.pointerDown && TOOLS.find((t) => t.id === this.activeTool)?.continuous && !this.sim.allianceDraft) {
        this.sim.applyTool(this.activeTool, hit.gx, hit.gy, false, this.customKingdomName);
      }
    } else {
      this.brushRing.visible = false;
    }
  }

  private handlePointerUp(e: PointerEvent) {
    this.activePointers.delete(e.pointerId);
    if (e.pointerId === this.explorerLookPointerId) {
      this.explorerDragging = false;
      this.explorerLookPointerId = null;
    }
    if (!this.pointerDown) return;
    const wasClick = this.pointerMovedDist < 10;
    this.pointerDown = false;
    if (!this.explorerMode) this.controls.enabled = true;

    const toolDef = TOOLS.find((t) => t.id === this.activeTool);
    if (wasClick && (!toolDef?.continuous || this.sim.allianceDraft)) {
      const hit = this.raycastTerrain(this.lastPointerX, this.lastPointerY);
      if (hit) {
        this.sim.applyTool(this.activeTool, hit.gx, hit.gy, true, this.customKingdomName);
        this.onStateSync?.();
      }
    }
  }

  private handleWheel(e: WheelEvent) {
    if (this.explorerMode) {
      this.explorerDist = THREE.MathUtils.clamp(this.explorerDist + e.deltaY * 0.01, 5, 24);
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keysHeld.add(e.code);
    if (e.code === 'Space' && this.explorerMode && !e.repeat) {
      e.preventDefault();
      this.jumpQueued = true;
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keysHeld.delete(e.code);
  }

  private handleBlur() {
    this.keysHeld.clear();
    this.pointerDown = false;
    this.explorerDragging = false;
    if (!this.explorerMode) this.controls.enabled = true;
  }

  private handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    let lastUiVer = -1;

    const tickFrame = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastFrameMs) / 1000;
      this.lastFrameMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      const elapsed = now / 1000;

      // Advance simulation unless paused
      const simSpeed = this.isTitleMode ? 1 : this.isPaused ? 0 : this.sim.speed;
      this.simAccumulator += dt * 1000 * simSpeed;
      let steps = 0;
      while (this.simAccumulator >= 150 && steps < 6) {
        this.simAccumulator -= 150;
        this.sim.step();
        steps++;
      }
      if (this.simAccumulator > 600) this.simAccumulator = 0;

      if (this.sim.terrainDirty) this.syncTerrainAndForests();
      if (this.sim.overlayDirty) this.syncOverlay();
      this.consumeFx();

      this.syncCities(elapsed);
      this.syncUnitsAndShips(elapsed);
      this.syncAnimals(elapsed);
      this.updateParticles(dt);

      this.waterMat.userData.uTime.value = elapsed;
      this.overlayMat.uniforms.uTime.value = elapsed;

      if (this.isTitleMode) {
        const angle = elapsed * 0.08;
        this.camera.position.set(Math.sin(angle) * 76, 42, Math.cos(angle) * 76);
        this.camera.lookAt(0, 1.5, 0);
      } else if (this.explorerMode) {
        this.updateExplorer(dt, elapsed);
      } else {
        this.controls.update();
      }

      if (this.shakeTrauma > 0.001) {
        const mag = this.shakeTrauma * this.shakeTrauma * 1.4;
        this.camera.position.x += (Math.random() - 0.5) * mag;
        this.camera.position.y += (Math.random() - 0.5) * mag;
        this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.8);
      }

      this.renderer.render(this.scene, this.camera);
      this.pushLabels(now);

      if (this.sim.uiVersion !== lastUiVer) {
        lastUiVer = this.sim.uiVersion;
        this.onStateSync?.();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tickFrame);
      } else {
        this.frameId = requestAnimationFrame(tickFrame);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tickFrame);
    } else {
      this.frameId = requestAnimationFrame(tickFrame);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResizeBound);
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    dom.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    dom.removeEventListener('webglcontextlost', this.onContextLostBound);

    this.controls.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
