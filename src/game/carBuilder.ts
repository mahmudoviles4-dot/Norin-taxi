import * as THREE from 'three';
import { CarDamageState, CarSpec, PaintOption, PlateConfig } from './types';
import {
  createContactShadowTexture,
  createCrackedWindshieldTexture,
  createDashboardClusterTexture,
  createScratchDecalTexture,
  createUzbekPlateTexture,
  drawLiveDashboardCluster,
  LiveDashState,
} from './textures';

export interface CarLightState {
  headlights: boolean;
  braking: boolean;
  reversing: boolean;
  leftSignal: boolean;
  rightSignal: boolean;
}

export interface BuiltCar {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  doorPivot: THREE.Group;
  cargoMesh: THREE.Group;
  steeringWheel: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheelMeshes: THREE.Object3D[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  headlightMats: THREE.MeshStandardMaterial[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  tailLightMats: THREE.MeshStandardMaterial[];
  reverseLightMats: THREE.MeshStandardMaterial[];
  leftSignalMats: THREE.MeshStandardMaterial[];
  rightSignalMats: THREE.MeshStandardMaterial[];
  headlightBeamLeft?: THREE.SpotLight;
  headlightBeamRight?: THREE.SpotLight;
  headlightConeGroup?: THREE.Group;
  plateFrontMat: THREE.MeshStandardMaterial;
  plateRearMat: THREE.MeshStandardMaterial;
  plateTexture: THREE.CanvasTexture;
  contactShadow: THREE.Mesh;
  setPaint: (paint: PaintOption) => void;
  setPlate: (plate: PlateConfig, anisotropy?: number) => void;
  setLights: (state: CarLightState) => void;
  setDoorAngle: (rad: number) => void;
  setCargoVisible: (visible: boolean, colorHex?: number) => void;
  setDirt: (dirt01: number) => void;
  applyDamage: (dmg: CarDamageState) => void;
  updateDashboard: (state: LiveDashState) => void;
  updatePedals: (throttle: number, brake: number) => void;
  setEnvIntensity: (val: number) => void;
  dispose: () => void;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedClusterTex: THREE.CanvasTexture | null = null;
let sharedCrackTex: THREE.CanvasTexture | null = null;
let sharedScratchTex: THREE.CanvasTexture | null = null;

function getSharedShadowTex(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function getSharedClusterTex(anisotropy: number): THREE.CanvasTexture {
  if (!sharedClusterTex) sharedClusterTex = createDashboardClusterTexture(anisotropy);
  return sharedClusterTex;
}

function getSharedCrackTex(anisotropy: number): THREE.CanvasTexture {
  if (!sharedCrackTex) sharedCrackTex = createCrackedWindshieldTexture(anisotropy);
  return sharedCrackTex;
}

function getSharedScratchTex(anisotropy: number): THREE.CanvasTexture {
  if (!sharedScratchTex) sharedScratchTex = createScratchDecalTexture(anisotropy);
  return sharedScratchTex;
}

/** Build a smooth beveled side-extruded automotive shell with wheel-arch cutouts! */
function makeSculptedLowerBodyGeometry(
  spec: CarSpec,
  bevelSize = 0.085
): THREE.BufferGeometry {
  const L = spec.length;
  const H = spec.bodyHeight;
  const halfL = L / 2;
  const frontAxleZ = halfL - spec.frontOverhang;
  const rearAxleZ = frontAxleZ - spec.wheelBase;
  const archR = spec.wheelRadius + 0.055;
  const clearance = spec.groundClearance;

  // Build lower sill points with smooth circular wheel arch cutouts
  const shape = new THREE.Shape();
  const minZ = -halfL;
  const maxZ = halfL;

  const sampleArch = (centerZ: number, startAngle: number, endAngle: number, segs: number) => {
    for (let i = 0; i <= segs; i++) {
      const a = startAngle + ((endAngle - startAngle) * i) / segs;
      const pz = centerZ + Math.cos(a) * archR;
      const py = Math.max(clearance, spec.wheelRadius + Math.sin(a) * archR);
      shape.lineTo(pz, py);
    }
  };

  // Start rear lower corner -> along bottom sill with rear & front circular arches -> front lower corner
  shape.moveTo(minZ + 0.05, clearance + 0.04);
  shape.lineTo(rearAxleZ - archR, clearance + 0.02);
  sampleArch(rearAxleZ, Math.PI, 0, 10);
  shape.lineTo(frontAxleZ - archR, clearance + 0.015);
  sampleArch(frontAxleZ, Math.PI, 0, 10);
  shape.lineTo(maxZ - 0.06, clearance + 0.03);

  // Front fascia curve up to beltline / hood
  const beltY = H * spec.beltLineY;
  const noseH = spec.bodyStyle === 'van'
    ? beltY
    : spec.bodyStyle === 'suv'
      ? clearance + 0.72
      : clearance + 0.56;
  const windBotZ = spec.hoodSlopeZ * L;
  const rearBotZ = spec.cabinRange[0] * L;

  shape.quadraticCurveTo(maxZ + 0.025, clearance + 0.24, maxZ - 0.02, noseH);
  shape.quadraticCurveTo(maxZ - 0.14, noseH + 0.12, windBotZ, beltY);

  // Beltline across doors (gently rising wedge toward rear like real modern sedans!)
  shape.lineTo(rearBotZ, beltY + (spec.bodyStyle === 'sedan' ? 0.045 : 0.02));

  // Rear deck / trunk / tailgate curve
  if (spec.bodyStyle === 'sedan') {
    shape.quadraticCurveTo(rearBotZ - 0.16, beltY + 0.05, minZ + 0.1, beltY - 0.03);
    shape.quadraticCurveTo(minZ - 0.02, beltY - 0.16, minZ + 0.02, clearance + 0.2);
  } else {
    shape.lineTo(minZ + 0.04, beltY - 0.02);
    shape.quadraticCurveTo(minZ - 0.02, clearance + 0.25, minZ + 0.05, clearance + 0.04);
  }
  shape.closePath();

  const innerW = Math.max(0.5, spec.width - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize: bevelSize * 0.75,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.translate(0, 0, -innerW / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Build detailed spoked alloy wheel with rounded tire profile, tread ring, rotor & brake caliper! */
function buildWheel(
  radius: number,
  width: number,
  rimMat: THREE.MeshStandardMaterial,
  tireMat: THREE.MeshStandardMaterial,
  discMat: THREE.MeshStandardMaterial,
  darkMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  isLuxury: boolean
): THREE.Group {
  const wheel = new THREE.Group();

  // Tire lathe profile (realistic rounded sidewall + flat tread contact patch!)
  const rimR = radius * 0.65;
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(rimR * 0.96, -hw * 0.88),
    new THREE.Vector2(radius * 0.86, -hw),
    new THREE.Vector2(radius * 0.98, -hw * 0.86),
    new THREE.Vector2(radius, -hw * 0.55),
    new THREE.Vector2(radius, hw * 0.55),
    new THREE.Vector2(radius * 0.98, hw * 0.86),
    new THREE.Vector2(radius * 0.86, hw),
    new THREE.Vector2(rimR * 0.96, hw * 0.88),
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Subtle tread shoulder grooves
  const grooveGeo = new THREE.TorusGeometry(radius * 0.996, 0.008, 4, 28);
  grooveGeo.rotateY(Math.PI / 2);
  for (const gx of [-hw * 0.35, 0, hw * 0.35]) {
    const gr = new THREE.Mesh(grooveGeo, darkMat);
    gr.position.x = gx;
    wheel.add(gr);
  }

  // Outer machined alloy barrel
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.86, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  wheel.add(barrel);

  // Dark inner drum behind spokes
  const innerGeo = new THREE.CylinderGeometry(rimR * 0.94, rimR * 0.94, width * 0.72, 20);
  innerGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(innerGeo, darkMat));

  // Ventilated brake rotor disc
  const discGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.032, 20);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = width * 0.16;
  wheel.add(disc);

  // Painted brake caliper
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, rimR * 0.38, rimR * 0.24),
    caliperMat
  );
  caliper.position.set(width * 0.22, rimR * 0.42, rimR * 0.26);
  wheel.add(caliper);

  // Sculpted tapered spokes
  const spokeCount = isLuxury ? 10 : 5;
  const spokeThick = isLuxury ? rimR * 0.1 : rimR * 0.165;
  const spokeGeo = new THREE.BoxGeometry(0.032, rimR * 0.92, spokeThick);
  const lipGeo = new THREE.TorusGeometry(rimR * 0.96, 0.018, 8, 28);
  lipGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = side * (width * 0.4);
    wheel.add(lip);

    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(side * (width * 0.38), Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46);
      spoke.rotation.x = a;
      wheel.add(spoke);
    }

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.25, rimR * 0.28, 0.045, 16).rotateZ(Math.PI / 2),
      rimMat
    );
    hub.position.x = side * (width * 0.4);
    wheel.add(hub);

