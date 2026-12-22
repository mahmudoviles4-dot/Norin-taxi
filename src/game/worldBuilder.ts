import * as THREE from 'three';
import { ServiceZone, WorldCollider } from './types';
import {
  createApartmentFacadeTexture,
  createAsphaltPBR,
  createChorsuDomeTexture,
  createDesertTexture,
  createFarmFieldTexture,
  createGarageFloorTexture,
  createGasPriceBoardTexture,
  createGlassTowerTexture,
  createGrassTexture,
  createMahallaWallTexture,
  createRoadSignTexture,
  createRoofTileTexture,
  createSidewalkTexture,
  createUzbekFlagTexture,
  createWoodGateTexture,
} from './textures';
import {
  EXTRA_VILLAGES,
  isPointOnRoadOrLot,
  NORIN_CENTER,
  PARKING_LOTS,
  PROPERTIES,
  UZ_ROAD_SEGMENTS,
  UZBEKISTAN_REGIONS,
  WORLD_BOUNDS,
} from './uzbekistanMap';
import { ArticulatedHuman, buildHumanCharacter } from './humanBuilder';

export const WORLD_BOUND_X = WORLD_BOUNDS.x;
export const WORLD_BOUND_Z = WORLD_BOUNDS.z;
export const ROAD_COORDS = [820, 860, 900, 940];
export const ROAD_WIDTH = 12;
export const LANE_OFFSET = 3.1;
export const WORLD_BOUND = WORLD_BOUNDS.x;

export interface PedestrianActor {
  human: ArticulatedHuman;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  t: number;
  dir: 1 | -1;
  speed: number;
}

