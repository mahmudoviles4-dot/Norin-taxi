import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ActiveJob,
  CameraMode,
  CarDamageState,
  CarId,
  CarUpgrades,
  GameMode,
  GraphicsQuality,
  HudSnapshot,
  IndicatorState,
  InputState,
  InteractPrompt,
  PlateConfig,
  RemotePlayerState,
  TimeOfDay,
  TransmissionMode,
  WeatherMode,
} from './types';
import {
  CARS_BY_ID,
  PAINT_BY_ID,
  TRAFFIC_CAR_POOL,
  TRAFFIC_PAINTS,
} from './carsData';
import { buildUzbekCar, BuiltCar } from './carBuilder';
import {
  buildUzbekistanWorld,
  BuiltWorld,
  WORLD_BOUND_X,
  WORLD_BOUND_Z,
} from './worldBuilder';
import {
  createDefaultDamage,
  getPlaceName,
  isPointOnRoadOrLot,
  NORIN_SPAWN,
  SAFE_SPAWN_POINTS,
  UZ_ROAD_SEGMENTS,
} from './uzbekistanMap';
import { EngineAudio } from './audioEngine';
import { ArticulatedHuman, buildHumanCharacter } from './humanBuilder';
import { createNameplateTexture } from './textures';
import { LocalBroadcastState } from './multiplayer';

interface HighwayTrafficCar {
  car: BuiltCar;
  segIdx: number;
  t: number;
  dir: 1 | -1;
  speed: number;
  x: number;
  z: number;
  yaw: number;
  halfWid: number;
}

interface DustParticle {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

interface RemoteEntity {
  id: string;
  name: string;
  carId: CarId;
  paintId: string;
  plateKey: string;
  car: BuiltCar;
  human: ArticulatedHuman;
  nameplate: THREE.Sprite;
  nameplateTex: THREE.CanvasTexture;
  target: RemotePlayerState;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  curSteer: number;
  curDoor: number;
  wheelSpin: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onJobStageChange?: (job: ActiveJob) => void;
  onJobComplete?: (job: ActiveJob, earnedUzs: number, bonusEarned: boolean) => void;
  onServicePaid?: (kind: 'fuel' | 'repair' | 'wash', costUzs: number, label: string) => boolean | void;
  onOpenGarage?: () => void;
  onBuyProperty?: (propertyId: string) => void;
  onNotify?: (text: string) => void;
}

export interface EngineInitOptions extends EngineCallbacks {
  container: HTMLElement;
  initialCarId: CarId;
  initialPaintId: string;
  initialPlate: PlateConfig;
  initialTransmission: TransmissionMode;
  initialUpgrades: CarUpgrades;
  initialOdometer: number;
  initialGraphicsQuality?: GraphicsQuality;
  initialSteerSensitivity?: number;
  ownedProperties: string[];
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _localPos = new THREE.Vector3();

const SKY_VERT = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  varying vec3 vWorldDir;
  void main() {
    float h = clamp(vWorldDir.y, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
    col = mix(col, uTopColor, smoothstep(0.24, 0.92, h));
    float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunAmt, 8.0) * 0.28 * uSunIntensity;
    col += uSunColor * pow(sunAmt, 190.0) * 1.45 * uSunIntensity;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function shortestAngleDiff(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class UzbekCarsEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private clock = new THREE.Clock();
  private world: BuiltWorld;
  private audio = new EngineAudio();

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private stars: THREE.Points;

  // Player Car state (starts safely on open road in NORIN DISTRICT, NAMANGAN REGION)
  private carId: CarId;
  private paintId: string;
  private plate: PlateConfig;
  private upgrades: CarUpgrades;
  private playerCar: BuiltCar;
  private px = NORIN_SPAWN.x;
  private pz = NORIN_SPAWN.z;
  private pyaw = NORIN_SPAWN.yaw;
  private vx = 0;
  private vz = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private bodyPitch = 0;
  private bodyRoll = 0;
  private rpm = 800;
  private gear = 1;
  private transmission: TransmissionMode;
  private fuel = 86;
  private health = 100;
  private damage: CarDamageState = createDefaultDamage();
  private dirt = 8;
  private odometerKm = 0;
  private cameraShake = 0;
  private lastImpactTime = 0;
  private dashUpdateAcc = 0;

  // Quality & Sensitivity
  private graphicsQuality: GraphicsQuality;
  private steerSensitivity = 1.0;

  // Walking character & door animation
  private isWalking = false;
  private doorTarget = 0;
  private doorAngle = 0;
  private playerActor: ArticulatedHuman;
  private walkX = NORIN_SPAWN.x;
  private walkY = 0;
  private walkVy = 0;
  private walkZ = NORIN_SPAWN.z;
  private walkYaw = NORIN_SPAWN.yaw;
  private isCrouching = false;
  private isSprinting = false;

  // Lights & indicators
  private headlights = false;
  private indicators: IndicatorState = 'off';
  private indicatorTimer = 0;
  private indicatorBlinkOn = false;

  // Weather & Time
  private mode: GameMode = 'title';
  private cameraMode: CameraMode = 'chase';
  private timeOfDay: TimeOfDay = 'day';
  private weather: WeatherMode = 'clear';
  private rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  private maxRainVerts = 420 * 2;

  // Active Taxi/Delivery Job & GPS Beacon
  private activeJob: ActiveJob | null = null;
  private customWaypoint: { x: number; z: number; label: string } | null = null;
  private gpsBeacon: THREE.Group;
  private gpsRing: THREE.Mesh;
  private gpsArrow: THREE.Mesh;
  private passengerNpc: ArticulatedHuman;
  private ownedProperties: string[] = [];
  private interactPrompt: InteractPrompt | null = null;
  private simTime = 0;

  // Camera
  private titlePanAngle = 0.2;
  private orbitYaw = 0.72;
  private orbitPitch = 0.24;
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Inputs
  private input: InputState = {
    throttle: 0,
    brake: 0,
    reverse: false,
    steerLeft: 0,
    steerRight: 0,
    steerAxis: 0,
    handbrake: false,
    horn: false,
    moveX: 0,
    moveY: 0,
    sprint: false,
    crouch: false,
    jump: false,
  };

  // Highway Traffic, Dust & Remote Multiplayer Players
  private traffic: HighwayTrafficCar[] = [];
  private dustPool: DustParticle[] = [];
  private dustSpawnAcc = 0;
  private remoteEntities = new Map<string, RemoteEntity>();

  // Performance FPS tracking
  private fpsFrames = 0;
  private fpsAcc = 0;
  private currentFps = 60;

  // Lifecycle
  private frameId = 0;
  private disposed = false;
  private hudEmitAcc = 0;
  private callbacks: EngineCallbacks;
  private savedGarageReturn: { x: number; z: number; yaw: number } | null = null;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  constructor(opts: EngineInitOptions) {
    this.container = opts.container;
    this.carId = opts.initialCarId;
    this.paintId = opts.initialPaintId;
    this.plate = opts.initialPlate;
    this.upgrades = opts.initialUpgrades;
    this.transmission = opts.initialTransmission;
    this.odometerKm = opts.initialOdometer;
    this.graphicsQuality = opts.initialGraphicsQuality ?? 'high';
    this.steerSensitivity = opts.initialSteerSensitivity ?? 1.0;
    this.ownedProperties = [...opts.ownedProperties];
    this.callbacks = opts;

    this.pyaw = Math.PI / 2;
    this.walkX = this.px;
    this.walkZ = this.pz;
    this.walkYaw = this.pyaw;

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      opts.container.clientWidth || window.innerWidth,
      opts.container.clientHeight || window.innerHeight
    );

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    opts.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;

    const aspect =
      (opts.container.clientWidth || window.innerWidth) /
      Math.max(1, opts.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.12, 950);

    // Procedural Atmospheric Sky Dome Shader
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTopColor: { value: new THREE.Color(0x2867b2) },
        uMidColor: { value: new THREE.Color(0x6ca9df) },
        uHorizonColor: { value: new THREE.Color(0xd7e8f5) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.55).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4d6) },
        uSunIntensity: { value: 1.0 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(860, 28, 18), this.skyMat);
    this.scene.add(this.skyMesh);