    // Tiny lug nuts
    for (let n = 0; n < 4; n++) {
      const na = (n / 4) * Math.PI * 2;
      const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6).rotateZ(Math.PI / 2), darkMat);
      lug.position.set(side * (width * 0.42), Math.cos(na) * rimR * 0.16, Math.sin(na) * rimR * 0.16);
      wheel.add(lug);
    }
  }

  return wheel;
}

function buildBrandBadge(brand: CarSpec['brand']): THREE.Group {
  const g = new THREE.Group();
  if (brand === 'chevrolet') {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdfb142, metalness: 0.92, roughness: 0.18 });
    g.add(
      new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.02), goldMat),
      new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.02), goldMat)
    );
  } else {
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6edf4, metalness: 0.94, roughness: 0.14 });
    const oval = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 8, 16), chromeMat);
    oval.scale.set(1.5, 0.85, 1);
    g.add(oval, new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.016), chromeMat));
  }
  return g;
}

export function buildUzbekCar(
  spec: CarSpec,
  paint: PaintOption,
  plate: PlateConfig,
  options: { isPlayer?: boolean; isSoftwareGl?: boolean; anisotropy?: number } = {}
): BuiltCar {
  const { isPlayer = false, isSoftwareGl = false, anisotropy = 8 } = options;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const halfL = spec.length / 2;
  const halfW = spec.width / 2;
  const h = spec.bodyHeight;
  const beltY = h * spec.beltLineY;
  const frontAxleZ = halfL - spec.frontOverhang;
  const rearAxleZ = frontAxleZ - spec.wheelBase;

  // High-quality PBR clearcoat car paint
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paint.hex),
    metalness: paint.metalness,
    roughness: paint.roughness,
    clearcoat: paint.clearcoat,
    clearcoatRoughness: 0.06,
    reflectivity: 0.95,
    envMapIntensity: 1.45,
  });
  let basePaintHex = paint.hex;
  let basePaintRoughness = paint.roughness;
  let basePaintClearcoat = paint.clearcoat;
  let currentDirt = 0;

  const trimBlackMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.68, metalness: 0.1 });
  const claddingMat = new THREE.MeshStandardMaterial({ color: 0x20242b, roughness: 0.85, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xedf2f7, metalness: 0.96, roughness: 0.1, envMapIntensity: 1.6 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: spec.bodyStyle === 'kei' || spec.id === 'damas' ? 0xc2c9d0 : 0xdce2e8,
    metalness: 0.9,
    roughness: 0.2,
    envMapIntensity: 1.4,
  });
  const discMat = new THREE.MeshStandardMaterial({ color: 0x7a838e, metalness: 0.78, roughness: 0.36 });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: ['malibu', 'onix', 'tracker'].includes(spec.id) ? 0xb91c1c : 0x64748b,
    metalness: 0.5,
    roughness: 0.35,
  });
  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xb9d8ee,
    metalness: 0.96,
    roughness: 0.04,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x142536,
    metalness: 0.14,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: isPlayer ? 0.38 : 0.68,
    envMapIntensity: 1.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const interiorDarkMat = new THREE.MeshStandardMaterial({ color: 0x191d24, roughness: 0.86, metalness: 0.04 });
  const interiorSoftMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.8, metalness: 0.05 });
  const seatMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'malibu' || spec.id === 'epica' ? 0x3b2f28 : 0x272c34,
    roughness: 0.84,
    metalness: 0.04,
  });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.74, metalness: 0.08 });

  const headlightLeftMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff, emissive: 0xfff5dc, emissiveIntensity: 0.16, roughness: 0.1, metalness: 0.35,
  });
  const headlightRightMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff, emissive: 0xfff5dc, emissiveIntensity: 0.16, roughness: 0.1, metalness: 0.35,
  });
  const drlLeftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xe6f4ff, emissiveIntensity: 0.65, roughness: 0.1,
  });
  const drlRightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xe6f4ff, emissiveIntensity: 0.65, roughness: 0.1,
  });
  const tailLeftMat = new THREE.MeshStandardMaterial({
    color: 0x991b22, emissive: 0xdc141c, emissiveIntensity: 0.2, roughness: 0.18,
  });
  const tailRightMat = new THREE.MeshStandardMaterial({
    color: 0x991b22, emissive: 0xdc141c, emissiveIntensity: 0.2, roughness: 0.18,
  });
  const brakeLeftMat = new THREE.MeshStandardMaterial({
    color: 0xaa1820, emissive: 0xff1e1e, emissiveIntensity: 0.16, roughness: 0.18,
  });
  const brakeRightMat = new THREE.MeshStandardMaterial({
    color: 0xaa1820, emissive: 0xff1e1e, emissiveIntensity: 0.16, roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.16,
  });
  const leftSignalMat = new THREE.MeshStandardMaterial({
    color: 0xc26e10, emissive: 0xff9500, emissiveIntensity: 0.05, roughness: 0.2,
  });
  const rightSignalMat = new THREE.MeshStandardMaterial({
    color: 0xc26e10, emissive: 0xff9500, emissiveIntensity: 0.05, roughness: 0.2,
  });

  // Track broken light flags & last light state for damage rendering
  let brokenHL = false;
  let brokenHR = false;
  let brokenTL = false;
  let brokenTR = false;
  let lastLightState: CarLightState = {
    headlights: false,
    braking: false,
    reversing: false,
    leftSignal: false,
    rightSignal: false,
  };

  // Soft radial contact shadow
  const shadowGeo = new THREE.PlaneGeometry(spec.width * 1.46, spec.length * 1.24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSharedShadowTex(),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.035;
  root.add(contactShadow);

  // --- 1. SCULPTED LOWER BODY SHELL (with real circular wheel-arch cutouts!) ---
  const mainBodyGeo = makeSculptedLowerBodyGeometry(spec, 0.085);
  const mainBody = new THREE.Mesh(mainBodyGeo, paintMaterial);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  bodyGroup.add(mainBody);

  // Underbody pan + dark wheel-well liners so car never looks hollow inside arches!
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.84, 0.1, spec.length * 0.86),
    trimBlackMat
  );
  chassis.position.y = spec.groundClearance + 0.08;
  bodyGroup.add(chassis);

  const wellGeo = new THREE.CylinderGeometry(spec.wheelRadius + 0.05, spec.wheelRadius + 0.05, spec.wheelWidth + 0.08, 16, 1, false, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);
  wellGeo.rotateX(Math.PI / 2);
  for (const az of [frontAxleZ, rearAxleZ]) {
    for (const s of [-1, 1]) {
      const well = new THREE.Mesh(wellGeo, trimBlackMat);
      well.position.set(s * (spec.trackWidth * 0.5 - 0.03), spec.wheelRadius, az);
      bodyGroup.add(well);

      // Subtle sculpted fender flare lip over each wheel arch
      const flare = new THREE.Mesh(
        new THREE.TorusGeometry(spec.wheelRadius + 0.058, spec.hasCladding ? 0.042 : 0.025, 8, 18, Math.PI),
        spec.hasCladding ? claddingMat : paintMaterial
      );
      flare.rotation.y = Math.PI / 2;
      flare.position.set(s * (halfW - 0.015), spec.wheelRadius, az);
      bodyGroup.add(flare);
    }
  }

  // Sculpted hood panel (including compact front lid on Damas/van so front crashes visibly buckle it!)
  const windBotZ = spec.hoodSlopeZ * spec.length;
  const rearBotZ = spec.cabinRange[0] * spec.length;
  const hoodLen = spec.bodyStyle === 'van' ? 0.42 : Math.max(0.45, halfL - windBotZ - 0.12);
  const hoodBasePos = new THREE.Vector3(
    0,
    spec.bodyStyle === 'van' ? beltY - 0.14 : beltY - 0.045,
    spec.bodyStyle === 'van' ? halfL - 0.22 : windBotZ + hoodLen * 0.48
  );
  const hoodBaseRotX = spec.bodyStyle === 'van' ? 0.34 : 0.095;
  const hoodMesh = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * (spec.bodyStyle === 'van' ? 0.78 : 0.72), 0.048, hoodLen),
    paintMaterial
  );
  hoodMesh.position.copy(hoodBasePos);
  hoodMesh.rotation.x = hoodBaseRotX;
  hoodMesh.castShadow = true;
  bodyGroup.add(hoodMesh);

  // Rear trunk / tailgate deformable panel
  const trunkLen = spec.bodyStyle === 'sedan' ? Math.max(0.42, rearBotZ + halfL - 0.1) : 0.12;
  const trunkBasePos = new THREE.Vector3(
    0,
    spec.bodyStyle === 'sedan' ? beltY - 0.01 : beltY - 0.12,
    spec.bodyStyle === 'sedan' ? -halfL + trunkLen * 0.5 + 0.08 : -halfL + 0.06
  );
  const trunkBaseRotX = spec.bodyStyle === 'sedan' ? -0.06 : 0.0;
  const trunkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      spec.width * 0.74,
      spec.bodyStyle === 'sedan' ? 0.048 : 0.54,
      trunkLen
    ),
    paintMaterial
  );
  trunkMesh.position.copy(trunkBasePos);
  trunkMesh.rotation.x = trunkBaseRotX;
  trunkMesh.castShadow = true;
  bodyGroup.add(trunkMesh);

  // Sculpted side rocker skirts & character line
  for (const s of [-1, 1]) {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.11, Math.max(1.2, spec.wheelBase - spec.wheelRadius * 2 - 0.04)),
      spec.hasCladding ? claddingMat : paintMaterial
    );
    skirt.position.set(s * (halfW - 0.02), spec.groundClearance + 0.08, (frontAxleZ + rearAxleZ) / 2);
    bodyGroup.add(skirt);

    // Subtle crisp upper shoulder crease
    const crease = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.04, spec.length * 0.76),
      paintMaterial
    );
    crease.position.set(s * (halfW + 0.008), beltY - 0.12, -0.02);
    bodyGroup.add(crease);
  }

  // --- 2. CURVED DOMED ROOF & TUMBLEHOME CABIN GREENHOUSE ---
  const roofBackZ = spec.roofBackZ * spec.length;
  const windTopZ = (spec.hoodSlopeZ - (spec.bodyStyle === 'van' ? 0.11 : 0.165)) * spec.length;
  const roofLen = Math.max(0.6, windTopZ - roofBackZ);
  const roofCenterZ = (roofBackZ + windTopZ) / 2;
  const roofW = spec.width * (spec.bodyStyle === 'van' ? 0.87 : 0.78);
  const roofY = h - 0.05;

  // Rounded arched roof cap (smooth cross-section!)
  const roofShape = new THREE.Shape();
  const rw2 = roofW / 2;
  roofShape.moveTo(-rw2, -0.03);
  roofShape.quadraticCurveTo(0, 0.068, rw2, -0.03);
  roofShape.lineTo(rw2 - 0.04, -0.06);
  roofShape.quadraticCurveTo(0, 0.02, -rw2 + 0.04, -0.06);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: roofLen,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  roofGeo.translate(0, 0, -roofLen / 2);
  const roofMesh = new THREE.Mesh(roofGeo, paintMaterial);
  roofMesh.position.set(0, roofY, roofCenterZ);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  bodyGroup.add(roofMesh);

  // Shark-fin roof antenna on modern models
  if (['onix', 'malibu', 'tracker', 'captiva', 'cobalt', 'gentra', 'nexia3'].includes(spec.id)) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.12, 4), trimBlackMat);
    fin.position.set(0, roofY + 0.085, roofBackZ + 0.24);
    fin.scale.set(0.45, 1, 1.5);
    fin.rotation.x = -0.35;
    bodyGroup.add(fin);
  }

  // Headliner
  const headliner = new THREE.Mesh(
    new THREE.BoxGeometry(roofW * 0.9, 0.022, roofLen * 0.92),
    interiorDarkMat
  );
  headliner.position.set(0, roofY - 0.04, roofCenterZ);
  bodyGroup.add(headliner);

  const addPillar = (pBot: THREE.Vector3, pTop: THREE.Vector3, tx: number, tz: number, mat: THREE.Material) => {
    const dir = new THREE.Vector3().subVectors(pTop, pBot);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(tx, dir.length(), tz), mat);
    mesh.position.copy(pBot).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    bodyGroup.add(mesh);
  };

  const botHalfW = spec.width * (spec.bodyStyle === 'van' ? 0.455 : 0.438);
  const topHalfW = roofW * 0.485;

  for (const s of [-1, 1]) {
    addPillar(
      new THREE.Vector3(s * botHalfW, beltY, windBotZ),
      new THREE.Vector3(s * topHalfW, roofY - 0.01, windTopZ),
      0.068,
      0.075,
      paintMaterial
    );
    const bZ = (windTopZ + roofBackZ) * 0.46;
    addPillar(
      new THREE.Vector3(s * botHalfW, beltY, bZ),
      new THREE.Vector3(s * topHalfW, roofY - 0.01, bZ - 0.02),
      0.052,
      0.072,
      trimBlackMat
    );
    addPillar(
      new THREE.Vector3(s * botHalfW, beltY, rearBotZ),
      new THREE.Vector3(s * topHalfW, roofY - 0.01, roofBackZ),
      0.078,
      spec.bodyStyle === 'sedan' ? 0.145 : 0.115,
      paintMaterial
    );
    if (spec.bodyStyle === 'suv' || spec.bodyStyle === 'van') {
      const mZ = (bZ + rearBotZ) * 0.5;
      addPillar(
        new THREE.Vector3(s * botHalfW, beltY, mZ),
        new THREE.Vector3(s * topHalfW, roofY - 0.01, mZ),
        0.048,
        0.06,
        trimBlackMat
      );
    }
  }

  // Windshield & rear glass
  const addGlassSpan = (zBot: number, zTop: number, wBot: number, wTop: number) => {
    const dy = roofY - beltY;
    const dz = zTop - zBot;
    const g = new THREE.Mesh(
      new THREE.PlaneGeometry((wBot + wTop) * 0.475, Math.hypot(dy, dz)),
      glassMat
    );
    g.position.set(0, (beltY + roofY) * 0.5, (zBot + zTop) * 0.5);
    g.rotation.x = Math.atan2(dz, dy);
    g.renderOrder = 2;
    bodyGroup.add(g);
    return g;
  };
  addGlassSpan(windBotZ - 0.01, windTopZ, spec.width * 0.87, roofW * 0.94);
  addGlassSpan(rearBotZ + 0.01, roofBackZ, spec.width * 0.83, roofW * 0.9);

  // Cracked spiderweb windshield damage overlay (DoubleSide so visible from inside cockpit too!)
  const crackMat = new THREE.MeshBasicMaterial({
    map: getSharedCrackTex(anisotropy),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wsDy = roofY - beltY;
  const wsDz = windTopZ - (windBotZ - 0.01);
  const windshieldCrackOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry((spec.width * 0.87 + roofW * 0.94) * 0.46, Math.hypot(wsDy, wsDz) * 0.96),
    crackMat
  );
  windshieldCrackOverlay.position.set(0, (beltY + roofY) * 0.5, (windBotZ - 0.01 + windTopZ) * 0.5 + 0.014);
  windshieldCrackOverlay.rotation.x = Math.atan2(wsDz, wsDy);
  windshieldCrackOverlay.visible = false;
  windshieldCrackOverlay.renderOrder = 3;
  bodyGroup.add(windshieldCrackOverlay);

  // Windshield wipers resting on lower glass edge
  for (const wx of [-0.22, 0.24]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.016, 0.018), trimBlackMat);
    wiper.position.set(wx, beltY + 0.04, windBotZ - 0.01);
    wiper.rotation.z = 0.08;
    bodyGroup.add(wiper);
  }

  // Tapered flush side windows
  for (const s of [-1, 1]) {
    const swGeo = new THREE.BufferGeometry();
    const bx = s * botHalfW * 0.975;
    const tx = s * topHalfW * 0.985;
    swGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([bx, beltY, rearBotZ, bx, beltY, windBotZ, tx, roofY, windTopZ, tx, roofY, roofBackZ]),
        3
      )
    );
    swGeo.setIndex([0, 1, 2, 0, 2, 3]);
    swGeo.computeVertexNormals();
    const sw = new THREE.Mesh(swGeo, glassMat);
    sw.renderOrder = 2;
    bodyGroup.add(sw);

    // Chrome window beltline trim
    if (['malibu', 'epica', 'gentra', 'onix', 'cobalt'].includes(spec.id)) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, windBotZ - rearBotZ), chromeMat);
      strip.position.set(s * (botHalfW + 0.02), beltY + 0.008, (windBotZ + rearBotZ) / 2);
      bodyGroup.add(strip);
    }
  }

  // --- 3. CONTOURED BUMPERS & LOWER DIFFUSER ---
  const bumperMat = spec.id === 'tico' ? trimBlackMat : paintMaterial;
  const fBumperBasePos = new THREE.Vector3(0, spec.groundClearance + 0.13, halfL - 0.015);
  const fBumper = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.96, 0.17, 0.16),
    bumperMat
  );
  fBumper.position.copy(fBumperBasePos);
  bodyGroup.add(fBumper);

  const rBumperBasePos = new THREE.Vector3(0, spec.groundClearance + 0.15, -halfL + 0.015);
  const rBumper = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.96, 0.18, 0.16),
    bumperMat
  );
  rBumper.position.copy(rBumperBasePos);
  bodyGroup.add(rBumper);

  const rearDiffuserBasePos = new THREE.Vector3(0, spec.groundClearance + 0.09, -halfL - 0.032);
  const rearDiffuser = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.72, 0.09, 0.08),
    claddingMat
  );
  rearDiffuser.position.copy(rearDiffuserBasePos);
  bodyGroup.add(rearDiffuser);

  // --- 4. ULTRA-REALISTIC FIRST-PERSON INTERIOR + LIVE DASHBOARD ---
  const floorY = spec.groundClearance + 0.1;
  const dashZ = windBotZ - 0.22;
  const dashY = beltY - 0.1;
  const dashW = spec.width * 0.84;
  const driverX = Math.abs(spec.cockpitOffset[0]);

  bodyGroup.add(
    new THREE.Mesh(new THREE.BoxGeometry(dashW, 0.05, roofLen * 1.18), interiorDarkMat).translateY(floorY).translateZ((rearBotZ + windBotZ) * 0.45)
  );

  // Sculpted upper & lower dashboard with recessed instrument hood binnacle
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(dashW, 0.14, 0.48), dashMat);
  dashUpper.position.set(0, dashY + 0.08, dashZ);
  bodyGroup.add(dashUpper);
  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(dashW * 0.96, 0.18, 0.34), interiorSoftMat);
  dashLower.position.set(0, dashY - 0.06, dashZ - 0.05);
  bodyGroup.add(dashLower);

  // Instrument cluster hood shroud over dials
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.18), dashMat);
  binnacle.position.set(driverX, dashY + 0.14, dashZ - 0.14);
  bodyGroup.add(binnacle);

  // AC vents along dashboard
  for (const vx of [-dashW * 0.38, -0.14, 0.14, dashW * 0.38]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.02), trimBlackMat);
    vent.position.set(vx, dashY + 0.07, dashZ - 0.245);
    bodyGroup.add(vent);
  }

  // Per-player LIVE dynamic instrument cluster canvas!
  let dashCanvasCtx: CanvasRenderingContext2D | null = null;
  let dashTex: THREE.CanvasTexture;
  if (isPlayer) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 168;
    dashCanvasCtx = c.getContext('2d');
    if (dashCanvasCtx) {
      drawLiveDashboardCluster(dashCanvasCtx, 512, 168, {
        speedKmh: 0,
        rpm: spec.idleRpm,
        redlineRpm: spec.redlineRpm,
        fuel: 86,
        gearLabel: '1',
        leftSignal: false,
        rightSignal: false,
        headlights: false,
        odometerKm: 0,
      });
    }
    dashTex = new THREE.CanvasTexture(c);
    dashTex.colorSpace = THREE.SRGBColorSpace;
    dashTex.anisotropy = Math.min(8, anisotropy);
    dashTex.needsUpdate = true;
  } else {
    dashTex = getSharedClusterTex(anisotropy);
  }

  const clusterMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    emissive: 0xffffff,
    emissiveMap: dashTex,
    emissiveIntensity: 0.72,
    roughness: 0.18,
  });
  const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.115), clusterMat);
  cluster.position.set(driverX, dashY + 0.105, dashZ - 0.235);
  cluster.rotation.y = Math.PI;
  bodyGroup.add(cluster);

  // Center infotainment screen
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0b2234, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.14,
  });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.025), screenMat);
  screen.position.set(0, dashY + 0.125, dashZ - 0.22);
  bodyGroup.add(screen);

  // Center console, shift boot, gear lever & handbrake
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.22, 0.94), interiorSoftMat);
  consoleBox.position.set(0, floorY + 0.12, dashZ - 0.56);
  bodyGroup.add(consoleBox);

  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.068, 0.09, 10), trimBlackMat);
  boot.position.set(0, floorY + 0.27, dashZ - 0.42);
  bodyGroup.add(boot);
  const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), chromeMat);
  shifter.position.set(0, floorY + 0.34, dashZ - 0.42);
  bodyGroup.add(shifter);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), trimBlackMat);
  knob.position.set(0, floorY + 0.42, dashZ - 0.42);
  bodyGroup.add(knob);

  const handbrakeLever = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.2), trimBlackMat);
  handbrakeLever.position.set(-0.04, floorY + 0.28, dashZ - 0.66);
  handbrakeLever.rotation.x = 0.26;
  bodyGroup.add(handbrakeLever);

  // Working Foot Pedals (Clutch / Brake / Gas!)
  const gasPedalPivot = new THREE.Group();
  gasPedalPivot.position.set(driverX - 0.1, floorY + 0.22, dashZ - 0.08);
  const gasPad = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.11, 0.018), chromeMat);
  gasPad.position.set(0, -0.08, -0.03);
  gasPad.rotation.x = 0.45;
  gasPedalPivot.add(gasPad);
  bodyGroup.add(gasPedalPivot);

  const brakePedalPivot = new THREE.Group();
  brakePedalPivot.position.set(driverX + 0.01, floorY + 0.22, dashZ - 0.08);
  const brakePad = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.02), trimBlackMat);
  brakePad.position.set(0, -0.08, -0.03);
  brakePad.rotation.x = 0.45;
  brakePedalPivot.add(brakePad);
  bodyGroup.add(brakePedalPivot);

  // Detailed Steering Wheel + Column Stalks + Emblem
  const steeringCol = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.18, 10).rotateX(Math.PI / 2), trimBlackMat);
  steeringCol.position.set(driverX, dashY + 0.06, dashZ - 0.28);
  bodyGroup.add(steeringCol);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(driverX, dashY + 0.06, dashZ - 0.365);
  steeringWheel.rotation.x = -0.3;
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 12, 28), trimBlackMat));
  // Red center stripe at top of rim (great visual cue when turning!)
  const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.044, 0.048), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
  topMark.position.set(0, 0.165, 0);
  steeringWheel.add(topMark);
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.045, 16).rotateX(Math.PI / 2), interiorSoftMat);
  steeringWheel.add(swHub);
  const swBadge = buildBrandBadge(spec.brand);
  swBadge.scale.setScalar(0.55);
  swBadge.position.set(0, 0, -0.026);
  swBadge.rotation.y = Math.PI;
  steeringWheel.add(swBadge);
  for (const a of [0, -Math.PI * 0.58, Math.PI * 0.58]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.135, 0.02), chromeMat);
    spoke.position.set(Math.sin(a) * 0.08, -Math.cos(a) * 0.08, 0);
    spoke.rotation.z = a;
    steeringWheel.add(spoke);
  }
  bodyGroup.add(steeringWheel);

  // Bolstered Front Seats + Headrests + Rear Bench
  const seatZ = dashZ - 0.68;
  for (const s of [-1, 1]) {
    const sx = s * driverX;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.45), seatMat);
    cushion.position.set(sx, floorY + 0.2, seatZ);
    bodyGroup.add(cushion);
    for (const bx of [-0.21, 0.21]) {
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.44), seatMat);
      bolster.position.set(sx + bx, floorY + 0.24, seatZ);
      bodyGroup.add(bolster);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.11), seatMat);
    back.position.set(sx, floorY + 0.48, seatZ - 0.2);
    back.rotation.x = -0.18;
    bodyGroup.add(back);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.09), seatMat);
    headrest.position.set(sx, floorY + 0.83, seatZ - 0.25);
    bodyGroup.add(headrest);
  }
  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(dashW * 0.92, 0.48, 0.14), seatMat);
  rearBench.position.set(0, floorY + 0.42, rearBotZ + 0.24);
  rearBench.rotation.x = -0.16;
  bodyGroup.add(rearBench);

  // Interior Rearview Mirror with reflective glass face & Sun Visors
  const rvStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 6), trimBlackMat);
  rvStem.position.set(0, roofY - 0.08, windTopZ - 0.05);
  bodyGroup.add(rvStem);
  const rvHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.062, 0.028), trimBlackMat);
  rvHousing.position.set(0, roofY - 0.13, windTopZ - 0.055);
  bodyGroup.add(rvHousing);
  const rvGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.195, 0.048), mirrorGlassMat);
  rvGlass.position.set(0, roofY - 0.13, windTopZ - 0.07);
  rvGlass.rotation.y = Math.PI;
  bodyGroup.add(rvGlass);
  for (const s of [-1, 1]) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.14), interiorSoftMat);
    visor.position.set(s * driverX, roofY - 0.06, windTopZ - 0.12);
    visor.rotation.x = 0.22;
    bodyGroup.add(visor);
  }

  // --- 5. SIDE WING MIRRORS WITH REFLECTIVE GLASS ---
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.042, 0.058), trimBlackMat);
    arm.position.set(s * (halfW + 0.025), beltY + 0.055, windBotZ - 0.12);
    bodyGroup.add(arm);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.105, 0.11), paintMaterial);
    cap.position.set(s * (halfW + 0.095), beltY + 0.07, windBotZ - 0.12);
    bodyGroup.add(cap);
    const mFace = new THREE.Mesh(new THREE.PlaneGeometry(0.135, 0.082), mirrorGlassMat);
    mFace.position.set(s * (halfW + 0.095), beltY + 0.07, windBotZ - 0.178);
    mFace.rotation.y = Math.PI;
    bodyGroup.add(mFace);
    const mirSig = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.018, 0.02), s > 0 ? leftSignalMat : rightSignalMat);
    mirSig.position.set(s * (halfW + 0.105), beltY + 0.07, windBotZ - 0.062);
    bodyGroup.add(mirSig);

    const handleZs = spec.bodyStyle === 'hatch' || spec.bodyStyle === 'kei' ? [0.0] : [0.08, -0.78];
    for (const hz of handleZs) {
      const hMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.03, 0.16),
        spec.id === 'malibu' || spec.id === 'epica' ? chromeMat : trimBlackMat
      );
      hMesh.position.set(s * (halfW + 0.01), beltY - 0.12, hz * (spec.length / 4.4));
      bodyGroup.add(hMesh);
    }
  }

  // Roof rails & rear spoiler
  if (spec.hasRoofRails) {
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.052, roofLen * 0.84), rimMat);
      rail.position.set(s * (topHalfW - 0.06), roofY + 0.068, roofCenterZ);
      bodyGroup.add(rail);
    }
  }
  if (spec.hasRearSpoiler) {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(roofW * 0.9, 0.042, 0.2), paintMaterial);
    spoiler.position.set(
      0,
      spec.bodyStyle === 'sedan' ? beltY + 0.06 : roofY + 0.04,
      spec.bodyStyle === 'sedan' ? -halfL + 0.14 : roofBackZ - 0.04
    );
    spoiler.rotation.x = 0.14;
    bodyGroup.add(spoiler);
  }

  // --- 6. FRONT FASCIA: Grille, Emblem, Projector Headlights & LED DRLs ---
  const frontZ = halfL + 0.02;
  const lampY = spec.bodyStyle === 'van'
    ? spec.groundClearance + 0.45
    : spec.bodyStyle === 'suv'
      ? spec.groundClearance + 0.65
      : spec.groundClearance + 0.46;

  const gW = spec.width * 0.48;
  const gH = spec.bodyStyle === 'van' ? 0.16 : spec.bodyStyle === 'suv' ? 0.24 : 0.16;
  const grilleGroup = new THREE.Group();
  grilleGroup.add(
    new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.05), trimBlackMat).translateY(lampY - 0.03).translateZ(frontZ - 0.02)
  );
  if (['split_bowtie', 'chrome_bar', 'suv_twin'].includes(spec.grilleStyle)) {
    grilleGroup.add(new THREE.Mesh(new THREE.BoxGeometry(gW * 1.04, 0.036, 0.068), chromeMat).translateY(lampY - 0.02).translateZ(frontZ - 0.015));
  } else if (['slim_hex', 'wide_mesh'].includes(spec.grilleStyle)) {
    grilleGroup.add(new THREE.Mesh(new THREE.BoxGeometry(gW * 1.05, 0.022, 0.065), chromeMat).translateY(lampY + gH * 0.44).translateZ(frontZ - 0.015));
  }
  grilleGroup.add(new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.56, 0.11, 0.048), trimBlackMat).translateY(spec.groundClearance + 0.17).translateZ(frontZ - 0.015));

  const frontBadge = buildBrandBadge(spec.brand);
  frontBadge.position.set(0, lampY - 0.015, frontZ + 0.022);
  grilleGroup.add(frontBadge);
  bodyGroup.add(grilleGroup);

  const hlX = spec.width * 0.34;
  const addHeadlightPair = (w: number, hh: number, yOff: number, isRound = false, tiltZ = 0) => {
    for (const s of [-1, 1]) {
      const hlMat = s > 0 ? headlightLeftMat : headlightRightMat;
      const dMat = s > 0 ? drlLeftMat : drlRightMat;
      // Dark housing bezel
      const housing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.035, hh + 0.03, 0.058), trimBlackMat);
      housing.position.set(s * hlX, lampY + yOff, frontZ - 0.025);
      housing.rotation.z = s * tiltZ;
      bodyGroup.add(housing);

      const lens = isRound
        ? new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.48, 0.056, 18).rotateX(Math.PI / 2), hlMat)
        : new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.058), hlMat);
      lens.position.set(s * hlX, lampY + yOff, frontZ - 0.012);
      lens.rotation.z = s * tiltZ;
      bodyGroup.add(lens);

      // LED DRL signature strip
      const drl = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.018, 0.062), dMat);
      drl.position.set(s * hlX, lampY + yOff - hh * 0.36, frontZ - 0.008);
      drl.rotation.z = s * tiltZ;
      bodyGroup.add(drl);

      // Amber turn signal pod
      const sig = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, hh * 0.72, 0.062), s > 0 ? leftSignalMat : rightSignalMat);
      sig.position.set(s * (hlX + w * 0.56), lampY + yOff, frontZ - 0.028);
      bodyGroup.add(sig);
    }
  };

  switch (spec.headlightStyle) {
    case 'damas_rect': addHeadlightPair(0.24, 0.16, 0.01); break;
    case 'matiz_round': addHeadlightPair(0.25, 0.25, 0.03, true); break;
    case 'tico_box': addHeadlightPair(0.26, 0.12, 0.0); break;
    case 'cobalt_bulb': addHeadlightPair(0.32, 0.18, 0.02, false, -0.08); break;
    case 'gentra_almond': addHeadlightPair(0.34, 0.11, 0.01, false, -0.14); break;
    case 'nexia2_trap': addHeadlightPair(0.31, 0.12, 0.0, false, -0.06); break;
    case 'nexia3_swept': addHeadlightPair(0.33, 0.14, 0.02, false, -0.12); break;
    case 'spark_sharp': addHeadlightPair(0.32, 0.18, 0.04, false, -0.22); break;
    case 'onix_slim': addHeadlightPair(0.36, 0.075, 0.02, false, -0.08); break;
    case 'malibu_razor': addHeadlightPair(0.4, 0.058, 0.02, false, -0.06); break;
    case 'tracker_split':
      addHeadlightPair(0.3, 0.044, 0.07, false, -0.05);
      addHeadlightPair(0.2, 0.09, -0.07);
      break;
    case 'captiva_tall': addHeadlightPair(0.36, 0.16, 0.02, false, -0.05); break;
    case 'epica_wide': addHeadlightPair(0.36, 0.14, 0.01, false, -0.04); break;
  }

  // --- 7. REAR FASCIA: LED Taillights, Brake Lights, Reverse, Exhaust ---
  const rearZ = -halfL - 0.015;
  const tailY = spec.bodyStyle === 'van' ? spec.groundClearance + 0.48 : spec.bodyStyle === 'suv' ? spec.groundClearance + 0.68 : spec.groundClearance + 0.54;
  const tailW = spec.width * 0.25;
  const tailH = spec.bodyStyle === 'van' ? 0.24 : spec.id === 'malibu' || spec.id === 'onix' ? 0.09 : 0.14;
  for (const s of [-1, 1]) {
    const tMat = s > 0 ? tailLeftMat : tailRightMat;
    const bMat = s > 0 ? brakeLeftMat : brakeRightMat;
    bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(tailW + 0.025, tailH + 0.025, 0.052), trimBlackMat).translateX(s * spec.width * 0.34).translateY(tailY).translateZ(rearZ + 0.022));
    bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(tailW, tailH, 0.056), tMat).translateX(s * spec.width * 0.34).translateY(tailY).translateZ(rearZ + 0.018));
    bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(tailW * 0.58, tailH * 0.66, 0.06), bMat).translateX(s * spec.width * 0.32).translateY(tailY).translateZ(rearZ + 0.014));
    bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(tailW * 0.28, tailH * 0.32, 0.06), reverseLightMat).translateX(s * spec.width * 0.24).translateY(tailY - tailH * 0.18).translateZ(rearZ + 0.012));
    bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(tailW * 0.26, tailH * 0.42, 0.062), s > 0 ? leftSignalMat : rightSignalMat).translateX(s * spec.width * 0.42).translateY(tailY + tailH * 0.18).translateZ(rearZ + 0.012));
  }
  bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.032, 0.04), brakeLeftMat).translateY(spec.bodyStyle === 'van' || spec.bodyStyle === 'hatch' ? roofY - 0.065 : beltY + 0.045).translateZ(rearBotZ - 0.03));

  const rearBadge = buildBrandBadge(spec.brand);
  rearBadge.position.set(0, tailY + 0.04, rearZ + 0.024);
  rearBadge.rotation.y = Math.PI;
  bodyGroup.add(rearBadge);

  const exGeo = new THREE.CylinderGeometry(0.038, 0.042, 0.15, 14).rotateX(Math.PI / 2);
  for (const ex of spec.dualExhaust ? [-spec.width * 0.29, spec.width * 0.29] : [-spec.width * 0.28]) {
    bodyGroup.add(new THREE.Mesh(exGeo, chromeMat).translateX(ex).translateY(spec.groundClearance + 0.08).translateZ(rearZ + 0.01));
  }

  // Uzbek License Plates
  const plateTexture = createUzbekPlateTexture(plate, anisotropy);
  const plateFrontMat = new THREE.MeshStandardMaterial({ map: plateTexture, roughness: 0.32, metalness: 0.12 });
  const plateRearMat = new THREE.MeshStandardMaterial({ map: plateTexture, roughness: 0.32, metalness: 0.12 });
  const plateGeo = new THREE.BoxGeometry(0.52, 0.115, 0.018);
  bodyGroup.add(new THREE.Mesh(plateGeo, plateFrontMat).translateY(spec.groundClearance + 0.22).translateZ(frontZ + 0.06));
  const rearPlate = new THREE.Mesh(plateGeo, plateRearMat);
  rearPlate.position.set(0, spec.groundClearance + 0.35, rearZ - 0.028);
  rearPlate.rotation.y = Math.PI;
  bodyGroup.add(rearPlate);

  // Headlight beams
  let headlightBeamLeft: THREE.SpotLight | undefined;
  let headlightBeamRight: THREE.SpotLight | undefined;
  let headlightConeGroup: THREE.Group | undefined;
  if (isPlayer) {
    headlightConeGroup = new THREE.Group();
    const coneGeo = new THREE.ConeGeometry(2.3, 14, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 7);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff5d6, transparent: true, opacity: 0.095, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    for (const s of [-1, 1]) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(s * hlX, lampY, frontZ + 0.06);
      cone.rotation.x = 0.08;
      headlightConeGroup.add(cone);
    }
    headlightConeGroup.visible = false;
    bodyGroup.add(headlightConeGroup);
    if (!isSoftwareGl) {
      headlightBeamLeft = new THREE.SpotLight(0xfff4d6, 0, 54, Math.PI / 5, 0.6, 1.25);
      headlightBeamLeft.position.set(hlX, lampY, frontZ + 0.12);
      headlightBeamLeft.target.position.set(hlX * 0.5, 0, frontZ + 26);
      bodyGroup.add(headlightBeamLeft, headlightBeamLeft.target);
      headlightBeamRight = new THREE.SpotLight(0xfff4d6, 0, 54, Math.PI / 5, 0.6, 1.25);
      headlightBeamRight.position.set(-hlX, lampY, frontZ + 0.12);
      headlightBeamRight.target.position.set(-hlX * 0.5, 0, frontZ + 26);
      bodyGroup.add(headlightBeamRight, headlightBeamRight.target);
    }
  }

  // --- 8. 4 ARTICULATED REALISTIC WHEELS ---
  const wheelX = spec.trackWidth / 2;
  const isLuxury = ['malibu', 'onix', 'tracker', 'captiva', 'epica'].includes(spec.id);
  const frontWheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  for (const [wx, wz, isFront] of [
    [wheelX, frontAxleZ, true],
    [-wheelX, frontAxleZ, true],
    [wheelX, rearAxleZ, false],
    [-wheelX, rearAxleZ, false],
  ] as Array<[number, number, boolean]>) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, spec.wheelRadius, wz);
    const wheel = buildWheel(spec.wheelRadius, spec.wheelWidth, rimMat, tireMat, discMat, trimBlackMat, caliperMat, isLuxury);
    pivot.add(wheel);
    root.add(pivot);
    wheelMeshes.push(wheel);
    if (isFront) frontWheelPivots.push(pivot);
  }

  // --- 9. HINGED LEFT-SIDE DRIVER DOOR (+X) & DEFORMABLE RIGHT DOOR (-X) ---
  const doorPivot = new THREE.Group();
  const doorLen = spec.bodyStyle === 'van' ? 0.92 : 0.98;
  const doorH = beltY - spec.groundClearance - 0.16;
  const leftDoorBasePos = new THREE.Vector3(halfW - 0.015, spec.groundClearance + 0.14 + doorH / 2, windBotZ - 0.08);
  doorPivot.position.copy(leftDoorBasePos);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, doorLen), paintMaterial);
  doorPanel.position.set(0.015, 0, -doorLen / 2);
  doorPanel.castShadow = true;
  doorPivot.add(doorPanel);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.16), chromeMat);
  doorHandle.position.set(0.05, doorH * 0.25, -doorLen * 0.78);
  doorPivot.add(doorHandle);
  bodyGroup.add(doorPivot);

  const rightDoorBasePos = new THREE.Vector3(-halfW + 0.015, spec.groundClearance + 0.14 + doorH / 2, windBotZ - 0.08);
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.copy(rightDoorBasePos);
  const rightDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, doorLen), paintMaterial);
  rightDoorPanel.position.set(-0.015, 0, -doorLen / 2);
  rightDoorPanel.castShadow = true;
  rightDoorPivot.add(rightDoorPanel);
  const rightDoorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.16), chromeMat);
  rightDoorHandle.position.set(-0.05, doorH * 0.25, -doorLen * 0.78);
  rightDoorPivot.add(rightDoorHandle);
  bodyGroup.add(rightDoorPivot);

  // Scratch & dent overlay decals (front, rear, left, right)
  const scratchTex = getSharedScratchTex(anisotropy);
  const makeScratchMat = () =>
    new THREE.MeshBasicMaterial({
      map: scratchTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  const scratchFrontMat = makeScratchMat();
  const scratchRearMat = makeScratchMat();
  const scratchLeftMat = makeScratchMat();
  const scratchRightMat = makeScratchMat();

  const scratchFront = new THREE.Mesh(new THREE.PlaneGeometry(spec.width * 0.68, 0.34), scratchFrontMat);
  scratchFront.position.set(0, spec.groundClearance + 0.34, frontZ + 0.055);
  scratchFront.visible = false;
  bodyGroup.add(scratchFront);

  const scratchRear = new THREE.Mesh(new THREE.PlaneGeometry(spec.width * 0.68, 0.34), scratchRearMat);
  scratchRear.position.set(0, spec.groundClearance + 0.36, rearZ - 0.045);
  scratchRear.rotation.y = Math.PI;
  scratchRear.visible = false;
  bodyGroup.add(scratchRear);

  const scratchLeft = new THREE.Mesh(new THREE.PlaneGeometry(doorLen * 1.15, doorH * 0.78), scratchLeftMat);
  scratchLeft.position.set(halfW + 0.048, spec.groundClearance + 0.18 + doorH / 2, windBotZ - 0.08 - doorLen * 0.5);
  scratchLeft.rotation.y = Math.PI / 2;
  scratchLeft.visible = false;
  bodyGroup.add(scratchLeft);

  const scratchRight = new THREE.Mesh(new THREE.PlaneGeometry(doorLen * 1.15, doorH * 0.78), scratchRightMat);
  scratchRight.position.set(-halfW - 0.048, spec.groundClearance + 0.18 + doorH / 2, windBotZ - 0.08 - doorLen * 0.5);
  scratchRight.rotation.y = -Math.PI / 2;
  scratchRight.visible = false;
  bodyGroup.add(scratchRight);

  // --- 10. DELIVERY ROOF CARGO BOX ---
  const cargoMesh = new THREE.Group();
  const cargoMat = new THREE.MeshStandardMaterial({ color: 0xb08452, roughness: 0.82 });
  const cBox = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(0.95, roofW * 0.72), 0.42, Math.min(1.05, roofLen * 0.65)),
    cargoMat
  );
  cBox.position.y = 0.21;
  cBox.castShadow = true;
  cargoMesh.add(cBox);
  const strapMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 });
  for (const sz of [0.18, -0.18]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(cBox.geometry.parameters.width + 0.04, 0.44, 0.06), strapMat);
    strap.position.set(0, 0.21, sz);
    cargoMesh.add(strap);
  }
  cargoMesh.position.set(0, roofY + 0.05, roofCenterZ);
  cargoMesh.visible = false;
  bodyGroup.add(cargoMesh);

  let currentPlateTex = plateTexture;
  const _baseColor = new THREE.Color(basePaintHex);
  const _mudColor = new THREE.Color(0x6e5a44);

  const applyDirtColor = () => {
    _baseColor.set(basePaintHex);
    paintMaterial.color.copy(_baseColor).lerp(_mudColor, currentDirt * 0.52);
    paintMaterial.roughness = THREE.MathUtils.lerp(basePaintRoughness, 0.92, currentDirt);
    paintMaterial.clearcoat = THREE.MathUtils.lerp(basePaintClearcoat, 0.06, currentDirt);
  };

  const setPaint = (nextPaint: PaintOption) => {
    basePaintHex = nextPaint.hex;
    basePaintRoughness = nextPaint.roughness;
    basePaintClearcoat = nextPaint.clearcoat;
    paintMaterial.metalness = nextPaint.metalness;
    applyDirtColor();
    paintMaterial.needsUpdate = true;
  };

  const setDirt = (dirt01: number) => {
    const clamped = THREE.MathUtils.clamp(dirt01, 0, 1);
    if (Math.abs(clamped - currentDirt) < 0.01) return;
    currentDirt = clamped;
    applyDirtColor();
  };

  const setPlate = (nextPlate: PlateConfig, aniso = anisotropy) => {
    const nextTex = createUzbekPlateTexture(nextPlate, aniso);
    plateFrontMat.map = nextTex;
    plateRearMat.map = nextTex;
    plateFrontMat.needsUpdate = true;
    plateRearMat.needsUpdate = true;
    currentPlateTex.dispose();
    currentPlateTex = nextTex;
  };

  const setLights = (st: CarLightState) => {
    lastLightState = st;
    const hlOn = st.headlights;
    headlightLeftMat.emissiveIntensity = brokenHL ? 0 : hlOn ? 3.4 : 0.14;
    headlightRightMat.emissiveIntensity = brokenHR ? 0 : hlOn ? 3.4 : 0.14;
    drlLeftMat.emissiveIntensity = brokenHL ? 0 : hlOn ? 1.8 : 0.55;
    drlRightMat.emissiveIntensity = brokenHR ? 0 : hlOn ? 1.8 : 0.55;
    tailLeftMat.emissiveIntensity = brokenTL ? 0 : hlOn ? 2.0 : 0.18;
    tailRightMat.emissiveIntensity = brokenTR ? 0 : hlOn ? 2.0 : 0.18;
    brakeLeftMat.emissiveIntensity = brokenTL ? 0 : st.braking ? 3.8 : hlOn ? 1.5 : 0.14;
    brakeRightMat.emissiveIntensity = brokenTR ? 0 : st.braking ? 3.8 : hlOn ? 1.5 : 0.14;
    reverseLightMat.emissiveIntensity = st.reversing ? 2.8 : 0.05;
    leftSignalMat.emissiveIntensity = brokenHL && brokenTL ? 0 : st.leftSignal ? 3.8 : 0.05;
    rightSignalMat.emissiveIntensity = brokenHR && brokenTR ? 0 : st.rightSignal ? 3.8 : 0.05;
    if (headlightConeGroup) headlightConeGroup.visible = hlOn && (!brokenHL || !brokenHR);
    if (headlightBeamLeft) headlightBeamLeft.intensity = hlOn && !brokenHL ? 15 : 0;
    if (headlightBeamRight) headlightBeamRight.intensity = hlOn && !brokenHR ? 15 : 0;
  };

  const applyDamage = (dmg: CarDamageState) => {
    const f = THREE.MathUtils.clamp(dmg.front, 0, 1);
    const r = THREE.MathUtils.clamp(dmg.rear, 0, 1);
    const l = THREE.MathUtils.clamp(dmg.left, 0, 1);
    const rt = THREE.MathUtils.clamp(dmg.right, 0, 1);
    const ws = THREE.MathUtils.clamp(dmg.windshield, 0, 1);
    const sc = THREE.MathUtils.clamp(dmg.scratches, 0, 1);

    // Front bumper hangs/drops, pushes in, twists
    fBumper.position.set(f * 0.04, fBumperBasePos.y - f * 0.085, fBumperBasePos.z - f * 0.14);
    fBumper.rotation.set(f * 0.12, -f * 0.08, -f * 0.095);
    fBumper.scale.set(1 - f * 0.04, 1 - f * 0.06, 1 - f * 0.22);

    // Front grille crushes inward slightly
    grilleGroup.position.set(0, -f * 0.03, -f * 0.11);
    grilleGroup.rotation.set(f * 0.06, 0, f * 0.045);

    // Hood buckles & pops slightly upward on front impacts!
    hoodMesh.position.set(0, hoodBasePos.y + f * 0.11, hoodBasePos.z - f * 0.08);
    hoodMesh.rotation.set(hoodBaseRotX - f * 0.28, 0, f * 0.055);
    hoodMesh.scale.set(1, 1, 1 - f * 0.08);

    // Rear bumper & diffuser sag and crush inward
    rBumper.position.set(-r * 0.03, rBumperBasePos.y - r * 0.08, rBumperBasePos.z + r * 0.14);
    rBumper.rotation.set(-r * 0.12, r * 0.075, r * 0.085);
    rBumper.scale.set(1 - r * 0.03, 1 - r * 0.05, 1 - r * 0.2);

    rearDiffuser.position.set(0, rearDiffuserBasePos.y - r * 0.05, rearDiffuserBasePos.z + r * 0.11);
    rearDiffuser.rotation.z = -r * 0.07;

    // Trunk pops upward / caves in on rear impacts
    if (spec.bodyStyle === 'sedan') {
      trunkMesh.position.set(0, trunkBasePos.y + r * 0.095, trunkBasePos.z + r * 0.06);
      trunkMesh.rotation.set(trunkBaseRotX + r * 0.26, 0, -r * 0.045);
    } else {
      trunkMesh.position.set(0, trunkBasePos.y - r * 0.02, trunkBasePos.z + r * 0.11);
      trunkMesh.rotation.set(trunkBaseRotX - r * 0.14, 0, r * 0.04);
    }

    // Left (+X) & right (-X) door deformation (dent inward + subtle warp)
    doorPivot.position.set(leftDoorBasePos.x - l * 0.085, leftDoorBasePos.y - l * 0.02, leftDoorBasePos.z);
    doorPanel.rotation.z = l * 0.12;
    doorPanel.rotation.y = l * 0.08;

    rightDoorPivot.position.set(rightDoorBasePos.x + rt * 0.085, rightDoorBasePos.y - rt * 0.02, rightDoorBasePos.z);
    rightDoorPanel.rotation.z = -rt * 0.12;
    rightDoorPanel.rotation.y = -rt * 0.08;

    // Broken individual headlights & taillights turn cracked dark charcoal!
    brokenHL = dmg.headlightLeftBroken;
    brokenHR = dmg.headlightRightBroken;
    brokenTL = dmg.taillightLeftBroken;
    brokenTR = dmg.taillightRightBroken;

    headlightLeftMat.color.setHex(brokenHL ? 0x1e242b : 0xf4f9ff);
    headlightLeftMat.roughness = brokenHL ? 0.92 : 0.1;
    headlightRightMat.color.setHex(brokenHR ? 0x1e242b : 0xf4f9ff);
    headlightRightMat.roughness = brokenHR ? 0.92 : 0.1;
    drlLeftMat.color.setHex(brokenHL ? 0x262b30 : 0xffffff);
    drlRightMat.color.setHex(brokenHR ? 0x262b30 : 0xffffff);

    tailLeftMat.color.setHex(brokenTL ? 0x231719 : 0x991b22);
    tailLeftMat.roughness = brokenTL ? 0.9 : 0.18;
    tailRightMat.color.setHex(brokenTR ? 0x231719 : 0x991b22);
    tailRightMat.roughness = brokenTR ? 0.9 : 0.18;
    brakeLeftMat.color.setHex(brokenTL ? 0x231719 : 0xaa1820);
    brakeRightMat.color.setHex(brokenTR ? 0x231719 : 0xaa1820);

    // Cracked windshield spiderweb overlay
    windshieldCrackOverlay.visible = ws > 0.08;
    crackMat.opacity = Math.min(0.95, ws * 1.15);

    // Scratches & bruise dent decals
    scratchFront.visible = f > 0.08 || sc > 0.25;
    scratchFrontMat.opacity = Math.min(0.92, Math.max(f * 0.95, sc * 0.55));
    scratchRear.visible = r > 0.08 || sc > 0.28;
    scratchRearMat.opacity = Math.min(0.92, Math.max(r * 0.95, sc * 0.45));
    scratchLeft.visible = l > 0.08 || sc > 0.3;
    scratchLeftMat.opacity = Math.min(0.92, Math.max(l * 0.95, sc * 0.45));
    scratchRight.visible = rt > 0.08 || sc > 0.3;
    scratchRightMat.opacity = Math.min(0.92, Math.max(rt * 0.95, sc * 0.45));

    setLights(lastLightState);
  };

  const updateDashboard = (st: LiveDashState) => {
    if (!dashCanvasCtx) return;
    drawLiveDashboardCluster(dashCanvasCtx, 512, 168, st);
    dashTex.needsUpdate = true;
  };

  const updatePedals = (throttle: number, brake: number) => {
    gasPedalPivot.rotation.x = -throttle * 0.35;
    brakePedalPivot.rotation.x = -brake * 0.35;
  };

  const setEnvIntensity = (val: number) => {
    paintMaterial.envMapIntensity = val;
    glassMat.envMapIntensity = val * 1.25;
    chromeMat.envMapIntensity = val * 1.2;
    mirrorGlassMat.envMapIntensity = val * 1.4;
  };

  const dispose = () => {
    currentPlateTex.dispose();
    if (isPlayer) dashTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          if (mat && mat !== shadowMat) mat.dispose();
        });
      }
    });
    shadowMat.dispose();
  };

  return {
    root,
    bodyGroup,
    doorPivot,
    cargoMesh,
    steeringWheel,
    frontWheelPivots,
    wheelMeshes,
    paintMaterial,
    headlightMats: [headlightLeftMat, headlightRightMat],
    brakeLightMats: [brakeLeftMat, brakeRightMat],
    tailLightMats: [tailLeftMat, tailRightMat],
    reverseLightMats: [reverseLightMat],
    leftSignalMats: [leftSignalMat],
    rightSignalMats: [rightSignalMat],
    headlightBeamLeft,
    headlightBeamRight,
    headlightConeGroup,
    plateFrontMat,
    plateRearMat,
    plateTexture: currentPlateTex,
    contactShadow,
    setPaint,
    setPlate,
    setLights,
    setDoorAngle: (rad: number) => { doorPivot.rotation.y = rad; },
    setCargoVisible: (visible: boolean, colorHex = 0xb08452) => {
      cargoMesh.visible = visible;
      cargoMat.color.setHex(colorHex);
    },
    setDirt,
    applyDamage,
    updateDashboard,
    updatePedals,
    setEnvIntensity,
    dispose,
  };
}