export interface TrafficLightRig {
  redMat: THREE.MeshBasicMaterial;
  yellowMat: THREE.MeshBasicMaterial;
  greenMat: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

export interface BuiltWorld {
  group: THREE.Group;
  colliders: WorldCollider[];
  services: ServiceZone[];
  gasStations: ServiceZone[];
  garageZone: { x: number; z: number; radius: number };
  nightEmissiveMaterials: THREE.MeshStandardMaterial[];
  streetLampLights: THREE.PointLight[];
  chorsuDomeLight?: THREE.PointLight;
  pedestrians: PedestrianActor[];
  trafficLights: TrafficLightRig[];
  dispose: () => void;
}

/** Build a true rectangular hipped roof matching exact (w, d) footprint with overhang */
function makeHippedRoofGeometry(w: number, d: number, height: number, overhang = 0.45): THREE.BufferGeometry {
  const hw = w / 2 + overhang;
  const hd = d / 2 + overhang;
  const ridgeHalf = Math.max(0.2, Math.abs(w - d) / 2);
  const alongX = w >= d;

  const r1: [number, number, number] = alongX ? [-ridgeHalf, height, 0] : [0, height, -ridgeHalf];
  const r2: [number, number, number] = alongX ? [ridgeHalf, height, 0] : [0, height, ridgeHalf];

  const fl: [number, number, number] = [-hw, 0, hd];
  const fr: [number, number, number] = [hw, 0, hd];
  const br: [number, number, number] = [hw, 0, -hd];
  const bl: [number, number, number] = [-hw, 0, -hd];

  const tris = alongX
    ? [
        ...fl, ...fr, ...r2, ...fl, ...r2, ...r1,
        ...br, ...bl, ...r1, ...br, ...r1, ...r2,
        ...bl, ...fl, ...r1,
        ...fr, ...br, ...r2,
      ]
    : [
        ...bl, ...fl, ...r2, ...bl, ...r2, ...r1,
        ...fr, ...br, ...r1, ...fr, ...r1, ...r2,
        ...fl, ...fr, ...r2,
        ...br, ...bl, ...r1,
      ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildUzbekistanWorld(options: {
  isSoftwareGl?: boolean;
  anisotropy?: number;
} = {}): BuiltWorld {
  const { isSoftwareGl = false, anisotropy = 8 } = options;
  const group = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const services: ServiceZone[] = [];
  const gasStations: ServiceZone[] = [];
  const nightEmissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const streetLampLights: THREE.PointLight[] = [];
  const pedestrians: PedestrianActor[] = [];
  const trafficLights: TrafficLightRig[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };

  const addCollider = (
    cx: number,
    cz: number,
    sx: number,
    sz: number,
    height: number,
    kind: WorldCollider['kind'] = 'building'
  ) => {
    colliders.push({
      minX: cx - sx / 2,
      maxX: cx + sx / 2,
      minZ: cz - sz / 2,
      maxZ: cz + sz / 2,
      height,
      kind,
    });
  };

  const hitsAnyCollider = (x: number, z: number, pad = 2.0): boolean => {
    for (const c of colliders) {
      if (x >= c.minX - pad && x <= c.maxX + pad && z >= c.minZ - pad && z <= c.maxZ + pad) {
        return true;
      }
    }
    return false;
  };

  // --- Shared High-Quality PBR Textures & Materials ---
  const asphaltPBR = createAsphaltPBR(anisotropy);
  trackTex(asphaltPBR.map);
  trackTex(asphaltPBR.bumpMap);
  asphaltPBR.map.repeat.set(1, 16);
  asphaltPBR.bumpMap.repeat.set(1, 16);

  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltPBR.map,
    bumpMap: asphaltPBR.bumpMap,
    bumpScale: 0.04,
    roughness: 0.84,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const asphaltVillageMat = new THREE.MeshStandardMaterial({
    color: 0x353b42,
    bumpMap: asphaltPBR.bumpMap,
    bumpScale: 0.03,
    roughness: 0.88,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const parkingLotMat = new THREE.MeshStandardMaterial({
    color: 0x3d444d,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xbcb3a4, roughness: 0.88 });
  const sidewalkTex = trackTex(createSidewalkTexture(anisotropy));
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.86 });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0x7e766b, roughness: 0.92 });
  const creamStoneMat = new THREE.MeshStandardMaterial({ color: 0xe7dcc6, roughness: 0.85 });
  const warmBrickMat = new THREE.MeshStandardMaterial({ color: 0xc49462, roughness: 0.88 });
  const clayWallMat = new THREE.MeshStandardMaterial({ color: 0xd3b080, roughness: 0.92 });
  const turquoiseTileMat = new THREE.MeshStandardMaterial({
    map: trackTex(createChorsuDomeTexture(anisotropy)),
    roughness: 0.24,
    metalness: 0.18,
  });
  const turquoiseAccentMat = new THREE.MeshStandardMaterial({ color: 0x0e8da4, roughness: 0.28, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6be5a, metalness: 0.9, roughness: 0.18 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x36414d, metalness: 0.78, roughness: 0.34 });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, polygonOffset: true, polygonOffsetFactor: -4 });
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, polygonOffset: true, polygonOffsetFactor: -4 });
  const glassWindowMat = new THREE.MeshPhysicalMaterial({
    color: 0x20384e, metalness: 0.2, roughness: 0.08, clearcoat: 1.0, envMapIntensity: 1.5,
  });
  const windowFrameMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const doorWoodMat = new THREE.MeshStandardMaterial({ map: trackTex(createWoodGateTexture(anisotropy)), roughness: 0.76 });
  const windowGlowMat = new THREE.MeshStandardMaterial({ color: 0xffe9c7, emissive: 0xffc66d, emissiveIntensity: 0.16 });
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xffd27a, emissiveIntensity: 0.12 });
  nightEmissiveMaterials.push(windowGlowMat, lampGlowMat);

  const flagTex = trackTex(createUzbekFlagTexture(anisotropy));
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.7 });
  const addFlagPole = (x: number, z: number, h = 11) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.35, 10), foundationMat);
    base.position.set(x, 0.175, z);
    group.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, h, 8), steelMat);
    pole.position.set(x, h / 2, z);
    pole.castShadow = !isSoftwareGl;
    group.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.9), flagMat);
    flag.position.set(x + 1.9, h - 1.1, z);
    group.add(flag);
  };

  // --- 1. EXPANDED CONTINENTAL UZBEKISTAN TERRAIN (6.4× AREA!) ---
  const desertTex = trackTex(createDesertTexture(anisotropy));
  desertTex.repeat.set(22, 18);
  const desertTerrain = new THREE.Mesh(
    new THREE.PlaneGeometry(3600, 2800),
    new THREE.MeshStandardMaterial({ map: desertTex, roughness: 0.96 })
  );
  desertTerrain.rotation.x = -Math.PI / 2;
  desertTerrain.receiveShadow = true;
  group.add(desertTerrain);

  const grassTex = trackTex(createGrassTexture(anisotropy));
  grassTex.repeat.set(6, 6);
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: 1,
  });
  const valleyPatches: Array<[number, number, number, number]> = [
    [880, -85, 520, 440],     // Lush Fergana Valley (Namangan, Norin, Andijan, Fergana)
    [665, -40, 210, 240],     // Qo'qon & Chust green basin
    [495, -280, 290, 250],    // Tashkent & Yangiyo'l / Olmaliq
    [-45, 225, 260, 230],     // Samarkand oasis
    [295, -18, 260, 230],     // Jizzakh & Syrdarya steppe
    [-490, 240, 210, 210],    // Bukhara & G'ijduvon oasis
    [-800, -80, 180, 160],    // Khorezm oasis
    [-80, 455, 210, 175],     // Shahrisabz & Kashkadarya
  ];
  for (const [gx, gz, gw, gd] of valleyPatches) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), grassMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(gx, 0.02, gz);
    p.receiveShadow = true;
    group.add(p);
  }

  // Distant Tian Shan & Pamir-Alay Mountains encircling the expanded map
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x7c7469, roughness: 0.96 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.88 });
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const distX = 1360 + (i % 3) * 110;
    const distZ = 940 + (i % 4) * 90;
    const mx = Math.cos(a) * distX;
    const mz = Math.sin(a) * distZ;
    const isHigh = mx > 250 || mz > 280;
    const mh = isHigh ? 145 + ((i * 29) % 120) : 64 + ((i * 23) % 45);
    const mr = 140 + ((i * 21) % 85);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 7), isHigh ? mountainMat : clayWallMat);
    cone.position.set(mx, mh * 0.45 - 6, mz);
    cone.rotation.y = i * 0.85;
    group.add(cone);
    if (mh > 165) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(mr * 0.34, mh * 0.3, 7), snowCapMat);
      cap.position.set(mx, mh * 0.8 - 6, mz);
      group.add(cap);
    }
  }

  // --- 2. ROADS, INSTANCED LANE DASHES & DESIGNATED PARKING LOTS ---
  const yellowDashMatrices: THREE.Matrix4[] = [];
  const whiteDashMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (const seg of UZ_ROAD_SEGMENTS) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const cx = (seg.x1 + seg.x2) / 2;
    const cz = (seg.z1 + seg.z2) / 2;

    const rMat = seg.kind === 'village' ? asphaltVillageMat : asphaltMat;
    const yOff = seg.kind === 'village' ? 0.068 : 0.052;
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(seg.width, len + seg.width * 0.55), rMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.rotation.z = -ang;
    roadMesh.position.set(cx, yOff, cz);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    if (seg.kind === 'village') {
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, len), curbMat);
        curb.position.set(cx + Math.cos(ang) * side * (seg.width / 2 + 0.16), 0.07, cz - Math.sin(ang) * side * (seg.width / 2 + 0.16));
        curb.rotation.y = ang;
        curb.receiveShadow = true;
        group.add(curb);
      }
    }

    // Collect dash matrices for InstancedMesh (huge Android draw-call savings!)
    const spacing = seg.kind === 'highway' ? 18 : 13;
    const dashes = Math.floor(len / spacing);
    for (let i = 1; i < dashes; i++) {
      const t = i / dashes;
      dummy.position.set(seg.x1 + dx * t, yOff + 0.025, seg.z1 + dz * t);
      dummy.rotation.set(-Math.PI / 2, 0, -ang);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (seg.kind === 'highway') yellowDashMatrices.push(dummy.matrix.clone());
      else whiteDashMatrices.push(dummy.matrix.clone());
    }
  }

  const dashGeo = new THREE.PlaneGeometry(0.28, 5.4);
  if (yellowDashMatrices.length > 0) {
    const inst = new THREE.InstancedMesh(dashGeo, yellowLineMat, yellowDashMatrices.length);
    yellowDashMatrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  if (whiteDashMatrices.length > 0) {
    const inst = new THREE.InstancedMesh(dashGeo, whiteLineMat, whiteDashMatrices.length);
    whiteDashMatrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // Smooth concrete aprons at every Norin 4×4 intersection
  for (const ix of [820, 860, 900, 940]) {
    for (const iz of [-176, -120, -68, -16]) {
      const junc = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 12.4), asphaltVillageMat);
      junc.rotation.x = -Math.PI / 2;
      junc.position.set(ix, 0.072, iz);
      junc.receiveShadow = true;
      group.add(junc);
    }
  }

  // Render designated paved parking lots with painted white stall lines!
  for (const lot of PARKING_LOTS) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(lot.width, lot.depth), parkingLotMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(lot.x, 0.064, lot.z);
    pad.receiveShadow = true;
    group.add(pad);

    const numStalls = Math.max(2, Math.floor(lot.width / 4.2));
    const step = lot.width / numStalls;
    for (let s = 0; s <= numStalls; s++) {
      const lx = lot.x - lot.width / 2 + s * step;
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.16, lot.depth * 0.56), whiteLineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(lx, 0.088, lot.z);
      group.add(stripe);
    }
  }

  // Helper: Grounded Dual-Post Signboard
  const addSignBoard = (x: number, z: number, rotY: number, line1: string, line2: string, bg = '#0b5cab', fg = '#ffffff') => {
    const tex = trackTex(createRoadSignTexture([line1, line2], bg, fg, anisotropy));
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    for (const px of [-2.3, 2.3]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.55), foundationMat);
      pad.position.set(px, 0.15, 0);
      g.add(pad);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.0, 8), steelMat);
      pole.position.set(px, 2.5, 0);
      pole.castShadow = !isSoftwareGl;
      g.add(pole);
    }
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 2.0, 0.2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38 })
    );
    board.position.set(0, 5.0, 0);
    board.castShadow = !isSoftwareGl;
    g.add(board);
    group.add(g);
  };

  // Helper: Grounded Traffic Light Rig
  const addTrafficLight = (x: number, z: number, rotY: number, phaseOffset: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.3, 8), foundationMat);
    base.position.y = 0.15;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.4, 8), steelMat);
    pole.position.y = 2.7;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), steelMat);
    arm.position.set(1.0, 5.2, 0);
    g.add(arm);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.36), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    box.position.set(1.9, 5.1, 0);
    g.add(box);
    const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0x3f3f46 });
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const lGeo = new THREE.CircleGeometry(0.13, 12);
    g.add(
      new THREE.Mesh(lGeo, redMat).translateX(1.9).translateY(5.45).translateZ(0.19),
      new THREE.Mesh(lGeo, yellowMat).translateX(1.9).translateY(5.1).translateZ(0.19),
      new THREE.Mesh(lGeo, greenMat).translateX(1.9).translateY(4.75).translateZ(0.19)
    );
    group.add(g);
    trafficLights.push({ redMat, yellowMat, greenMat, phaseOffset });
  };

  // --- 3. FULLY GROUNDED SERVICE STATIONS (open aprons, signs off driveway!) ---
  const priceBoardTex = trackTex(createGasPriceBoardTexture(anisotropy));
  const gasBlueMat = new THREE.MeshStandardMaterial({ color: 0x0a5680, roughness: 0.32, metalness: 0.32 });
  const gasGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 });
  const gasGlowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdcfce7, emissiveIntensity: 0.55 });
  nightEmissiveMaterials.push(gasGlowMat);

  const buildGasStation = (id: string, name: string, gx: number, gz: number) => {
    const g = new THREE.Group();
    g.position.set(gx, 0, gz);
    group.add(g);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.2, 10.5), sidewalkMat);
    pad.position.y = 0.02;
    pad.receiveShadow = true;
    g.add(pad);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.85, 9), gasBlueMat);
    canopy.position.set(0, 4.65, 0);
    canopy.castShadow = !isSoftwareGl;
    g.add(canopy);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.28, 9.2), gasGreenMat);
    stripe.position.set(0, 5.05, 0);
    g.add(stripe);
    const lightPanel = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 7.6), gasGlowMat);
    lightPanel.rotation.x = Math.PI / 2;
    lightPanel.position.set(0, 4.2, 0);
    g.add(lightPanel);

    for (const px of [-4.6, 4.6]) {
      for (const pz of [-2.8, 2.8]) {
        const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.35, 0.68), foundationMat);
        colBase.position.set(px, 0.175, pz);
        g.add(colBase);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.65, 10), creamStoneMat);
        col.position.set(px, 2.325, pz);
        g.add(col);
      }
      const island = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 2.6), foundationMat);
      island.position.set(px, 0.125, 0);
      g.add(island);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.55), gasBlueMat);
      pump.position.set(px, 1.05, 0);
      g.add(pump);
    }

    const totemBase = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 0.9), foundationMat);
    totemBase.position.set(8.6, 0.175, 0);
    g.add(totemBase);
    const totem = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.8, 0.5), new THREE.MeshStandardMaterial({ map: priceBoardTex }));
    totem.position.set(8.6, 2.6, 0);
    g.add(totem);

    const zone: ServiceZone = { id, name, kind: 'fuel', x: gx, z: gz, radius: 11.5, costUzs: 95_000 };
    services.push(zone);
    gasStations.push(zone);
  };

  const buildRepairShop = (id: string, name: string, rx: number, rz: number) => {
    const g = new THREE.Group();
    g.position.set(rx, 0, rz);
    group.add(g);

    const slab = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.24, 15.0), sidewalkMat);
    slab.position.set(0, 0.04, -0.5);
    slab.receiveShadow = true;
    g.add(slab);

    const bayMat = new THREE.MeshStandardMaterial({ color: 0x3b4654, roughness: 0.78 });
    const bay = new THREE.Mesh(new THREE.BoxGeometry(11.4, 4.8, 8.2), bayMat);
    bay.position.set(0, 2.4, -4);
    bay.castShadow = !isSoftwareGl;
    bay.receiveShadow = true;
    g.add(bay);
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.45 }));
    shutter.position.set(-2.2, 1.65, 0.12);
    g.add(shutter);
    const shutter2 = shutter.clone();
    shutter2.position.x = 2.6;
    g.add(shutter2);

    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.62 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.65, 6.2), canopyMat);
    canopy.position.set(0, 4.55, 2.6);
    g.add(canopy);
    for (const cx of [-5.5, 5.5]) {
      for (const cz of [0.1, 5.2]) {
        const footing = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.6), foundationMat);
        footing.position.set(cx, 0.175, cz);
        g.add(footing);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.5, 8), steelMat);
        col.position.set(cx, 2.25, cz);
        g.add(col);
      }
    }

    // Place roof sign directly on top of canopy fascia so driveway is 100% open!
    const signTex = trackTex(createRoadSignTexture(['AVTO SERVIS', 'TA’MIRLASH'], '#92400e', '#fef08a', anisotropy));
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.8, 0.24), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }));
    fascia.position.set(0, 5.7, 5.4);
    g.add(fascia);

    addCollider(rx, rz - 4, 11.4, 8.2, 5, 'building');
    services.push({ id, name, kind: 'repair', x: rx, z: rz + 4.5, radius: 10.5, costUzs: 180_000 });
  };

  const buildCarWash = (id: string, name: string, wx: number, wz: number) => {
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    group.add(g);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.2, 8.2), sidewalkMat);
    floor.position.y = 0.02;
    floor.receiveShadow = true;
    g.add(floor);

    const washMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.34, metalness: 0.28 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.65, 8.0), washMat);
    roof.position.set(0, 4.35, 0);
    g.add(roof);

    for (const px of [-5.2, 5.2]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.3, 7.6), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.4 }));
      wall.position.set(px, 2.15, 0);
      g.add(wall);
    }
    const signTex = trackTex(createRoadSignTexture(['AVTOMOYKA', 'TOZALASH'], '#0369a1', '#ffffff', anisotropy));
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.55, 0.24), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 }));
    fascia.position.set(0, 5.3, 3.8);
    g.add(fascia);
    services.push({ id, name, kind: 'wash', x: wx, z: wz + 1.5, radius: 10.0, costUzs: 60_000 });
  };

  const gFloorTex = trackTex(createGarageFloorTexture(anisotropy));
  const buildGarageBay = (id: string, name: string, gx: number, gz: number) => {
    const g = new THREE.Group();
    g.position.set(gx, 0, gz);
    group.add(g);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.22, 11.2), new THREE.MeshStandardMaterial({ map: gFloorTex, roughness: 0.45 }));
    fl.position.y = 0.03;
    fl.receiveShadow = true;
    g.add(fl);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.65, 11.6), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }));
    roof.position.set(0, 4.9, 0);
    g.add(roof);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(14.2, 4.9, 0.5), new THREE.MeshStandardMaterial({ color: 0x2c3645, roughness: 0.72 }));
    backWall.position.set(0, 2.45, -5.4);
    g.add(backWall);
    for (const sx of [-6.85, 6.85]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.9, 10.8), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
      wall.position.set(sx, 2.45, 0);
      g.add(wall);
    }
    // Roof fascia sign above bay door so apron is 100% unobstructed!
    const signTex = trackTex(createRoadSignTexture(['AVTO GARAGE', '13 UZBEK CARS'], '#0f172a', '#38bdf8', anisotropy));
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.9, 0.25), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 }));
    fascia.position.set(0, 5.9, 5.4);
    g.add(fascia);

    addCollider(gx, gz - 5.4, 14.2, 0.8, 5, 'wall');
    addCollider(gx - 6.85, gz, 0.7, 10.8, 5, 'wall');
    addCollider(gx + 6.85, gz, 0.7, 10.8, 5, 'wall');
    // Service zone sits cleanly on the OPEN parking apron in front of the garage bay!
    services.push({ id, name, kind: 'garage', x: gx, z: gz + 12, radius: 10.5 });
  };

  // --- 4. SPACIOUS GROUNDED NORIN DISTRICT (NAMANGAN) — 4×4 GRID ---
  const mahallaColors = ['#e8cfa7', '#dfbb8f', '#d9a482', '#ebe2d0', '#d8c3a5'];
  const roofHexes = ['#2b5d88', '#2c6e58', '#8f3a32', '#4b5563'];
  const mahallaMats = mahallaColors.map((c) => new THREE.MeshStandardMaterial({ map: trackTex(createMahallaWallTexture(c, anisotropy)), roughness: 0.9 }));
  const roofMats = roofHexes.map((c) => new THREE.MeshStandardMaterial({ map: trackTex(createRoofTileTexture(c, anisotropy)), roughness: 0.56, metalness: 0.28 }));

  const addMahallaHouse = (hx: number, hz: number, w = 8.8, d = 7.0, seed = 0, withCourtyard = true) => {
    const hh = 3.8 + (seed % 2) * 0.7;
    const wm = mahallaMats[seed % mahallaMats.length];
    const rm = roofMats[seed % roofMats.length];

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.65, d + 0.35), foundationMat);
    plinth.position.set(hx, 0.175, hz);
    plinth.receiveShadow = true;
    group.add(plinth);

    const house = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), wm);
    house.position.set(hx, 0.45 + hh / 2, hz);
    house.castShadow = !isSoftwareGl;
    house.receiveShadow = true;
    group.add(house);

    const roof = new THREE.Mesh(makeHippedRoofGeometry(w, d, 2.05, 0.5), rm);
    roof.position.set(hx, 0.45 + hh, hz);
    roof.castShadow = !isSoftwareGl;
    group.add(roof);

    for (const side of [-1, 1]) {
      for (const wx of [-w * 0.28, w * 0.28]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 0.14), windowFrameMat);
        frame.position.set(hx + wx, 0.45 + hh * 0.52, hz + side * (d / 2 + 0.03));
        group.add(frame);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.12, 0.16), glassWindowMat);
        glass.position.set(hx + wx, 0.45 + hh * 0.52, hz + side * (d / 2 + 0.035));
        group.add(glass);
      }
    }

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.2, 0.14), foundationMat);
    doorFrame.position.set(hx, 1.55, hz + d / 2 + 0.03);
    group.add(doorFrame);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.05, 0.16), doorWoodMat);
    door.position.set(hx, 1.48, hz + d / 2 + 0.04);
    group.add(door);

    if (withCourtyard) {
      const wallH = 1.95;
      const wallZ = hz + d / 2 + 2.4;
      const segW = Math.max(1.2, (w - 2.6) / 2);
      for (const sx of [-1, 1]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, wallH, 2.55), clayWallMat);
        sideWall.position.set(hx + sx * (w / 2 - 0.18), wallH / 2 - 0.05, hz + d / 2 + 1.2);
        group.add(sideWall);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(segW, wallH, 0.36), clayWallMat);
        wing.position.set(hx + sx * (1.3 + segW / 2), wallH / 2 - 0.05, wallZ);
        group.add(wing);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, wallH + 0.45, 0.55), warmBrickMat);
        pier.position.set(hx + sx * 1.45, (wallH + 0.45) / 2 - 0.05, wallZ);
        group.add(pier);
      }
      const gate = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.15, 0.18), doorWoodMat);
      gate.position.set(hx, 1.075, wallZ);
      group.add(gate);
      const gateCap = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.34, 0.72), rm);
      gateCap.position.set(hx, wallH + 0.48, wallZ);
      group.add(gateCap);

      addCollider(hx, hz + 1.2, w, d + 2.6, 4.5, 'building');
    } else {
      addCollider(hx, hz, w, d, hh, 'building');
    }
  };

  // Norin Welcome Portals (placed beside highway edges!)
  addSignBoard(880, -166, 0, 'NORIN TUMANI', 'NAMANGAN VILOYATI', '#15803d', '#fef08a');
  addSignBoard(880, -6, Math.PI, 'NORIN TUMANI', 'XUSH KELIBSIZ!', '#15803d', '#ffffff');

  // NW block: Norin 1-Maktab (School at 840, -152; parking lot in front at 840, -134!)
  const schoolBase = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.7, 9.2), foundationMat);
  schoolBase.position.set(840, 0.2, -152);
  group.add(schoolBase);
  const school = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 8.6), creamStoneMat);
  school.position.set(840, 3.6, -152);
  school.castShadow = !isSoftwareGl;
  school.receiveShadow = true;
  group.add(school);
  const schoolRoof = new THREE.Mesh(makeHippedRoofGeometry(16, 8.6, 2.4, 0.6), roofMats[0]);
  schoolRoof.position.set(840, 6.7, -152);
  group.add(schoolRoof);
  for (let wx = -6; wx <= 6; wx += 3) {
    for (const wy of [2.4, 4.9]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 0.14), windowFrameMat);
      wf.position.set(840 + wx, wy, -147.68);
      group.add(wf);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 0.16), glassWindowMat);
      wg.position.set(840 + wx, wy, -147.66);
      group.add(wg);
    }
  }
  addFlagPole(830, -142, 9.5);
  addCollider(840, -152, 16.4, 9.0, 7, 'building');

  // NE block: Norin Bozori (Market stalls at 920, -152; parking lot in front at 920, -134!)
  const bazaarBase = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.3, 13.6), sidewalkMat);
  bazaarBase.position.set(920, 0.08, -152);
  bazaarBase.receiveShadow = true;
  group.add(bazaarBase);
  const bStallColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xeab308];
  for (let i = 0; i < 4; i++) {
    const sx = 916.4 + (i % 2) * 7.2;
    const sz = -155.2 + Math.floor(i / 2) * 6.4;
    const stallMat = new THREE.MeshStandardMaterial({ color: bStallColors[i], roughness: 0.72 });
    const canopy = new THREE.Mesh(makeHippedRoofGeometry(4.2, 3.0, 1.1, 0.2), stallMat);
    canopy.position.set(sx, 2.75, sz);
    group.add(canopy);
    for (const px of [-1.95, 1.95]) {
      for (const pz of [-1.35, 1.35]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.75, 6), steelMat);
        post.position.set(sx + px, 1.375, sz + pz);
        group.add(post);
      }
    }
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.92, 1.7), warmBrickMat);
    tbl.position.set(sx, 0.62, sz);
    group.add(tbl);
  }
  addCollider(920, -152, 16.0, 13.0, 3.5, 'bazaar');

  // Mid-Center block: Markaziy Bekat (Bus stop at 880, -110 facing north road z=-120)
  const bekatPad = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.22, 3.0), sidewalkMat);
  bekatPad.position.set(880, 0.04, -110);
  group.add(bekatPad);
  const bekatBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 0.14), glassWindowMat);
  bekatBack.position.set(880, 1.4, -108.9);
  group.add(bekatBack);
  for (const bx of [-2.75, 0, 2.75]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.75, 8), steelMat);
    col.position.set(880 + bx, 1.45, -108.9);
    group.add(col);
  }
  for (const bx of [-2.75, 2.75]) {
    const fCol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.75, 8), steelMat);
    fCol.position.set(880 + bx, 1.45, -111.0);
    group.add(fCol);
  }
  const bekatRoof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.26, 3.0), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 }));
  bekatRoof.position.set(880, 2.85, -110.0);
  group.add(bekatRoof);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 0.55), doorWoodMat);
  bench.position.set(880, 0.58, -109.35);
  group.add(bench);
  addCollider(880, -110, 5.8, 2.6, 3, 'building');

  // Mid-East block: Local Shop (Oziq-ovqat & Novvoyxona at 920, -96; lot at 920, -80)
  const shopBase = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.5, 7.6), foundationMat);
  shopBase.position.set(920, 0.15, -96);
  group.add(shopBase);
  const shop = new THREE.Mesh(new THREE.BoxGeometry(10.0, 4.0, 7.0), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 }));
  shop.position.set(920, 2.4, -96);
  shop.castShadow = !isSoftwareGl;
  group.add(shop);
  const shopRoof = new THREE.Mesh(makeHippedRoofGeometry(10.0, 7.0, 1.5, 0.45), roofMats[1]);
  shopRoof.position.set(920, 4.4, -96);
  group.add(shopRoof);
  addCollider(920, -96, 10.2, 7.4, 4.5, 'building');

  // Norin Mahalla Residential Houses (cleanly centered inside blocks & outer perimeter!)
  const norinHomes: Array<[number, number, number]> = [
    [880, -154, 0],
    [880, -88, 1],
    [840, -40, 2],
    [804, -148, 3],
    [804, -94, 4],
    [804, -42, 0],
    [840, -198, 1],
    [920, -198, 2],
    [880, 14, 3],
    [920, 14, 4],
    [958, -148, 0],
    [958, -40, 1],
  ];
  norinHomes.forEach(([hx, hz, s]) => addMahallaHouse(hx, hz, 8.8, 7.0, s, true));

  // Vast Norin Farms & Plowed Cotton/Wheat Fields East of x=964
  const wheatTex = trackTex(createFarmFieldTexture(true, anisotropy));
  const cottonTex = trackTex(createFarmFieldTexture(false, anisotropy));
  const wheatMat = new THREE.MeshStandardMaterial({ map: wheatTex, roughness: 0.96 });
  const cottonMat = new THREE.MeshStandardMaterial({ map: cottonTex, roughness: 0.96 });
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      const fx = 980 + col * 30;
      const fz = -180 + row * 36;
      if (isPointOnRoadOrLot(fx, fz, 12)) continue;
      const field = new THREE.Mesh(new THREE.PlaneGeometry(24, 26), (row + col) % 2 === 0 ? cottonMat : wheatMat);
      field.rotation.x = -Math.PI / 2;
      field.position.set(fx, 0.04, fz);
      field.receiveShadow = true;
      group.add(field);
    }
  }

  // Norin Services (completely aligned with open roads & parking aprons!)
  buildGasStation('norin_fuel', 'AYOQSH Norin', 880, -32);
  buildRepairShop('norin_repair', 'Avto Servis Norin', 840, -82);
  buildCarWash('norin_wash', 'Avtomoyka Norin', 920, -32);
  buildGarageBay('norin_garage', 'Norin Garage', 880, -198);

  // Norin Traffic Lights
  addTrafficLight(853, -127, 0, 0);
  addTrafficLight(867, -113, Math.PI, 0);
  addTrafficLight(893, -127, 0, 2.2);
  addTrafficLight(907, -61, Math.PI, 1.4);
  addTrafficLight(486, -296, 0, 1.1);

  // --- ARTICULATED UZBEK PEDESTRIANS (walking along Norin, Tashkent & Samarkand sidewalks) ---
  const pedDefs: Array<{ x1: number; z1: number; x2: number; z2: number; gender: 'male' | 'female'; top: number; pants: number; doppi?: boolean; scarf?: boolean }> = [
    { x1: 830, z1: -127, x2: 850, z2: -127, gender: 'male', top: 0x1d4ed8, pants: 0x1e293b, doppi: true },
    { x1: 910, z1: -127, x2: 932, z2: -127, gender: 'female', top: 0xc2410c, pants: 0x334155, scarf: true },
    { x1: 870, z1: -113, x2: 890, z2: -113, gender: 'male', top: 0x15803d, pants: 0x1f2937, doppi: true },
    { x1: 910, z1: -74, x2: 930, z2: -74, gender: 'female', top: 0x0f766e, pants: 0x1e293b, scarf: true },
    { x1: 832, z1: -23, x2: 848, z2: -23, gender: 'male', top: 0x475569, pants: 0x0f172a },
    { x1: 482, z1: -298, x2: 508, z2: -298, gender: 'male', top: 0x0369a1, pants: 0x1e293b },
    { x1: -60, z1: 230, x2: -30, z2: 230, gender: 'female', top: 0xbe123c, pants: 0x334155, scarf: true },
  ];
  for (const pd of pedDefs) {
    const human = buildHumanCharacter({
      gender: pd.gender,
      topHex: pd.top,
      pantsHex: pd.pants,
      hasDoppi: pd.doppi,
      hasScarf: pd.scarf,
    });
    human.root.position.set(pd.x1, 0, pd.z1);
    group.add(human.root);
    pedestrians.push({
      human,
      x1: pd.x1, z1: pd.z1, x2: pd.x2, z2: pd.z2,
      t: Math.random(),
      dir: Math.random() > 0.5 ? 1 : -1,
      speed: 1.35 + Math.random() * 0.55,
    });
  }

  // --- 5. TASHKENT CAPITAL HUB (495, -315) ---
  const chorsu = new THREE.Group();
  chorsu.position.set(495, 0, -326);
  group.add(chorsu);
  const cPlinth = new THREE.Mesh(new THREE.CylinderGeometry(13.8, 14.5, 0.8, 24), foundationMat);
  cPlinth.position.y = 0.25;
  chorsu.add(cPlinth);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(12, 12.6, 6.5, 24), creamStoneMat);
  drum.position.y = 3.5;
  chorsu.add(drum);
  const domePts = [
    new THREE.Vector2(12.2, 0), new THREE.Vector2(11.5, 3.0),
    new THREE.Vector2(8.8, 6.8), new THREE.Vector2(4.0, 9.2), new THREE.Vector2(0, 10.2),
  ];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 28), turquoiseTileMat);
  dome.position.y = 6.75;
  chorsu.add(dome);
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.25, 2.8, 8), goldMat);
  finial.position.y = 17.85;
  chorsu.add(finial);
  addCollider(495, -326, 23, 23, 16, 'bazaar');
  addSignBoard(495, -304, 0, 'TOSHKENT', 'CHORSU BOZORI', '#0b5c78', '#fef08a');
  addFlagPole(476, -314, 15);
  addFlagPole(514, -314, 15);

  const gMat1 = new THREE.MeshPhysicalMaterial({ map: trackTex(createGlassTowerTexture('#1e3a5f', anisotropy)), roughness: 0.12, metalness: 0.78, clearcoat: 1.0 });
  const gMat2 = new THREE.MeshPhysicalMaterial({ map: trackTex(createGlassTowerTexture('#274754', anisotropy)), roughness: 0.14, metalness: 0.72, clearcoat: 1.0 });
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(11, 34, 11), gMat1); t1.position.set(464, 17, -330);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 12), gMat2); t2.position.set(528, 13, -330);
  const t3 = new THREE.Mesh(new THREE.BoxGeometry(12, 22, 10), gMat1); t3.position.set(484, 11, -365);
  const t4 = new THREE.Mesh(new THREE.BoxGeometry(11, 28, 10), gMat2); t4.position.set(512, 14, -365);
  group.add(t1, t2, t3, t4);
  addCollider(464, -330, 11, 11, 34, 'building');
  addCollider(528, -330, 10, 12, 26, 'building');
  addCollider(484, -365, 12, 10, 22, 'building');
  addCollider(512, -365, 11, 10, 28, 'building');

  const tvShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.4, 58, 12), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.28 }));
  tvShaft.position.set(565, 29, -315);
  group.add(tvShaft);
  const tvPod = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.0, 5.2, 14), turquoiseAccentMat);
  tvPod.position.set(565, 38, -315);
  group.add(tvPod);
  addCollider(565, -315, 5.5, 5.5, 58, 'pillar');

  buildGasStation('tash_fuel', 'AYOQSH Toshkent', 426, -286);
  buildGarageBay('tash_garage', 'Toshkent Salon', 566, -298);
  buildRepairShop('tash_repair', 'Toshkent Servis', 566, -346);

  let chorsuDomeLight: THREE.PointLight | undefined;
  if (!isSoftwareGl) {
    chorsuDomeLight = new THREE.PointLight(0x2dd4bf, 0, 75, 1.4);
    chorsuDomeLight.position.set(495, 16, -320);
    group.add(chorsuDomeLight);
  }

  // --- 6. ALL OTHER 12 UZBEKISTAN REGIONS ---
  const aptMat = new THREE.MeshStandardMaterial({ map: trackTex(createApartmentFacadeTexture('#d9cbb8', anisotropy)), roughness: 0.86 });
  for (const r of UZBEKISTAN_REGIONS) {
    if (r.id === 'norin' || r.id === 'tashkent') continue;
    addSignBoard(r.x + 28, r.z + 24, 0, r.name.toUpperCase(), r.capital.toUpperCase(), '#0b5cab', '#ffffff');

    if (r.landmark === 'registan') {
      const regBase = new THREE.Mesh(new THREE.BoxGeometry(44, 0.4, 12), sidewalkMat);
      regBase.position.set(r.x, 0.1, r.z - 16);
      group.add(regBase);
      for (const ox of [-15, 0, 15]) {
        const ih = ox === 0 ? 12 : 14;
        const iw = new THREE.Mesh(new THREE.BoxGeometry(10, ih, 7), turquoiseAccentMat);
        iw.position.set(r.x + ox, ih / 2 + 0.2, r.z - 16);
        group.add(iw);
        const dm = new THREE.Mesh(new THREE.SphereGeometry(3.8, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), turquoiseTileMat);
        dm.position.set(r.x + ox, ih + 0.2, r.z - 16);
        group.add(dm);
      }
      addCollider(r.x, r.z - 16, 42, 9, 14, 'building');
      buildGasStation('sam_fuel', 'AYOQSH Samarqand', r.x + 38, r.z + 10);
      buildRepairShop('sam_repair', 'Avto Servis Samarqand', r.x - 36, r.z - 8);
    } else if (r.landmark === 'minaret') {
      const min = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 3.0, 28, 16), warmBrickMat);
      min.position.set(r.x - 14, 14, r.z - 16);
      group.add(min);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.9, 3.0, 14), turquoiseAccentMat);
      top.position.set(r.x - 14, 27.5, r.z - 16);
      group.add(top);
      addCollider(r.x - 14, r.z - 16, 6.2, 6.2, 28, 'pillar');
      addMahallaHouse(r.x + 14, r.z - 16, 12, 9, 0, false);
      buildGasStation('buk_fuel', 'AYOQSH Buxoro', r.x - 38, r.z + 6);
    } else if (r.landmark === 'khiva') {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(26, 5.5, 4), clayWallMat);
      wall.position.set(r.x, 2.75, r.z - 22);
      group.add(wall);
      const kalta = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 13, 18), turquoiseTileMat);
      kalta.position.set(r.x - 16, 6.5, r.z - 12);
      group.add(kalta);
      addCollider(r.x, r.z - 22, 26, 5, 6, 'wall');
      addCollider(r.x - 16, r.z - 12, 8.5, 8.5, 13, 'pillar');
      buildGasStation('kh_fuel', 'AYOQSH Xiva', r.x + 28, r.z - 12);
    } else {
      const base = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.5, 9.6), foundationMat);
      base.position.set(r.x - 16, 0.15, r.z - 18);
      group.add(base);
      const blk = new THREE.Mesh(new THREE.BoxGeometry(16, 11, 9), aptMat);
      blk.position.set(r.x - 16, 5.8, r.z - 18);
      group.add(blk);
      addCollider(r.x - 16, r.z - 18, 16.4, 9.4, 11, 'building');
      addMahallaHouse(r.x + 14, r.z - 18, 10, 8, Math.abs(Math.floor(r.x)) % 5, false);
      if (r.id === 'namangan' || r.id === 'fergana' || r.id === 'andijan' || r.id === 'karakalpakstan') {
        buildGasStation(`fuel_${r.id}`, `AYOQSH ${r.capital}`, r.x + 36, r.z - 16);
      }
      if (r.id === 'namangan' || r.id === 'andijan') {
        buildRepairShop(`repair_${r.id}`, `Avto Servis ${r.capital}`, r.x - 38, r.z - 16);
      }
    }
    addFlagPole(r.x + 26, r.z + 18, 11);
  }

  // --- 6B. 9 NEW TOWNS & VILLAGES ACROSS EXPANDED UZBEKISTAN ---
  for (let vi = 0; vi < EXTRA_VILLAGES.length; vi++) {
    const v = EXTRA_VILLAGES[vi];
    addSignBoard(v.x + 22, v.z + 18, 0, v.name.toUpperCase(), 'QISHLOQ · TUMAN', '#0f766e', '#ffffff');
    addMahallaHouse(v.x - 18, v.z - 18, 9.2, 7.2, vi % 5, true);
    addMahallaHouse(v.x + 4, v.z - 18, 9.2, 7.2, (vi + 2) % 5, true);
    if (v.hasFuel) buildGasStation(`fuel_${v.id}`, `AYOQSH ${v.name}`, v.x + 26, v.z - 18);
    if (v.hasRepair) buildRepairShop(`repair_${v.id}`, `Avto Servis ${v.name}`, v.x - 36, v.z - 16);
    const fc = v.farmCount || 0;
    for (let f = 0; f < fc; f++) {
      const fx = v.x - 42 + f * 28;
      const fz = v.z + 36;
      if (isPointOnRoadOrLot(fx, fz, 12)) continue;
      const fld = new THREE.Mesh(new THREE.PlaneGeometry(22, 18), f % 2 === 0 ? cottonMat : wheatMat);
      fld.rotation.x = -Math.PI / 2;
      fld.position.set(fx, 0.04, fz);
      fld.receiveShadow = true;
      group.add(fld);
    }
  }

  for (const prop of PROPERTIES) {
    services.push({
      id: `zone_${prop.id}`,
      name: prop.name,
      kind: 'property',
      x: prop.x,
      z: prop.z,
      radius: 9.0,
      costUzs: prop.priceUzs,
      propertyId: prop.id,
    });
  }

  // --- 7. INSTANCED TREES WITH ROAD/LOT/COLLIDER FILTERING + SOLID TREE COLLIDERS! ---
  const candidateTrees: Array<[number, number, number]> = [];

  // Deterministic pseudo-random helper so map layout is repeatable & testable
  let rngState = 1337;
  const rand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  // Clusters around Norin outskirts & every non-desert region & village
  for (let i = 0; i < 60; i++) {
    const a = rand() * Math.PI * 2;
    const rad = 52 + rand() * 145;
    candidateTrees.push([NORIN_CENTER.x + Math.cos(a) * rad, NORIN_CENTER.z + Math.sin(a) * rad, 0.85 + rand() * 0.45]);
  }
  for (const r of UZBEKISTAN_REGIONS) {
    if (r.landmark === 'desert') continue;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + rand() * 0.3;
      const rad = 36 + rand() * 44;
      candidateTrees.push([r.x + Math.cos(a) * rad, r.z + Math.sin(a) * rad, 0.85 + rand() * 0.45]);
    }
  }
  for (const v of EXTRA_VILLAGES) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + rand() * 0.4;
      const rad = 28 + rand() * 38;
      candidateTrees.push([v.x + Math.cos(a) * rad, v.z + Math.sin(a) * rad, 0.8 + rand() * 0.4]);
    }
  }
  // Scenic trees scattered along green valley highways
  for (let i = 0; i < UZ_ROAD_SEGMENTS.length; i++) {
    const s = UZ_ROAD_SEGMENTS[i];
    if (s.kind !== 'highway') continue;
    const dx = s.x2 - s.x1;
    const dz = s.z2 - s.z1;
    const len = Math.hypot(dx, dz);
    if (len < 60) continue;
    const nx = -dz / len;
    const nz = dx / len;
    const count = Math.min(8, Math.floor(len / 48));
    for (let k = 1; k < count; k++) {
      const t = k / count;
      for (const side of [-1, 1]) {
        if (rand() < 0.45) continue;
        const dist = s.width * 0.5 + 11 + rand() * 14;
        candidateTrees.push([s.x1 + dx * t + nx * side * dist, s.z1 + dz * t + nz * side * dist, 0.85 + rand() * 0.4]);
      }
    }
  }

  // Strictly filter out any tree touching a road, parking lot, service zone, or building!
  const treeCoords: Array<[number, number, number]> = [];
  for (const [tx, tz, sc] of candidateTrees) {
    if (Math.abs(tx) > WORLD_BOUND_X - 30 || Math.abs(tz) > WORLD_BOUND_Z - 30) continue;
    if (isPointOnRoadOrLot(tx, tz, 6.5)) continue;
    if (hitsAnyCollider(tx, tz, 5.2)) continue;
    let nearService = false;
    for (const sz of services) {
      if (Math.hypot(tx - sz.x, tz - sz.z) < sz.radius + 5.5) {
        nearService = true;
        break;
      }
    }
    if (nearService) continue;
    let overlapTree = false;
    for (const [ex, ez] of treeCoords) {
      if (Math.hypot(tx - ex, tz - ez) < 6.5) {
        overlapTree = true;
        break;
      }
    }
    if (overlapTree) continue;
    treeCoords.push([tx, tz, sc]);
    addCollider(tx, tz, 1.35 * sc, 1.35 * sc, 4.5 * sc, 'tree');
  }

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x57402c, roughness: 0.94 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x467936, roughness: 0.88 });
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.34, 4.2, 7), barkMat, treeCoords.length);
  const crownInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.3, 1), leafMat, treeCoords.length * 2);
  const cTmp = new THREE.Color();
  treeCoords.forEach(([tx, tz, sc], i) => {
    dummy.position.set(tx, 2.0 * sc, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    const offsets: Array<[number, number, number, number]> = [
      [0, 4.8, 0, 1.05],
      [1.0, 4.2, 0.65, 0.78],
    ];
    offsets.forEach(([ox, oy, oz, os], k) => {
      dummy.position.set(tx + ox * sc, oy * sc, tz + oz * sc);
      dummy.scale.set(sc * os * 1.1, sc * os * 0.88, sc * os);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i * 2 + k, dummy.matrix);
      cTmp.setHSL(0.265 + ((i + k) % 5) * 0.015, 0.42, 0.28 + ((i + k) % 3) * 0.045);
      crownInst.setColorAt(i * 2 + k, cTmp);
    });
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.castShadow = false;
  crownInst.castShadow = false;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst, crownInst);

  if (!isSoftwareGl) {
    for (const [lx, ly, lz] of [[880, 10, -120], [840, 9, -134], [920, 9, -134], [495, 12, -290]] as Array<[number, number, number]>) {
      const pl = new THREE.PointLight(0xffd28a, 0, 62, 1.35);
      pl.position.set(lx, ly, lz);
      group.add(pl);
      streetLampLights.push(pl);
    }
  }

  const garageZone = { x: 880, z: -186, radius: 11 };

  const dispose = () => {
    disposableTextures.forEach((t) => t.dispose());
    pedestrians.forEach((p) => p.human.dispose());
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    });
  };

  return {
    group,
    colliders,
    services,
    gasStations,
    garageZone,
    nightEmissiveMaterials,
    streetLampLights,
    chorsuDomeLight,
    pedestrians,
    trafficLights,
    dispose,
  };
}