    // Night Starfield
    const starCount = 650;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85 + 0.15);
      const r = 790;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe6f0ff,
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);

    // 3-Point Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xbbe1fa, 0x8b775a, 0.88);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(this.px + 65, 90, this.pz + 60);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 75;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.024;
    this.scene.add(this.sunLight, this.sunLight.target);
    this.fillLight = new THREE.DirectionalLight(0x9bc4f2, 0.58);
    this.fillLight.position.set(-50, 35, -45);
    this.scene.add(this.fillLight);

    // Build Uzbekistan 13-Region World + Norin District
    this.world = buildUzbekistanWorld({
      isSoftwareGl: this.isSoftwareGl,
      anisotropy: this.maxAniso,
    });
    this.scene.add(this.world.group);

    // Build Player Car on guaranteed clear road position
    const spec = CARS_BY_ID[this.carId];
    const safeStart = this.findSafeSpawn(NORIN_SPAWN.x, NORIN_SPAWN.z, NORIN_SPAWN.yaw, spec.width, spec.length);
    this.px = safeStart.x;
    this.pz = safeStart.z;
    this.pyaw = safeStart.yaw;
    this.walkX = this.px;
    this.walkZ = this.pz;
    this.walkYaw = this.pyaw;

    const paint = PAINT_BY_ID[this.paintId] || PAINT_BY_ID.white;
    this.playerCar = buildUzbekCar(spec, paint, this.plate, {
      isPlayer: true,
      isSoftwareGl: this.isSoftwareGl,
      anisotropy: this.maxAniso,
    });
    this.playerCar.root.position.set(this.px, 0, this.pz);
    this.playerCar.root.rotation.y = this.pyaw;
    this.playerCar.applyDamage(this.damage);
    this.scene.add(this.playerCar.root);
    this.audio.setCar(spec);

    // Articulated Uzbek Walking Driver Character (with doppi!)
    this.playerActor = buildHumanCharacter({
      gender: 'male',
      skinHex: 0xe0ac82,
      topHex: 0x0f766e,
      pantsHex: 0x1e293b,
      shoesHex: 0x1f242c,
      hasDoppi: true,
      hasJacket: true,
      isDriver: true,
    });
    this.playerActor.root.visible = false;
    this.scene.add(this.playerActor.root);

    // Articulated Taxi Passenger NPC
    this.passengerNpc = buildHumanCharacter({
      gender: 'male',
      skinHex: 0xdca57c,
      topHex: 0xd97706,
      pantsHex: 0x334155,
      shoesHex: 0x2b241f,
      hasDoppi: false,
      hasJacket: false,
    });
    this.passengerNpc.root.visible = false;
    this.scene.add(this.passengerNpc.root);

    // 3D GPS Beacon + Floating Arrow
    this.gpsBeacon = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, 22, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 11;
    this.gpsRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.16, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    this.gpsRing.rotation.x = Math.PI / 2;
    this.gpsRing.position.y = 0.25;
    this.gpsBeacon.add(beam, this.gpsRing);
    this.gpsBeacon.visible = false;
    this.scene.add(this.gpsBeacon);

    this.gpsArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.25, 4).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    this.gpsArrow.visible = false;
    this.scene.add(this.gpsArrow);

    // Build Highway Traffic
    this.spawnTraffic();

    // Dust & Engine Smoke particle pool
    const puffGeo = new THREE.SphereGeometry(0.28, 7, 7);
    for (let i = 0; i < 34; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd9d2c5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.dustPool.push({ mesh, life: 0, maxLife: 0.9, vx: 0, vy: 0, vz: 0 });
    }

    this.initRain();
    this.applyGraphicsQuality();
    this.applyAtmosphere();

    _camPos.set(this.px - 6.8, 2.3, this.pz + 5.8);
    _camTarget.set(this.px + 2, 1.3, this.pz);
    this.camera.position.copy(_camPos);
    this.camera.lookAt(_camTarget);

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);

    this.refreshDashboardNow();
    this.emitHud();
    this.tick();
  }

  private initRain(): void {
    const count = 420;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 60;
      const ry = Math.random() * 28;
      const rz = (Math.random() - 0.5) * 60;
      pos[i * 6] = rx;
      pos[i * 6 + 1] = ry;
      pos[i * 6 + 2] = rz;
      pos[i * 6 + 3] = rx;
      pos[i * 6 + 4] = ry - 1.35;
      pos[i * 6 + 5] = rz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xcbe8ff, transparent: true, opacity: 0.46 });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.rainPositions = pos;
    this.scene.add(this.rainLines);
  }

  private applyGraphicsQuality(): void {
    const q = this.graphicsQuality;
    const dpr = window.devicePixelRatio || 1;
    let pixelRatio = 1;
    let shadows = false;
    let shadowSize = 1024;
    let far = 880;
    let envInt = 1.05;
    let rainCount = 420;

    if (q === 'low') {
      pixelRatio = Math.min(dpr, 0.9);
      shadows = false;
      shadowSize = 512;
      far = 650;
      envInt = 0.55;
      rainCount = 140;
    } else if (q === 'medium') {
      pixelRatio = Math.min(dpr, 1.25);
      shadows = !this.isSoftwareGl;
      shadowSize = 1024;
      far = 900;
      envInt = 0.85;
      rainCount = 260;
    } else if (q === 'high') {
      pixelRatio = this.isSoftwareGl ? 1 : Math.min(dpr, 1.75);
      shadows = !this.isSoftwareGl;
      shadowSize = 2048;
      far = 1280;
      envInt = 1.08;
      rainCount = 380;
    } else {
      // ultra
      pixelRatio = this.isSoftwareGl ? 1 : Math.min(dpr, 2.0);
      shadows = !this.isSoftwareGl;
      shadowSize = this.isSoftwareGl ? 1024 : 4096;
      far = 1750;
      envInt = 1.32;
      rainCount = 420;
    }

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = shadows;
    this.sunLight.castShadow = shadows;
    if (this.sunLight.shadow.mapSize.x !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
    this.skyMesh.scale.setScalar((far * 0.82) / 860);
    this.stars.scale.setScalar((far * 0.76) / 860);
    this.playerCar.setEnvIntensity(envInt);
    this.remoteEntities.forEach((re) => re.car.setEnvIntensity(envInt * 0.9));
    this.maxRainVerts = rainCount * 2;
    if (this.rainLines) {
      this.rainLines.geometry.setDrawRange(0, this.maxRainVerts);
    }
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      Math.max(1, this.container.clientHeight || window.innerHeight)
    );
  }

  private handleContextLost = (e: Event) => e.preventDefault();

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.mode === 'garage' || this.cameraMode === 'orbit') {
      this.isDraggingOrbit = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingOrbit) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.08, 0.85);
  };

  private handlePointerUp = () => {
    this.isDraggingOrbit = false;
  };

  /** Check if a vehicle footprint circle at (x, z) is free of buildings, walls, trees, and other cars */
  private isSpotClear(
    x: number,
    z: number,
    radius: number,
    opts: { ignorePlayer?: boolean; ignoreTrafficIdx?: number } = {}
  ): boolean {
    if (Math.abs(x) > WORLD_BOUND_X - radius - 4 || Math.abs(z) > WORLD_BOUND_Z - radius - 4) {
      return false;
    }
    for (const c of this.world.colliders) {
      const cx = THREE.MathUtils.clamp(x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(z, c.minZ, c.maxZ);
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) {
        return false;
      }
    }
    if (!opts.ignorePlayer && this.playerCar) {
      if (Math.hypot(x - this.px, z - this.pz) < radius + 2.4) return false;
    }
    for (let i = 0; i < this.traffic.length; i++) {
      if (i === opts.ignoreTrafficIdx) continue;
      const t = this.traffic[i];
      if (Math.hypot(x - t.x, z - t.z) < radius + t.halfWid + 1.8) return false;
    }
    for (const re of this.remoteEntities.values()) {
      if (Math.hypot(x - re.curX, z - re.curZ) < radius + 2.6) return false;
    }
    return true;
  }

  /**
   * Guaranteed collision-safe vehicle spawn resolver:
   * 1. Prefers exact desired position if clear & on road/parking apron.
   * 2. Searches concentric rings prioritizing road/parking spots, then clear open ground.
   * 3. Falls back to the nearest clear pre-verified SAFE_SPAWN_POINTS entry.
   */
  public findSafeSpawn(
    desiredX: number,
    desiredZ: number,
    desiredYaw: number,
    carWidth = 1.9,
    carLength = 4.6
  ): { x: number; z: number; yaw: number } {
    const r = Math.max(carWidth * 0.65, carLength * 0.36, 1.85);
    if (this.isSpotClear(desiredX, desiredZ, r, { ignorePlayer: true })) {
      return { x: desiredX, z: desiredZ, yaw: desiredYaw };
    }

    // Ring search prioritizing road / parking lot surfaces
    let bestClearOffroad: { x: number; z: number } | null = null;
    for (const rad of [4, 8, 12, 18, 26, 36]) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const cx = desiredX + Math.cos(a) * rad;
        const cz = desiredZ + Math.sin(a) * rad;
        if (!this.isSpotClear(cx, cz, r, { ignorePlayer: true })) continue;
        if (isPointOnRoadOrLot(cx, cz, -0.4)) {
          return { x: cx, z: cz, yaw: desiredYaw };
        }
        if (!bestClearOffroad) bestClearOffroad = { x: cx, z: cz };
      }
    }
    if (bestClearOffroad) {
      return { x: bestClearOffroad.x, z: bestClearOffroad.z, yaw: desiredYaw };
    }

    // Final guarantee: nearest clear designated road/parking/garage spawn point
    const sorted = [...SAFE_SPAWN_POINTS].sort(
      (a, b) => Math.hypot(a.x - desiredX, a.z - desiredZ) - Math.hypot(b.x - desiredX, b.z - desiredZ)
    );
    for (const sp of sorted) {
      if (this.isSpotClear(sp.x, sp.z, r, { ignorePlayer: true })) {
        return { x: sp.x, z: sp.z, yaw: sp.yaw };
      }
    }
    return { x: NORIN_SPAWN.x, z: NORIN_SPAWN.z, yaw: NORIN_SPAWN.yaw };
  }

  private spawnTraffic(): void {
    const segCount = UZ_ROAD_SEGMENTS.length;
    const numCars = 34;
    for (let i = 0; i < numCars; i++) {
      const carId = TRAFFIC_CAR_POOL[i % TRAFFIC_CAR_POOL.length];
      const spec = CARS_BY_ID[carId];
      const paint = PAINT_BY_ID[TRAFFIC_PAINTS[(i * 3) % TRAFFIC_PAINTS.length]] || PAINT_BY_ID.white;

      // Pick a verified clear spot on a road lane (skip busy intersections/spawn/other traffic!)
      let placed = false;
      let segIdx = (i * 3) % segCount;
      let dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      let t = 0.25 + ((i * 0.19) % 0.5);
      let sx = 0;
      let sz = 0;
      let syaw = 0;

      for (let attempt = 0; attempt < 24; attempt++) {
        const trySegIdx = (i * 3 + attempt) % segCount;
        const seg = UZ_ROAD_SEGMENTS[trySegIdx];
        const dx = seg.x2 - seg.x1;
        const dz = seg.z2 - seg.z1;
        const len = Math.max(12, Math.hypot(dx, dz));
        const tryT = 0.15 + (((i * 0.23 + attempt * 0.13) % 0.7));
        const nx = -dz / len;
        const nz = dx / len;
        const tryDir: 1 | -1 = (i + attempt) % 2 === 0 ? 1 : -1;
        const laneOff = Math.min(3.1, seg.width * 0.26) * tryDir;
        const tx = seg.x1 + dx * tryT + nx * laneOff;
        const tz = seg.z1 + dz * tryT + nz * laneOff;
        if (this.isSpotClear(tx, tz, spec.width * 0.7 + 1.4, { ignorePlayer: false })) {
          segIdx = trySegIdx;
          dir = tryDir;
          t = tryT;
          sx = tx;
          sz = tz;
          syaw = Math.atan2(dx * dir, dz * dir);
          placed = true;
          break;
        }
      }
      if (!placed) continue;

      const built = buildUzbekCar(
        spec,
        paint,
        { region: ['50', '01', '30', '60', '40', '80'][i % 6], series: `T ${100 + i * 37} A` },
        { isPlayer: false, isSoftwareGl: this.isSoftwareGl, anisotropy: 2 }
      );
      built.root.position.set(sx, 0, sz);
      built.root.rotation.y = syaw;
      this.scene.add(built.root);
      this.traffic.push({
        car: built,
        segIdx,
        t,
        dir,
        speed: 9.0 + (i % 5) * 2.0,
        x: sx,
        z: sz,
        yaw: syaw,
        halfWid: spec.width / 2,
      });
    }
  }

  // --- PUBLIC API ---
  public unlockAudio(): void {
    this.audio.unlock();
  }
  public setMuted(m: boolean): void {
    this.audio.setMuted(m);
  }
  public isMuted(): boolean {
    return this.audio.isMuted();
  }
  public setOwnedProperties(props: string[]): void {
    this.ownedProperties = [...props];
  }
  public setUpgrades(up: CarUpgrades): void {
    this.upgrades = up;
  }
  public setGraphicsQuality(q: GraphicsQuality): void {
    this.graphicsQuality = q;
    this.applyGraphicsQuality();
    this.applyAtmosphere();
    this.emitHud();
  }
  public setSteerSensitivity(s: number): void {
    this.steerSensitivity = THREE.MathUtils.clamp(s, 0.4, 2.2);
  }

  public setMode(next: GameMode): void {
    const spec = CARS_BY_ID[this.carId];
    if (next === 'garage' && this.mode !== 'garage') {
      this.savedGarageReturn = { x: this.px, z: this.pz, yaw: this.pyaw };
      this.vx = 0;
      this.vz = 0;
      this.isWalking = false;
      this.playerActor.root.visible = false;
      // Show car cleanly on the OPEN Norin Garage parking apron (never inside a wall/building!)
      const bay = this.findSafeSpawn(
        this.world.garageZone.x,
        this.world.garageZone.z,
        0,
        spec.width,
        spec.length
      );
      this.px = bay.x;
      this.pz = bay.z;
      this.pyaw = bay.yaw;
      this.playerCar.root.position.set(this.px, 0, this.pz);
      this.playerCar.root.rotation.y = this.pyaw;
      this.orbitYaw = 0.72;
      this.orbitPitch = 0.24;
    } else if (next === 'playing' && this.mode === 'garage') {
      const target = this.savedGarageReturn || { x: NORIN_SPAWN.x, z: NORIN_SPAWN.z, yaw: NORIN_SPAWN.yaw };
      const safe = this.findSafeSpawn(target.x, target.z, target.yaw, spec.width, spec.length);
      this.px = safe.x;
      this.pz = safe.z;
      this.pyaw = safe.yaw;
      this.playerCar.root.position.set(this.px, 0, this.pz);
      this.playerCar.root.rotation.y = this.pyaw;
      this.audio.unlock();
    } else if (next === 'playing' && this.mode === 'title') {
      this.audio.unlock();
    }
    this.mode = next;
    this.emitHud();
  }

  /** Fully repair body deformation, broken lights, windshield cracks, scratches & engine health */
  public repairCar(): void {
    this.damage = createDefaultDamage();
    this.health = 100;
    this.playerCar.applyDamage(this.damage);
    this.audio.playServiceWrench();
    this.emitHud();
  }

  public setInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public resetInput(): void {
    this.input.throttle = 0;
    this.input.brake = 0;
    this.input.reverse = false;
    this.input.steerLeft = 0;
    this.input.steerRight = 0;
    this.input.steerAxis = 0;
    this.input.handbrake = false;
    this.input.horn = false;
    this.input.moveX = 0;
    this.input.moveY = 0;
    this.input.sprint = false;
    this.input.crouch = false;
    this.input.jump = false;
  }

  public setCar(carId: CarId, paintId?: string, plate?: PlateConfig, upgrades?: CarUpgrades): void {
    this.carId = carId;
    if (paintId) this.paintId = paintId;
    if (plate) this.plate = plate;
    if (upgrades) this.upgrades = upgrades;

    const spec = CARS_BY_ID[this.carId];
    const paint = PAINT_BY_ID[this.paintId] || PAINT_BY_ID.white;

    this.scene.remove(this.playerCar.root);
    this.playerCar.dispose();

    this.playerCar = buildUzbekCar(spec, paint, this.plate, {
      isPlayer: true,
      isSoftwareGl: this.isSoftwareGl,
      anisotropy: this.maxAniso,
    });
    const safe = this.findSafeSpawn(this.px, this.pz, this.pyaw, spec.width, spec.length);
    this.px = safe.x;
    this.pz = safe.z;
    this.pyaw = safe.yaw;
    this.playerCar.root.position.set(this.px, 0, this.pz);
    this.playerCar.root.rotation.y = this.pyaw;
    this.playerCar.setDirt(this.dirt / 100);
    this.playerCar.applyDamage(this.damage);
    if (this.activeJob?.kind === 'delivery' && this.activeJob.stage === 'to_dropoff') {
      this.playerCar.setCargoVisible(true, 0xc28a49);
    }
    this.scene.add(this.playerCar.root);
    this.applyGraphicsQuality();
    this.audio.setCar(spec);
    this.gear = 1;
    this.rpm = spec.idleRpm;
    this.refreshDashboardNow();
    this.emitHud();
  }

  public setPaint(paintId: string): void {
    this.paintId = paintId;
    const paint = PAINT_BY_ID[paintId];
    if (paint) this.playerCar.setPaint(paint);
  }

  public setPlate(plate: PlateConfig): void {
    this.plate = plate;
    this.playerCar.setPlate(plate, this.maxAniso);
  }

  public setTransmission(mode: TransmissionMode): void {
    this.transmission = mode;
    this.emitHud();
  }

  public shiftGear(delta: 1 | -1): void {
    const spec = CARS_BY_ID[this.carId];
    const next = THREE.MathUtils.clamp(this.gear + delta, -1, spec.gearRatios.length);
    if (next !== this.gear) {
      this.gear = next;
      this.audio.playGearShift();
      this.refreshDashboardNow();
      this.emitHud();
    }
  }

  public toggleHeadlights(): void {
    this.headlights = !this.headlights;
    this.refreshDashboardNow();
    this.emitHud();
  }

  public setIndicators(state: IndicatorState): void {
    this.indicators = this.indicators === state ? 'off' : state;
    this.indicatorTimer = 0;
    this.indicatorBlinkOn = this.indicators !== 'off';
    if (this.indicatorBlinkOn) this.audio.playIndicatorTick(true);
    this.refreshDashboardNow();
    this.emitHud();
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'close', 'cockpit', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.refreshDashboardNow();
    this.emitHud();
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.applyAtmosphere();
    this.emitHud();
  }

  public setWeather(w: WeatherMode): void {
    this.weather = w;
    this.applyAtmosphere();
    this.emitHud();
  }

  // --- MULTIPLAYER REMOTE PLAYER API ---
  public getLocalBroadcastState(name: string): LocalBroadcastState {
    const ox = this.isWalking ? this.walkX : this.px;
    const oy = this.isWalking ? this.walkY : 0;
    const oz = this.isWalking ? this.walkZ : this.pz;
    const oyaw = this.isWalking ? this.walkYaw : this.pyaw;
    return {
      name,
      carId: this.carId,
      paintId: this.paintId,
      plateRegion: this.plate.region,
      plateSeries: this.plate.series,
      x: Number(ox.toFixed(2)),
      y: Number(oy.toFixed(2)),
      z: Number(oz.toFixed(2)),
      yaw: Number(oyaw.toFixed(3)),
      speed: Number(Math.hypot(this.vx, this.vz).toFixed(2)),
      steer: Number(this.steerAngle.toFixed(3)),
      isWalking: this.isWalking,
      crouching: this.isCrouching,
      headlights: this.headlights,
      braking: this.input.brake > 0.1 || this.input.handbrake,
      doorOpen: this.doorAngle > 0.25,
    };
  }

  public upsertRemotePlayer(p: RemotePlayerState): void {
    const safeCarId: CarId = CARS_BY_ID[p.carId] ? p.carId : 'cobalt';
    const plateKey = `${p.plateRegion}-${p.plateSeries}`;
    const existing = this.remoteEntities.get(p.id);
    if (existing) {
      existing.target = p;
      if (existing.carId !== safeCarId) {
        this.scene.remove(existing.car.root);
        existing.car.dispose();
        const spec = CARS_BY_ID[safeCarId];
        const paint = PAINT_BY_ID[p.paintId] || PAINT_BY_ID.white;
        existing.car = buildUzbekCar(
          spec,
          paint,
          { region: p.plateRegion || '01', series: p.plateSeries || 'M 001 ZZ' },
          { isPlayer: false, isSoftwareGl: this.isSoftwareGl, anisotropy: 2 }
        );
        existing.carId = safeCarId;
        existing.paintId = p.paintId;
        existing.plateKey = plateKey;
        this.scene.add(existing.car.root);
      } else {
        if (existing.paintId !== p.paintId && PAINT_BY_ID[p.paintId]) {
          existing.car.setPaint(PAINT_BY_ID[p.paintId]);
          existing.paintId = p.paintId;
        }
        if (existing.plateKey !== plateKey) {
          existing.car.setPlate({ region: p.plateRegion || '01', series: p.plateSeries || 'M 001 ZZ' }, 2);
          existing.plateKey = plateKey;
        }
      }
      if (existing.name !== p.name) {
        existing.name = p.name;
        const shortCar = CARS_BY_ID[safeCarId].name.replace('Chevrolet ', '').replace('Daewoo ', '');
        const newTex = createNameplateTexture(p.name, shortCar);
        (existing.nameplate.material as THREE.SpriteMaterial).map = newTex;
        (existing.nameplate.material as THREE.SpriteMaterial).needsUpdate = true;
        existing.nameplateTex.dispose();
        existing.nameplateTex = newTex;
      }
      return;
    }

    const spec = CARS_BY_ID[safeCarId];
    const paint = PAINT_BY_ID[p.paintId] || PAINT_BY_ID.white;
    const car = buildUzbekCar(
      spec,
      paint,
      { region: p.plateRegion || '01', series: p.plateSeries || 'M 001 ZZ' },
      { isPlayer: false, isSoftwareGl: this.isSoftwareGl, anisotropy: 2 }
    );
    car.root.position.set(p.x, 0, p.z);
    car.root.rotation.y = p.yaw;
    this.scene.add(car.root);

    const human = buildHumanCharacter({
      gender: 'male',
      skinHex: 0xdfb088,
      topHex: 0x0284c7,
      pantsHex: 0x1e293b,
      hasDoppi: true,
      hasJacket: true,
    });
    human.root.visible = p.isWalking;
    human.root.position.set(p.x, p.y || 0, p.z);
    this.scene.add(human.root);

    const shortCar = spec.name.replace('Chevrolet ', '').replace('Daewoo ', '');
    const nameplateTex = createNameplateTexture(p.name, shortCar);
    const nameplateMat = new THREE.SpriteMaterial({ map: nameplateTex, transparent: true, depthTest: false });
    const nameplate = new THREE.Sprite(nameplateMat);
    nameplate.scale.set(3.2, 0.7, 1);
    nameplate.position.set(p.x, 2.75, p.z);
    this.scene.add(nameplate);

    this.remoteEntities.set(p.id, {
      id: p.id,
      name: p.name,
      carId: safeCarId,
      paintId: p.paintId,
      plateKey,
      car,
      human,
      nameplate,
      nameplateTex,
      target: p,
      curX: p.x,
      curY: p.y || 0,
      curZ: p.z,
      curYaw: p.yaw,
      curSteer: p.steer,
      curDoor: p.doorOpen ? 0.95 : 0,
      wheelSpin: 0,
    });
  }

  public removeRemotePlayer(id: string): void {
    const e = this.remoteEntities.get(id);
    if (!e) return;
    this.scene.remove(e.car.root);
    this.scene.remove(e.human.root);
    this.scene.remove(e.nameplate);
    e.car.dispose();
    e.human.dispose();
    e.nameplateTex.dispose();
    (e.nameplate.material as THREE.SpriteMaterial).dispose();
    this.remoteEntities.delete(id);
  }

  public clearRemotePlayers(): void {
    for (const id of Array.from(this.remoteEntities.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  private applyAtmosphere(): void {
    const tod = this.timeOfDay;
    const rain = this.weather === 'rain';
    const fog = this.weather === 'fog';
    const starMat = this.stars.material as THREE.PointsMaterial;

    let fogColor = 0xb9d6ed;
    let fogDensity = fog ? 0.011 : rain ? 0.0046 : this.graphicsQuality === 'low' ? 0.0028 : 0.00145;

    if (tod === 'sunrise') {
      fogColor = rain ? 0x867c82 : 0xf0ba92;
      this.skyMat.uniforms.uTopColor.value.setHex(rain ? 0x525c73 : 0x2c4b86);
      this.skyMat.uniforms.uMidColor.value.setHex(rain ? 0x7e7984 : 0xc0828b);
      this.skyMat.uniforms.uHorizonColor.value.setHex(fogColor);
      this.skyMat.uniforms.uSunDir.value.set(0.85, 0.16, 0.35).normalize();
      this.skyMat.uniforms.uSunColor.value.setHex(0xffc985);
      this.skyMat.uniforms.uSunIntensity.value = rain ? 0.3 : 1.15;
      this.sunLight.color.setHex(0xffcf94);
      this.sunLight.intensity = rain ? 0.9 : 1.95;
      this.sunLight.position.set(this.px + 120, 34, this.pz + 45);
      this.hemiLight.color.setHex(0xf6c9a9);
      this.hemiLight.groundColor.setHex(0x6b5c4d);
      this.hemiLight.intensity = 0.78;
      this.renderer.toneMappingExposure = 1.05;
      starMat.opacity = 0.18;
      this.headlights = true;
      this.world.nightEmissiveMaterials.forEach((m) => (m.emissiveIntensity = 0.75));
      this.world.streetLampLights.forEach((l) => (l.intensity = 8));
      if (this.world.chorsuDomeLight) this.world.chorsuDomeLight.intensity = 12;
    } else if (tod === 'day') {
      fogColor = rain ? 0x6f8294 : fog ? 0xc6d0d6 : 0xcbe3f5;
      this.skyMat.uniforms.uTopColor.value.setHex(rain ? 0x4b5b6b : 0x1e60b5);
      this.skyMat.uniforms.uMidColor.value.setHex(rain ? 0x6a7d8f : 0x65a7e0);
      this.skyMat.uniforms.uHorizonColor.value.setHex(fogColor);
      this.skyMat.uniforms.uSunDir.value.set(0.45, 0.72, 0.45).normalize();
      this.skyMat.uniforms.uSunColor.value.setHex(0xfff5d9);
      this.skyMat.uniforms.uSunIntensity.value = rain || fog ? 0.2 : 1.0;
      this.sunLight.color.setHex(rain ? 0xcad8e6 : 0xfff2db);
      this.sunLight.intensity = rain ? 1.0 : fog ? 1.15 : 2.25;
      this.sunLight.position.set(this.px + 65, 92, this.pz + 60);
      this.hemiLight.color.setHex(rain ? 0x8ea4b8 : 0xbbe1fa);
      this.hemiLight.groundColor.setHex(0x8a785c);
      this.hemiLight.intensity = rain ? 0.68 : 0.88;
      this.renderer.toneMappingExposure = rain ? 0.98 : 1.08;
      starMat.opacity = 0;
      this.world.nightEmissiveMaterials.forEach((m) => (m.emissiveIntensity = rain ? 0.9 : 0.14));
      this.world.streetLampLights.forEach((l) => (l.intensity = 0));
      if (this.world.chorsuDomeLight) this.world.chorsuDomeLight.intensity = 0;
    } else if (tod === 'sunset') {
      fogColor = rain ? 0x6f5a60 : 0xe39562;
      fogDensity = fog ? 0.012 : 0.0023;
      this.skyMat.uniforms.uTopColor.value.setHex(rain ? 0x3b3545 : 0x1d356a);
      this.skyMat.uniforms.uMidColor.value.setHex(rain ? 0x695461 : 0xbc615e);
      this.skyMat.uniforms.uHorizonColor.value.setHex(fogColor);
      this.skyMat.uniforms.uSunDir.value.set(-0.82, 0.14, 0.42).normalize();
      this.skyMat.uniforms.uSunColor.value.setHex(0xff9f4a);
      this.skyMat.uniforms.uSunIntensity.value = rain ? 0.25 : 1.25;
      this.sunLight.color.setHex(0xffaa5e);
      this.sunLight.intensity = rain ? 0.95 : 2.25;
      this.sunLight.position.set(this.px - 110, 32, this.pz + 55);
      this.hemiLight.color.setHex(0xf2a684);
      this.hemiLight.groundColor.setHex(0x4d3a2f);
      this.hemiLight.intensity = 0.72;
      this.renderer.toneMappingExposure = 1.08;
      starMat.opacity = 0.28;
      this.headlights = true;
      this.world.nightEmissiveMaterials.forEach((m) => (m.emissiveIntensity = 1.5));
      this.world.streetLampLights.forEach((l) => (l.intensity = 16));
      if (this.world.chorsuDomeLight) this.world.chorsuDomeLight.intensity = 24;
    } else {
      fogColor = 0x0c1726;
      fogDensity = fog ? 0.012 : 0.003;
      this.skyMat.uniforms.uTopColor.value.setHex(0x040914);
      this.skyMat.uniforms.uMidColor.value.setHex(0x0a1628);
      this.skyMat.uniforms.uHorizonColor.value.setHex(0x162742);
      this.skyMat.uniforms.uSunDir.value.set(-0.3, 0.65, -0.5).normalize();
      this.skyMat.uniforms.uSunColor.value.setHex(0xa8c8f0);
      this.skyMat.uniforms.uSunIntensity.value = 0.28;
      this.sunLight.color.setHex(0x8bb4e8);
      this.sunLight.intensity = 0.45;
      this.sunLight.position.set(this.px - 45, 75, this.pz - 55);
      this.hemiLight.color.setHex(0x2d4870);
      this.hemiLight.groundColor.setHex(0x161412);
      this.hemiLight.intensity = 0.5;
      this.renderer.toneMappingExposure = 1.18;
      starMat.opacity = fog || rain ? 0.1 : 0.92;
      this.headlights = true;
      this.world.nightEmissiveMaterials.forEach((m) => (m.emissiveIntensity = 2.45));
      this.world.streetLampLights.forEach((l) => (l.intensity = 34));
      if (this.world.chorsuDomeLight) this.world.chorsuDomeLight.intensity = 42;
    }

    this.scene.background = new THREE.Color(fogColor);
    this.scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    if (this.rainLines) this.rainLines.visible = rain;
  }

  public teleportTo(x: number, z: number, yaw = Math.PI / 2): void {
    const spec = CARS_BY_ID[this.carId];
    const safe = this.findSafeSpawn(x, z, yaw, spec.width, spec.length);
    this.px = safe.x;
    this.pz = safe.z;
    this.pyaw = safe.yaw;
    this.vx = 0;
    this.vz = 0;
    this.isWalking = false;
    this.playerActor.root.visible = false;
    this.playerCar.root.position.set(this.px, 0, this.pz);
    this.playerCar.root.rotation.y = this.pyaw;
    this.doorTarget = 0;
    this.walkX = safe.x;
    this.walkY = 0;
    this.walkVy = 0;
    this.walkZ = safe.z;
    this.walkYaw = safe.yaw;
    this.emitHud();
  }

  public setActiveJob(job: ActiveJob | null): void {
    this.activeJob = job;
    if (job) {
      this.audio.playPhoneNotification();
      if (job.kind === 'taxi' && job.stage === 'to_pickup') {
        this.passengerNpc.root.position.set(job.pickupX, 0, job.pickupZ);
        this.passengerNpc.root.visible = true;
      } else {
        this.passengerNpc.root.visible = false;
      }
      this.playerCar.setCargoVisible(job.kind === 'delivery' && job.stage === 'to_dropoff');
    } else {
      this.passengerNpc.root.visible = false;
      this.playerCar.setCargoVisible(false);
    }
    this.emitHud();
  }

  public setCustomWaypoint(wp: { x: number; z: number; label: string } | null): void {
    this.customWaypoint = wp;
    this.emitHud();
  }

  public toggleEnterExitCar(): void {
    this.audio.unlock();
    const spec = CARS_BY_ID[this.carId];
    if (!this.isWalking) {
      if (Math.hypot(this.vx, this.vz) > 6.5) {
        this.callbacks.onNotify?.('Slow down to exit the car!');
        return;
      }
      this.vx = 0;
      this.vz = 0;
      this.isWalking = true;
      this.doorTarget = 1.05;
      this.audio.playDoorSound(true);
      const leftX = Math.cos(this.pyaw);
      const leftZ = -Math.sin(this.pyaw);
      this.walkX = this.px + leftX * (spec.width * 0.9 + 0.55);
      this.walkZ = this.pz + leftZ * (spec.width * 0.9 + 0.55);
      this.walkY = 0;
      this.walkVy = 0;
      this.walkYaw = this.pyaw;
      this.isCrouching = false;
      this.isSprinting = false;
      this.playerActor.root.position.set(this.walkX, 0, this.walkZ);
      this.playerActor.root.visible = true;
    } else {
      const dist = Math.hypot(this.walkX - this.px, this.walkZ - this.pz);
      if (dist > 5.2) {
        this.callbacks.onNotify?.('Walk closer to your car to enter.');
        return;
      }
      this.isWalking = false;
      this.doorTarget = 0;
      this.audio.playDoorSound(false);
      this.playerActor.root.visible = false;
      this.isCrouching = false;
      this.isSprinting = false;
    }
    this.emitHud();
  }

  public triggerInteract(): void {
    this.audio.unlock();
    if (!this.interactPrompt) return;
    const p = this.interactPrompt;
    switch (p.actionType) {
      case 'enter_car':
      case 'exit_car':
        this.toggleEnterExitCar();
        break;
      case 'garage':
        this.callbacks.onOpenGarage?.();
        break;
      case 'refuel': {
        const cost = p.costUzs || 95_000;
        if (this.callbacks.onServicePaid?.('fuel', cost, 'AYOQSH Full Tank') === false) break;
        this.fuel = 100;
        this.audio.playRefuelChime();
        break;
      }
      case 'repair': {
        const missing = Math.max(0, 100 - this.health);
        const cost = missing < 1 ? 0 : Math.max(50_000, Math.round((missing * 3500) / 5000) * 5000);
        if (cost === 0) {
          this.callbacks.onNotify?.('Your car is already in 100% mint condition!');
          break;
        }
        if (this.callbacks.onServicePaid?.('repair', cost, 'Avto Servis Full Repair') === false) break;
        this.repairCar();
        break;
      }
      case 'wash': {
        const cost = p.costUzs || 60_000;
        if (this.callbacks.onServicePaid?.('wash', cost, 'Avtomoyka Full Wash') === false) break;
        this.dirt = 0;
        this.playerCar.setDirt(0);
        this.audio.playRefuelChime();
        break;
      }
      case 'buy_property':
        if (p.propertyId) this.callbacks.onBuyProperty?.(p.propertyId);
        break;
      case 'pickup_taxi':
      case 'dropoff_taxi':
      case 'pickup_cargo':
      case 'dropoff_cargo':
        this.advanceActiveJob();
        break;
    }
  }

  private advanceActiveJob(): void {
    if (!this.activeJob) return;
    const job = this.activeJob;
    if (job.stage === 'to_pickup') {
      const updated: ActiveJob = { ...job, stage: 'to_dropoff' };
      this.activeJob = updated;
      if (job.kind === 'taxi') {
        this.passengerNpc.root.visible = false;
        this.doorTarget = 0.85;
        setTimeout(() => { this.doorTarget = 0; }, 900);
        this.audio.playPassengerChime();
      } else {
        this.playerCar.setCargoVisible(true, 0xc28a49);
        this.audio.playDoorSound(false);
      }
      this.callbacks.onJobStageChange?.(updated);
    } else {
      const earnedBonus = job.kind === 'delivery' && (job.timeLeftSec ?? 0) > 0;
      const total = job.payUzs + (earnedBonus ? job.bonusUzs : 0);
      this.playerCar.setCargoVisible(false);
      this.passengerNpc.root.visible = false;
      if (job.kind === 'taxi') {
        this.doorTarget = 0.85;
        setTimeout(() => { this.doorTarget = 0; }, 900);
      }
      this.audio.playCashEarned();
      const finished = { ...job };
      this.activeJob = null;
      this.callbacks.onJobComplete?.(finished, total, earnedBonus);
    }
    this.emitHud();
  }

  private getCurrentGpsTarget(): { x: number; z: number; label: string; distanceM: number } | null {
    const ox = this.isWalking ? this.walkX : this.px;
    const oz = this.isWalking ? this.walkZ : this.pz;
    if (this.activeJob) {
      const tx = this.activeJob.stage === 'to_pickup' ? this.activeJob.pickupX : this.activeJob.dropoffX;
      const tz = this.activeJob.stage === 'to_pickup' ? this.activeJob.pickupZ : this.activeJob.dropoffZ;
      const lbl = this.activeJob.stage === 'to_pickup' ? this.activeJob.pickupName : this.activeJob.dropoffName;
      return { x: tx, z: tz, label: lbl, distanceM: Math.round(Math.hypot(tx - ox, tz - oz)) };
    }
    if (this.customWaypoint) {
      return {
        x: this.customWaypoint.x,
        z: this.customWaypoint.z,
        label: this.customWaypoint.label,
        distanceM: Math.round(Math.hypot(this.customWaypoint.x - ox, this.customWaypoint.z - oz)),
      };
    }
    return null;
  }

  private updateWalking(dt: number): void {
    const joyMag = Math.hypot(this.input.moveX, this.input.moveY);
    this.isCrouching = this.input.crouch;
    this.isSprinting = this.input.sprint && !this.isCrouching;

    let fwd = 0;
    let turnRate = 0;

    if (joyMag > 0.08) {
      fwd = this.input.moveY;
      turnRate = -this.input.moveX * 2.55;
      // Gently align when strafing diagonally
      const speedMult = this.isCrouching ? 0.52 : this.isSprinting ? 1.65 : 1.0;
      const moveSpeed = 5.4 * speedMult;
      const fwdX = Math.sin(this.walkYaw);
      const fwdZ = Math.cos(this.walkYaw);
      const rightX = -Math.cos(this.walkYaw);
      const rightZ = Math.sin(this.walkYaw);
      const wx = (fwdX * this.input.moveY + rightX * this.input.moveX * 0.65) * moveSpeed * dt;
      const wz = (fwdZ * this.input.moveY + rightZ * this.input.moveX * 0.65) * moveSpeed * dt;
      this.walkYaw += turnRate * dt * 0.55;
      this.moveWalkerWithCollision(wx, wz);
      fwd = joyMag;
    } else {
      fwd = this.input.throttle - (this.input.brake || (this.input.reverse ? 1 : 0));
      const steer = Math.abs(this.input.steerAxis) > 0.05
        ? this.input.steerAxis
        : this.input.steerLeft - this.input.steerRight;
      this.walkYaw += steer * 2.75 * dt;
      const speedMult = this.isCrouching ? 0.52 : this.isSprinting ? 1.65 : 1.0;
      const moveSpeed = 5.4 * speedMult;
      const mx = Math.sin(this.walkYaw) * fwd * moveSpeed * dt;
      const mz = Math.cos(this.walkYaw) * fwd * moveSpeed * dt;
      this.moveWalkerWithCollision(mx, mz);
    }

    // Jump & gravity
    if (this.input.jump && this.walkY <= 0.001) {
      this.walkVy = 7.4;
      this.isCrouching = false;
    }
    if (this.walkY > 0 || this.walkVy > 0) {
      this.walkVy -= 20.5 * dt;
      this.walkY += this.walkVy * dt;
      if (this.walkY <= 0) {
        this.walkY = 0;
        this.walkVy = 0;
      }
    }

    this.playerActor.root.position.set(this.walkX, this.walkY, this.walkZ);
    this.playerActor.root.rotation.y = this.walkYaw;

    const moving = Math.abs(fwd) > 0.08;
    if (this.walkY > 0.06) {
      this.playerActor.animate('jump', this.simTime, 1);
    } else if (this.isCrouching) {
      this.playerActor.animate('crouch', this.simTime, moving ? 1 : 0);
    } else if (moving && this.isSprinting) {
      this.playerActor.animate('sprint', this.simTime, Math.min(1, Math.abs(fwd)));
    } else if (moving) {
      this.playerActor.animate('walk', this.simTime, Math.min(1, Math.abs(fwd)));
    } else {
      this.playerActor.animate('idle', this.simTime, 0);
    }

    this.audio.update({ active: false, rpm: 800, redlineRpm: 6000, throttle: 0, slip: 0, horn: this.input.horn });
  }

  private moveWalkerWithCollision(dx: number, dz: number): void {
    const r = 0.45;
    // Separate X and Z checks so player slides cleanly along solid walls
    const nextX = THREE.MathUtils.clamp(this.walkX + dx, -WORLD_BOUND_X, WORLD_BOUND_X);
    let blockedX = false;
    for (const c of this.world.colliders) {
      if (nextX > c.minX - r && nextX < c.maxX + r && this.walkZ > c.minZ - r && this.walkZ < c.maxZ + r) {
        blockedX = true;
        break;
      }
    }
    if (!blockedX) this.walkX = nextX;

    const nextZ = THREE.MathUtils.clamp(this.walkZ + dz, -WORLD_BOUND_Z, WORLD_BOUND_Z);
    let blockedZ = false;
    for (const c of this.world.colliders) {
      if (this.walkX > c.minX - r && this.walkX < c.maxX + r && nextZ > c.minZ - r && nextZ < c.maxZ + r) {
        blockedZ = true;
        break;
      }
    }
    if (!blockedZ) this.walkZ = nextZ;
  }

  private refreshDashboardNow(): void {
    const speedKmh = Math.round(Math.hypot(this.vx, this.vz) * 3.6);
    this.playerCar.updateDashboard({
      speedKmh,
      rpm: Math.round(this.rpm),
      redlineRpm: CARS_BY_ID[this.carId].redlineRpm,
      fuel: this.fuel,
      gearLabel: this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear),
      leftSignal: this.indicatorBlinkOn && (this.indicators === 'left' || this.indicators === 'hazard'),
      rightSignal: this.indicatorBlinkOn && (this.indicators === 'right' || this.indicators === 'hazard'),
      headlights: this.headlights,
      odometerKm: this.odometerKm,
    });
  }

  private updateDriving(dt: number): void {
    const spec = CARS_BY_ID[this.carId];
    const engMult = 1 + this.upgrades.engine * 0.14 + this.upgrades.turbo * 0.12;
    const brakeMult = 1 + this.upgrades.brakes * 0.18;
    const gripMult = 1 + this.upgrades.tires * 0.15;
    const dmgMult = Math.max(0.45, 0.58 + (this.health / 100) * 0.42 - this.damage.engine * 0.16);
    const topSpeedDmgMult = Math.max(0.55, 1 - this.damage.engine * 0.35);
    const steerPull = (this.damage.left - this.damage.right) * 0.048;

    const fwdX = Math.sin(this.pyaw);
    const fwdZ = Math.cos(this.pyaw);
    const leftX = Math.cos(this.pyaw);
    const leftZ = -Math.sin(this.pyaw);

    let vForward = this.vx * fwdX + this.vz * fwdZ;
    let vLateral = this.vx * leftX + this.vz * leftZ;
    const speedAbs = Math.abs(vForward);

    // Steering with customizable sensitivity + bent-frame pull when side is damaged
    const rawAxis = Math.abs(this.input.steerAxis) > 0.03
      ? this.input.steerAxis
      : this.input.steerLeft - this.input.steerRight;
    const rawSteer = THREE.MathUtils.clamp(rawAxis * this.steerSensitivity + (speedAbs > 2 ? steerPull : 0), -1, 1);
    const speedSteerLimit = THREE.MathUtils.lerp(0.62, 0.24, THREE.MathUtils.clamp(speedAbs / 42, 0, 1));
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, rawSteer * speedSteerLimit, 10, dt);

    const hasFuel = this.fuel > 0.2;
    let accel = 0;
    let isBraking = false;
    let isReversing = false;

    const thr = hasFuel ? this.input.throttle : 0;
    const brk = this.input.brake;
    const effAccel = spec.accelForce * engMult * dmgMult;
    const effBrake = spec.brakeForce * brakeMult;

    if (this.input.reverse && hasFuel) {
      this.gear = -1;
      isReversing = true;
      accel = -effAccel * 0.58;
    } else if (this.transmission === 'auto') {
      if (brk > 0.1 && vForward < 0.8 && thr < 0.1) {
        this.gear = -1;
        accel = -brk * effAccel * 0.58;
        isReversing = true;
      } else {
        if (this.gear <= 0 && thr > 0.05) this.gear = 1;
        if (thr > 0) {
          if (vForward < -0.5) {
            isBraking = true;
            accel = thr * effBrake;
          } else accel = thr * effAccel;
        }
        if (brk > 0 && vForward > 0.5) {
          isBraking = true;
          accel -= brk * effBrake;
        }
      }
    } else {
      if (this.gear === -1) {
        isReversing = true;
        if (thr > 0) accel = -thr * effAccel * 0.62;
        if (brk > 0) {
          isBraking = true;
          if (vForward < 0) accel += brk * effBrake;
        }
      } else if (this.gear === 0) {
        if (brk > 0) {
          isBraking = true;
          accel = -Math.sign(vForward) * brk * effBrake;
        }
      } else {
        const ratioNorm = spec.gearRatios[this.gear - 1] / spec.gearRatios[0];
        if (thr > 0) accel = thr * effAccel * (0.55 + ratioNorm * 0.55);
        if (brk > 0) {
          isBraking = true;
          accel -= Math.sign(vForward || 1) * brk * effBrake;
        }
      }
    }

    if (this.input.handbrake) {
      isBraking = true;
      vForward -= Math.sign(vForward) * Math.min(speedAbs, 14 * dt);
    }

    const drag = 0.0042 * vForward * Math.abs(vForward) + 0.45 * vForward;
    const maxSpeedMs =
      ((spec.topSpeedKmh * (1 + this.upgrades.engine * 0.08 + this.upgrades.turbo * 0.06)) / 3.6) *
      topSpeedDmgMult;
    vForward += (accel - drag) * dt;
    vForward = THREE.MathUtils.clamp(vForward, -maxSpeedMs * 0.34, maxSpeedMs);
    if (Math.abs(vForward) < 0.08 && thr === 0 && brk === 0 && !this.input.reverse) vForward = 0;

    const turnFactor = THREE.MathUtils.clamp(speedAbs / 5.2, 0, 1);
    const yawRate =
      (Math.tan(this.steerAngle) / Math.max(1.8, spec.wheelBase)) *
      vForward *
      (this.input.handbrake ? 1.55 : 1.08);
    this.pyaw += yawRate * turnFactor * (vForward >= -0.05 ? 1 : 0.9) * dt;

    const latGrip = (this.input.handbrake ? spec.grip * 0.25 : spec.grip) * gripMult;
    vLateral = THREE.MathUtils.damp(vLateral, 0, latGrip, dt);
    if (this.input.handbrake && speedAbs > 3.5) {
      vLateral += -this.steerAngle * speedAbs * 0.42 * dt;
    }

    const nFwdX = Math.sin(this.pyaw);
    const nFwdZ = Math.cos(this.pyaw);
    const nLeftX = Math.cos(this.pyaw);
    const nLeftZ = -Math.sin(this.pyaw);
    this.vx = nFwdX * vForward + nLeftX * vLateral;
    this.vz = nFwdZ * vForward + nLeftZ * vLateral;

    const dxMove = this.vx * dt;
    const dzMove = this.vz * dt;
    this.px += dxMove;
    this.pz += dzMove;
    this.odometerKm += Math.hypot(dxMove, dzMove) / 1000;

    // Fuel consumption & dirt accumulation
    if (thr > 0 && hasFuel) {
      this.fuel = Math.max(0, this.fuel - (0.015 + thr * 0.036 + (speedAbs / 50) * 0.03) * dt);
    }
    if (speedAbs > 1.2) {
      const dirtRate = this.weather === 'rain' ? 1.4 : 0.16;
      this.dirt = Math.min(100, this.dirt + dirtRate * dt);
      this.playerCar.setDirt(this.dirt / 100);
    }

    // World Bounds
    if (Math.abs(this.px) > WORLD_BOUND_X) {
      const nx = -Math.sign(this.px);
      this.px = Math.sign(this.px) * WORLD_BOUND_X;
      const vn = Math.abs(this.vx);
      this.vx *= -0.35;
      if (vn > 2.4) this.triggerImpact(vn, nx, 0);
    }
    if (Math.abs(this.pz) > WORLD_BOUND_Z) {
      const nz = -Math.sign(this.pz);
      this.pz = Math.sign(this.pz) * WORLD_BOUND_Z;
      const vn = Math.abs(this.vz);
      this.vz *= -0.35;
      if (vn > 2.4) this.triggerImpact(vn, 0, nz);
    }

    // Solid Building, Wall, Pillar, Bazaar & Tree Colliders (directional damage!)
    const carR = Math.max(spec.width * 0.56, 0.95);
    for (const col of this.world.colliders) {
      const cx = THREE.MathUtils.clamp(this.px, col.minX, col.maxX);
      const cz = THREE.MathUtils.clamp(this.pz, col.minZ, col.maxZ);
      const dx = this.px - cx;
      const dz = this.pz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < carR * carR) {
        const dist = Math.sqrt(dSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;
        const pen = carR - dist;
        this.px += nx * pen;
        this.pz += nz * pen;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= 1.38 * vn * nx;
          this.vz -= 1.38 * vn * nz;
          this.vx *= 0.68;
          this.vz *= 0.68;
          if (Math.abs(vn) > 2.2) this.triggerImpact(Math.abs(vn), nx, nz);
        }
      }
    }

    // Vehicle-to-vehicle Traffic Collisions (uses relative speed + directional damage!)
    for (const t of this.traffic) {
      const minD = carR + t.halfWid + 0.35;
      const dx = this.px - t.x;
      const dz = this.pz - t.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const dist = Math.sqrt(dSq) || 0.01;
        const nx = dx / dist;
        const nz = dz / dist;
        const pen = minD - dist;
        this.px += nx * pen;
        this.pz += nz * pen;
        const tVx = Math.sin(t.yaw) * t.speed;
        const tVz = Math.cos(t.yaw) * t.speed;
        const relVn = (this.vx - tVx) * nx + (this.vz - tVz) * nz;
        if (relVn < 0) {
          this.vx -= 1.25 * relVn * nx;
          this.vz -= 1.25 * relVn * nz;
          this.vx *= 0.78;
          this.vz *= 0.78;
          t.speed = Math.max(0, t.speed * 0.45);
          if (Math.abs(relVn) > 2.2) this.triggerImpact(Math.abs(relVn), nx, nz);
        }
      }
    }

    // Auto gearbox
    const speedKmh = speedAbs * 3.6;
    if (this.transmission === 'auto' && this.gear > 0) {
      const numGears = spec.gearRatios.length;
      const step = spec.topSpeedKmh / numGears;
      const desired = THREE.MathUtils.clamp(Math.floor(speedKmh / (step * 0.9)) + 1, 1, numGears);
      if (desired !== this.gear) {
        this.gear = desired;
        this.audio.playGearShift();
      }
    }

    const gearRatio = this.gear > 0 ? spec.gearRatios[this.gear - 1] : 3.2;
    const targetRpm =
      this.gear === 0
        ? spec.idleRpm + thr * (spec.redlineRpm - spec.idleRpm) * 0.9
        : THREE.MathUtils.clamp(
            spec.idleRpm +
              (speedAbs / (spec.wheelRadius * 2 * Math.PI)) * 60 * gearRatio * spec.finalDrive * 0.12 +
              thr * 600,
            spec.idleRpm,
            spec.redlineRpm
          );
    this.rpm = THREE.MathUtils.damp(this.rpm, targetRpm, 9, dt);

    // Visual body dynamics, rotating steering wheel, working pedals & wheel spin
    this.wheelSpin += (vForward / Math.max(0.2, spec.wheelRadius)) * dt;
    this.bodyPitch = THREE.MathUtils.damp(
      this.bodyPitch,
      THREE.MathUtils.clamp(-accel * 0.0042, -0.048, 0.045),
      8,
      dt
    );
    this.bodyRoll = THREE.MathUtils.damp(
      this.bodyRoll,
      THREE.MathUtils.clamp(vLateral * 0.011 + yawRate * 0.032, -0.065, 0.065),
      8,
      dt
    );

    this.playerCar.root.position.set(this.px, 0, this.pz);
    this.playerCar.root.rotation.y = this.pyaw;
    this.playerCar.bodyGroup.rotation.x = this.bodyPitch;
    this.playerCar.bodyGroup.rotation.z = this.bodyRoll;
    this.playerCar.steeringWheel.rotation.z = this.steerAngle * 2.85;
    this.playerCar.updatePedals(thr, brk);
    for (const piv of this.playerCar.frontWheelPivots) piv.rotation.y = this.steerAngle;
    for (const wm of this.playerCar.wheelMeshes) wm.rotation.x = this.wheelSpin;

    // Indicators
    if (this.indicators !== 'off') {
      this.indicatorTimer += dt;
      if (this.indicatorTimer >= 0.48) {
        this.indicatorTimer = 0;
        this.indicatorBlinkOn = !this.indicatorBlinkOn;
        this.audio.playIndicatorTick(this.indicatorBlinkOn);
      }
    } else this.indicatorBlinkOn = false;

    this.playerCar.setLights({
      headlights: this.headlights,
      braking: isBraking || brk > 0.1,
      reversing: isReversing || vForward < -0.35,
      leftSignal: this.indicatorBlinkOn && (this.indicators === 'left' || this.indicators === 'hazard'),
      rightSignal: this.indicatorBlinkOn && (this.indicators === 'right' || this.indicators === 'hazard'),
    });

    // Live Instrument Cluster (higher refresh rate when in first-person cockpit)
    this.dashUpdateAcc += dt;
    const dashPeriod = this.cameraMode === 'cockpit' ? 0.033 : 0.18;
    if (this.dashUpdateAcc >= dashPeriod) {
      this.dashUpdateAcc = 0;
      this.refreshDashboardNow();
    }

    const slip = Math.min(1, Math.abs(vLateral) / 6 + (this.input.handbrake && speedAbs > 4 ? 0.65 : 0));
    const smoking = this.damage.engine > 0.24 || this.health < 55;
    if (slip > 0.35 || smoking) {
      this.dustSpawnAcc += dt;
      const interval = smoking ? THREE.MathUtils.lerp(0.18, 0.06, Math.min(1, this.damage.engine)) : 0.05;
      if (this.dustSpawnAcc > interval) {
        this.dustSpawnAcc = 0;
        if (smoking) {
          const zOff = spec.length * 0.38;
          const smokeHex = this.damage.engine > 0.62 ? 0x26262a : this.damage.engine > 0.4 ? 0x60646c : 0xc8ccd2;
          this.spawnDust(this.px + nFwdX * zOff, this.pz + nFwdZ * zOff, -this.vx * 0.12, -this.vz * 0.12, smokeHex, spec.bodyHeight * 0.56);
        } else {
          const zOff = -spec.length * 0.33;
          this.spawnDust(this.px + nFwdX * zOff, this.pz + nFwdZ * zOff, -this.vx * 0.1, -this.vz * 0.1, 0xd9d2c5, 0.25);
        }
      }
    }

    this.audio.update({
      active: this.mode === 'playing',
      rpm: this.rpm,
      redlineRpm: spec.redlineRpm,
      throttle: thr,
      slip,
      horn: this.input.horn,
    });
  }

  private spawnDust(x: number, z: number, vx: number, vz: number, colorHex = 0xd9d2c5, startY = 0.25): void {
    const p = this.dustPool.find((d) => d.life <= 0);
    if (!p) return;
    p.life = p.maxLife;
    p.vx = vx + (Math.random() - 0.5) * 1.1;
    p.vy = startY > 0.4 ? 1.5 + Math.random() * 1.2 : 0.6 + Math.random() * 0.9;
    p.vz = vz + (Math.random() - 0.5) * 1.1;
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    p.mesh.position.set(x, startY, z);
    p.mesh.scale.setScalar(startY > 0.4 ? 0.65 : 0.5);
    p.mesh.visible = true;
  }

  private triggerImpact(intensity: number, worldNormalX = 0, worldNormalZ = 0): void {
    const now = performance.now();
    if (now - this.lastImpactTime < 200) return;
    this.lastImpactTime = now;
    this.cameraShake = Math.min(0.48, this.cameraShake + intensity * 0.032);
    this.applyCrashDamage(intensity, worldNormalX, worldNormalZ);
    this.audio.playCrash(Math.min(1, intensity / 18));
  }

  /** Apply speed- & direction-accurate deformation to front/rear/left/right, lights, windshield & engine */
  public applyCrashDamage(impactSpeed: number, worldNormalX: number, worldNormalZ: number): void {
    // Normalize severity: 2.2 m/s (8 km/h) = minor scratch, 10 m/s (36 km/h) = medium, 18+ m/s (65+ km/h) = severe
    const sev = THREE.MathUtils.clamp((impactSpeed - 1.8) / 22, 0.04, 0.72);

    // Express incoming obstacle push normal in car-local frame (+Z forward, +X left)
    const fwdX = Math.sin(this.pyaw);
    const fwdZ = Math.cos(this.pyaw);
    const leftX = Math.cos(this.pyaw);
    const leftZ = -Math.sin(this.pyaw);
    const localFwd = worldNormalX * fwdX + worldNormalZ * fwdZ;   // < 0 means hit FRONT of car!
    const localLeft = worldNormalX * leftX + worldNormalZ * leftZ; // < 0 means hit LEFT (+X) side!

    const d = this.damage;
    d.scratches = Math.min(1, d.scratches + sev * 0.65);

    if (localFwd < -0.35) {
      // Front impact (bumper, hood, grille, headlights, windshield, engine)
      d.front = Math.min(1, d.front + sev * 1.15);
      d.engine = Math.min(1, d.engine + sev * 0.85);
      if (d.front > 0.28 || impactSpeed > 11) {
        d.windshield = Math.min(1, d.windshield + sev * 0.9);
      }
      if (d.front > 0.32) {
        if (localLeft <= 0.25) d.headlightLeftBroken = true;
        if (localLeft >= -0.25) d.headlightRightBroken = true;
      }
    } else if (localFwd > 0.35) {
      // Rear impact (rear bumper, trunk/tailgate, taillights)
      d.rear = Math.min(1, d.rear + sev * 1.15);
      if (d.rear > 0.32) {
        if (localLeft <= 0.25) d.taillightLeftBroken = true;
        if (localLeft >= -0.25) d.taillightRightBroken = true;
      }
    }

    if (localLeft < -0.35) {
      // Hit on driver LEFT (+X) side
      d.left = Math.min(1, d.left + sev * 1.1);
      if (d.left > 0.48) d.windshield = Math.min(1, d.windshield + sev * 0.35);
    } else if (localLeft > 0.35) {
      // Hit on passenger RIGHT (-X) side
      d.right = Math.min(1, d.right + sev * 1.1);
      if (d.right > 0.48) d.windshield = Math.min(1, d.windshield + sev * 0.35);
    }

    // Recompute composite vehicle health (15..100)
    const loss =
      d.front * 28 +
      d.rear * 18 +
      d.left * 14 +
      d.right * 14 +
      d.engine * 22 +
      d.windshield * 8 +
      (d.headlightLeftBroken ? 3 : 0) +
      (d.headlightRightBroken ? 3 : 0) +
      (d.taillightLeftBroken ? 2 : 0) +
      (d.taillightRightBroken ? 2 : 0);
    this.health = Math.max(12, Math.round(100 - Math.min(88, loss)));

    this.playerCar.applyDamage(d);
    this.emitHud();
  }

  private updateInteractAndObjectives(dt: number): void {
    if (
      this.activeJob?.kind === 'delivery' &&
      this.activeJob.stage === 'to_dropoff' &&
      this.activeJob.timeLeftSec !== undefined
    ) {
      this.activeJob.timeLeftSec = Math.max(0, this.activeJob.timeLeftSec - dt);
    }

    const ox = this.isWalking ? this.walkX : this.px;
    const oz = this.isWalking ? this.walkZ : this.pz;
    const speed = this.isWalking ? 0 : Math.hypot(this.vx, this.vz);
    let prompt: InteractPrompt | null = null;

    if (this.activeJob) {
      const tx = this.activeJob.stage === 'to_pickup' ? this.activeJob.pickupX : this.activeJob.dropoffX;
      const tz = this.activeJob.stage === 'to_pickup' ? this.activeJob.pickupZ : this.activeJob.dropoffZ;
      const d = Math.hypot(ox - tx, oz - tz);
      if (d < 8.5) {
        if (this.activeJob.stage === 'to_pickup') {
          prompt = {
            label:
              this.activeJob.kind === 'taxi'
                ? `Pick up ${this.activeJob.passengerName}`
                : `Load ${this.activeJob.label}`,
            sublabel: this.activeJob.pickupName,
            actionType: this.activeJob.kind === 'taxi' ? 'pickup_taxi' : 'pickup_cargo',
          };
          if (speed < 2.2 && d < 6.0) this.advanceActiveJob();
        } else {
          prompt = {
            label:
              this.activeJob.kind === 'taxi'
                ? `Drop off ${this.activeJob.passengerName}`
                : `Deliver ${this.activeJob.label}`,
            sublabel: this.activeJob.dropoffName,
            actionType: this.activeJob.kind === 'taxi' ? 'dropoff_taxi' : 'dropoff_cargo',
          };
          if (speed < 2.2 && d < 6.5) this.advanceActiveJob();
        }
      }
    }

    if (!prompt && this.isWalking && Math.hypot(this.walkX - this.px, this.walkZ - this.pz) < 4.5) {
      prompt = { label: 'Enter Car', sublabel: CARS_BY_ID[this.carId].name, actionType: 'enter_car' };
    }

    if (!prompt) {
      for (const s of this.world.services) {
        if (Math.hypot(ox - s.x, oz - s.z) < s.radius) {
          if (s.kind === 'fuel') {
            prompt = { label: 'Refuel Tank', sublabel: s.name, costUzs: s.costUzs, actionType: 'refuel' };
          } else if (s.kind === 'repair') {
            const missing = Math.max(0, 100 - this.health);
            const repairCost = missing < 1 ? 0 : Math.max(50_000, Math.round((missing * 3500) / 5000) * 5000);
            prompt = {
              label: repairCost === 0 ? 'Car Healthy (100%)' : 'Repair Car',
              sublabel: `${Math.round(this.health)}% health · ${s.name}`,
              costUzs: repairCost > 0 ? repairCost : undefined,
              actionType: 'repair',
            };
          } else if (s.kind === 'wash') {
            prompt = {
              label: 'Wash Car',
              sublabel: `${Math.round(100 - this.dirt)}% clean`,
              costUzs: s.costUzs,
              actionType: 'wash',
            };
          } else if (s.kind === 'garage') {
            prompt = { label: 'Open Garage', sublabel: s.name, actionType: 'garage' };
          } else if (
            s.kind === 'property' &&
            s.propertyId &&
            !this.ownedProperties.includes(s.propertyId)
          ) {
            prompt = {
              label: 'Buy Property',
              sublabel: s.name,
              costUzs: s.costUzs,
              actionType: 'buy_property',
              propertyId: s.propertyId,
            };
          }
          break;
        }
      }
    }

    this.interactPrompt = prompt;

    const target = this.getCurrentGpsTarget();
    if (target && this.mode === 'playing') {
      this.gpsBeacon.visible = true;
      this.gpsBeacon.position.set(target.x, 0, target.z);
      this.gpsRing.scale.setScalar(1 + Math.sin(this.simTime * 4) * 0.12);

      this.gpsArrow.visible = target.distanceM > 12;
      const dx = target.x - ox;
      const dz = target.z - oz;
      this.gpsArrow.position.set(ox, this.isWalking ? 2.55 : 3.2, oz);
      this.gpsArrow.rotation.y = Math.atan2(dx, dz);
    } else {
      this.gpsBeacon.visible = false;
      this.gpsArrow.visible = false;
    }

    if (this.passengerNpc.root.visible) {
      this.passengerNpc.root.rotation.y = Math.atan2(ox - this.passengerNpc.root.position.x, oz - this.passengerNpc.root.position.z);
      this.passengerNpc.animate('wave', this.simTime, 1);
    }
  }

  private updateRemotePlayers(dt: number): void {
    const k = 1 - Math.exp(-10 * dt);
    this.remoteEntities.forEach((re) => {
      const t = re.target;
      re.curX = THREE.MathUtils.lerp(re.curX, t.x, k);
      re.curY = THREE.MathUtils.lerp(re.curY, t.y || 0, k);
      re.curZ = THREE.MathUtils.lerp(re.curZ, t.z, k);
      re.curYaw += shortestAngleDiff(re.curYaw, t.yaw) * k;
      re.curSteer = THREE.MathUtils.lerp(re.curSteer, t.steer || 0, k);
      re.curDoor = THREE.MathUtils.lerp(re.curDoor, t.doorOpen ? 0.95 : 0, k);

      if (t.isWalking) {
        re.human.root.visible = true;
        re.human.root.position.set(re.curX, re.curY, re.curZ);
        re.human.root.rotation.y = re.curYaw;
        const moving = Math.hypot(t.x - re.curX, t.z - re.curZ) > 0.04;
        if (re.curY > 0.08) re.human.animate('jump', this.simTime, 1);
        else if (t.crouching) re.human.animate('crouch', this.simTime, moving ? 1 : 0);
        else re.human.animate(moving ? 'walk' : 'idle', this.simTime, moving ? 0.9 : 0);
        re.nameplate.position.set(re.curX, re.curY + 2.35, re.curZ);
      } else {
        re.human.root.visible = false;
        re.car.root.position.set(re.curX, 0, re.curZ);
        re.car.root.rotation.y = re.curYaw;
        re.wheelSpin += (t.speed / Math.max(0.2, CARS_BY_ID[re.carId].wheelRadius)) * dt;
        for (const piv of re.car.frontWheelPivots) piv.rotation.y = re.curSteer;
        for (const wm of re.car.wheelMeshes) wm.rotation.x = re.wheelSpin;
        re.car.setDoorAngle(re.curDoor);
        re.car.setLights({
          headlights: t.headlights,
          braking: t.braking,
          reversing: t.speed < -0.5,
          leftSignal: false,
          rightSignal: false,
        });
        re.nameplate.position.set(re.curX, CARS_BY_ID[re.carId].bodyHeight + 1.05, re.curZ);
      }
    });
  }

  private updateWorldLife(dt: number): void {
    // Articulated Uzbek Pedestrians strolling along Norin sidewalks
    for (const p of this.world.pedestrians) {
      p.t += (dt * p.speed * p.dir) / Math.max(4, Math.hypot(p.x2 - p.x1, p.z2 - p.z1));
      if (p.t >= 1) {
        p.t = 1;
        p.dir = -1;
      }
      if (p.t <= 0) {
        p.t = 0;
        p.dir = 1;
      }
      const x = THREE.MathUtils.lerp(p.x1, p.x2, p.t);
      const z = THREE.MathUtils.lerp(p.z1, p.z2, p.t);
      p.human.root.position.set(x, 0, z);
      p.human.root.rotation.y = Math.atan2((p.x2 - p.x1) * p.dir, (p.z2 - p.z1) * p.dir);
      p.human.animate('walk', this.simTime + p.x1 * 0.35, 0.8);
    }

    // Traffic lights cycling Red -> Yellow -> Green
    for (const tl of this.world.trafficLights) {
      const ph = (this.simTime + tl.phaseOffset) % 12;
      tl.redMat.color.setHex(ph < 5 ? 0xef4444 : 0x3f3f46);
      tl.yellowMat.color.setHex(ph >= 5 && ph < 6.5 ? 0xfbbf24 : 0x3f3f46);
      tl.greenMat.color.setHex(ph >= 6.5 ? 0x22c55e : 0x3f3f46);
    }

    // Highway AI Traffic cars
    const lightsOn = this.timeOfDay !== 'day' || this.weather === 'rain';
    for (const t of this.traffic) {
      const seg = UZ_ROAD_SEGMENTS[t.segIdx];
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const len = Math.max(10, Math.hypot(dx, dz));
      t.t += (t.speed * t.dir * dt) / len;
      if (t.t >= 0.96) {
        t.t = 0.96;
        t.dir = -1;
      }
      if (t.t <= 0.04) {
        t.t = 0.04;
        t.dir = 1;
      }
      const nx = -dz / len;
      const nz = dx / len;
      const laneOff = 3.0 * t.dir;
      t.x = seg.x1 + dx * t.t + nx * laneOff;
      t.z = seg.z1 + dz * t.t + nz * laneOff;
      t.yaw = Math.atan2(dx * t.dir, dz * t.dir);
      t.car.root.position.set(t.x, 0, t.z);
      t.car.root.rotation.y = t.yaw;
      for (const wm of t.car.wheelMeshes) wm.rotation.x += t.speed * dt * 3.0;
      t.car.setLights({
        headlights: lightsOn,
        braking: false,
        reversing: false,
        leftSignal: false,
        rightSignal: false,
      });
    }

    // Rain around player
    if (this.rainLines && this.rainPositions && this.weather === 'rain') {
      const cx = this.isWalking ? this.walkX : this.px;
      const cz = this.isWalking ? this.walkZ : this.pz;
      this.rainLines.position.set(cx, 0, cz);
      const vertsToUpdate = Math.min(this.rainPositions.length, this.maxRainVerts * 3);
      for (let i = 0; i < vertsToUpdate; i += 6) {
        this.rainPositions[i + 1] -= 32 * dt;
        this.rainPositions[i + 4] -= 32 * dt;
        if (this.rainPositions[i + 1] < 0) {
          this.rainPositions[i + 1] = 28;
          this.rainPositions[i + 4] = 26.6;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Dust puffs
    for (const p of this.dustPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const k = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(0.55 + k * 2.0);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.4;
    }
  }

  private updateCamera(dt: number): void {
    const spec = CARS_BY_ID[this.carId];

    if (this.mode === 'title') {
      this.titlePanAngle += dt * 0.16;
      const ang = this.pyaw + Math.PI + 0.5 + Math.sin(this.titlePanAngle) * 0.55;
      _desiredCamPos.set(
        this.px + Math.sin(ang) * 7.8,
        2.4 + Math.sin(this.titlePanAngle * 0.7) * 0.3,
        this.pz + Math.cos(ang) * 7.8
      );
      _desiredLook.set(this.px, 1.25, this.pz);
      _camPos.lerp(_desiredCamPos, 1 - Math.exp(-3 * dt));
      _camTarget.lerp(_desiredLook, 1 - Math.exp(-4 * dt));
      this.camera.position.copy(_camPos);
      this.camera.lookAt(_camTarget);
      this.skyMesh.position.copy(this.camera.position);
      this.stars.position.copy(this.camera.position);
      return;
    }

    if (this.mode === 'garage' || this.cameraMode === 'orbit') {
      if (!this.isDraggingOrbit && this.mode === 'garage') this.orbitYaw += dt * 0.25;
      const d = Math.max(5.8, spec.length * 1.48);
      _desiredCamPos.set(
        this.px + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * d,
        Math.max(0.85, Math.sin(this.orbitPitch) * d + 0.7),
        this.pz + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * d
      );
      _desiredLook.set(this.px, spec.bodyHeight * 0.55, this.pz);
      _camPos.lerp(_desiredCamPos, 1 - Math.exp(-8 * dt));
      _camTarget.lerp(_desiredLook, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(_camPos);
      this.camera.lookAt(_camTarget);
      this.skyMesh.position.copy(this.camera.position);
      this.stars.position.copy(this.camera.position);
      return;
    }

    if (this.isWalking) {
      const fx = Math.sin(this.walkYaw);
      const fz = Math.cos(this.walkYaw);
      const camH = this.isCrouching ? 1.85 : 2.38;
      _desiredCamPos.set(this.walkX - fx * 4.5, this.walkY + camH, this.walkZ - fz * 4.5);
      _desiredLook.set(this.walkX + fx * 2.6, this.walkY + (this.isCrouching ? 0.95 : 1.38), this.walkZ + fz * 2.6);
      _camPos.lerp(_desiredCamPos, 1 - Math.exp(-8 * dt));
      _camTarget.lerp(_desiredLook, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(_camPos);
      this.camera.lookAt(_camTarget);
      this.skyMesh.position.copy(this.camera.position);
      this.stars.position.copy(this.camera.position);
      return;
    }

    const fwdX = Math.sin(this.pyaw);
    const fwdZ = Math.cos(this.pyaw);
    const speed = Math.hypot(this.vx, this.vz);

    if (this.cameraMode === 'cockpit') {
      const [ox, oy, oz] = spec.cockpitOffset;
      _localPos.set(Math.abs(ox), oy + 0.02, oz - 0.04).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.pyaw);
      this.camera.position.set(
        this.px + _localPos.x,
        _localPos.y + this.bodyPitch * 0.25,
        this.pz + _localPos.z
      );
      _desiredLook.set(
        this.camera.position.x + fwdX * 18,
        this.camera.position.y - 1.15 + this.bodyPitch * 2.2,
        this.camera.position.z + fwdZ * 18
      );
      this.camera.lookAt(_desiredLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 64 + THREE.MathUtils.clamp(speed * 0.14, 0, 6), 5, dt);
      this.camera.updateProjectionMatrix();
      this.skyMesh.position.copy(this.camera.position);
      this.stars.position.copy(this.camera.position);
      return;
    }

    const dist = this.cameraMode === 'close' ? spec.length * 1.45 : spec.length * 1.98 + speed * 0.04;
    const h = this.cameraMode === 'close' ? spec.bodyHeight * 1.25 + 0.5 : spec.bodyHeight * 1.48 + 1.05;
    _desiredCamPos.set(this.px - fwdX * dist, h, this.pz - fwdZ * dist);
    _desiredLook.set(this.px + fwdX * 4.5, spec.bodyHeight * 0.72, this.pz + fwdZ * 4.5);
    _camPos.lerp(_desiredCamPos, 1 - Math.exp(-7.5 * dt));
    _camTarget.lerp(_desiredLook, 1 - Math.exp(-10 * dt));
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    this.camera.position.set(
      _camPos.x + (Math.random() - 0.5) * this.cameraShake,
      _camPos.y + (Math.random() - 0.5) * this.cameraShake * 0.7,
      _camPos.z
    );
    this.camera.lookAt(_camTarget);
    this.camera.fov = THREE.MathUtils.damp(
      this.camera.fov,
      58 + THREE.MathUtils.clamp(speed * 0.32, 0, 13),
      5,
      dt
    );
    this.camera.updateProjectionMatrix();
    this.skyMesh.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);
  }

  private emitHud(): void {
    const spec = CARS_BY_ID[this.carId];
    const ox = this.isWalking ? this.walkX : this.px;
    const oz = this.isWalking ? this.walkZ : this.pz;
    const place = getPlaceName(ox, oz);
    this.callbacks.onHudUpdate({
      speedKmh: this.isWalking ? 0 : Math.round(Math.hypot(this.vx, this.vz) * 3.6),
      rpm: Math.round(this.rpm),
      redlineRpm: spec.redlineRpm,
      gear: this.gear,
      gearLabel: this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear),
      transmission: this.transmission,
      fuel: this.fuel,
      health: this.health,
      damage: { ...this.damage },
      dirt: this.dirt,
      odometerKm: this.odometerKm,
      headlights: this.headlights,
      indicators: this.indicators,
      indicatorBlinkOn: this.indicatorBlinkOn,
      handbrake: this.input.handbrake,
      isBraking: this.input.brake > 0.1 || this.input.handbrake,
      isWalking: this.isWalking,
      isCrouching: this.isCrouching,
      isSprinting: this.isSprinting,
      doorOpen: this.doorAngle > 0.25,
      weather: this.weather,
      graphicsQuality: this.graphicsQuality,
      districtName: place.district,
      regionName: place.region,
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      carId: this.carId,
      playerPos: { x: ox, z: oz, yaw: this.isWalking ? this.walkYaw : this.pyaw },
      carPos: { x: this.px, z: this.pz, yaw: this.pyaw },
      traffic: this.traffic.map((t) => ({ x: t.x, z: t.z, yaw: t.yaw })),
      remotePlayers: Array.from(this.remoteEntities.values()).map((re) => ({
        x: re.curX,
        z: re.curZ,
        yaw: re.curYaw,
        label: re.name,
      })),
      gpsTarget: this.getCurrentGpsTarget(),
      interactPrompt: this.interactPrompt,
      activeJob: this.activeJob ? { ...this.activeJob } : null,
      fps: this.currentFps,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.simTime += dt;

    // Smooth FPS counter
    if (rawDt > 0.0001) {
      this.fpsFrames++;
      this.fpsAcc += rawDt;
      if (this.fpsAcc >= 0.5) {
        this.currentFps = Math.min(120, Math.round(this.fpsFrames / this.fpsAcc));
        this.fpsFrames = 0;
        this.fpsAcc = 0;
      }
    }

    // Smoothly swing hinged driver door open/closed
    this.doorAngle = THREE.MathUtils.damp(this.doorAngle, this.doorTarget, 8, dt);
    this.playerCar.setDoorAngle(this.doorAngle);

    if (this.mode === 'playing') {
      if (this.isWalking) this.updateWalking(dt);
      else this.updateDriving(dt);
      this.updateInteractAndObjectives(dt);
      this.updateWorldLife(dt);
      this.updateRemotePlayers(dt);
    } else if (this.mode === 'title') {
      this.updateWorldLife(dt * 0.8);
      this.audio.update({ active: false, rpm: 800, redlineRpm: 6000, throttle: 0, slip: 0, horn: false });
    } else {
      this.audio.update({ active: false, rpm: 800, redlineRpm: 6000, throttle: 0, slip: 0, horn: false });
    }

    if (!this.isSoftwareGl && this.sunLight.castShadow) {
      const fx = this.isWalking ? this.walkX : this.px;
      const fz = this.isWalking ? this.walkZ : this.pz;
      this.sunLight.target.position.set(fx, 0, fz);
      if (this.timeOfDay === 'day') this.sunLight.position.set(fx + 65, 92, fz + 60);
      else if (this.timeOfDay === 'sunrise') this.sunLight.position.set(fx + 120, 34, fz + 45);
      else if (this.timeOfDay === 'sunset') this.sunLight.position.set(fx - 110, 32, fz + 55);
      else this.sunLight.position.set(fx - 45, 75, fz - 55);
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.08) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.clearRemotePlayers();
    this.audio.dispose();
    this.playerCar.dispose();
    this.playerActor.dispose();
    this.passengerNpc.dispose();
    this.traffic.forEach((t) => t.car.dispose());
    this.world.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.stars.geometry.dispose();
    (this.stars.material as THREE.PointsMaterial).dispose();
    if (this.rainLines) {
      this.rainLines.geometry.dispose();
      (this.rainLines.material as THREE.LineBasicMaterial).dispose();
    }
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
