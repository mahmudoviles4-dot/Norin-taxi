import * as THREE from 'three';

export interface HumanStyleOptions {
  gender?: 'male' | 'female';
  skinHex?: number;
  topHex?: number;
  pantsHex?: number;
  shoesHex?: number;
  hairHex?: number;
  hasDoppi?: boolean; // Traditional Uzbek embroidered skullcap
  hasScarf?: boolean; // Uzbek headscarf / romol
  hasJacket?: boolean;
  isDriver?: boolean;
}

export type HumanAnimState = 'idle' | 'walk' | 'sprint' | 'crouch' | 'jump' | 'sit' | 'wave';

export interface ArticulatedHuman {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  animate: (state: HumanAnimState, time: number, speed01?: number) => void;
  dispose: () => void;
}

const faceCache = new Map<string, THREE.CanvasTexture>();
const doppiCache = new Map<string, THREE.CanvasTexture>();

function getFaceTexture(skinHex: number, gender: 'male' | 'female'): THREE.CanvasTexture {
  const key = `${skinHex}_${gender}`;
  const cached = faceCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(skinHex);
  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  // Soft cheek warmth & jaw shading
  const blush = ctx.createRadialGradient(84, 152, 4, 84, 152, 34);
  blush.addColorStop(0, gender === 'female' ? 'rgba(215, 95, 95, 0.25)' : 'rgba(180, 95, 70, 0.14)');
  blush.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = blush;
  ctx.fillRect(40, 110, 90, 90);
  const blushR = ctx.createRadialGradient(172, 152, 4, 172, 152, 34);
  blushR.addColorStop(0, gender === 'female' ? 'rgba(215, 95, 95, 0.25)' : 'rgba(180, 95, 70, 0.14)');
  blushR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = blushR;
  ctx.fillRect(126, 110, 90, 90);

  // Face center around UV (0.5, 0.5)
  // Eyebrows
  ctx.strokeStyle = '#261b14';
  ctx.lineWidth = gender === 'male' ? 6.5 : 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(86, 108);
  ctx.quadraticCurveTo(101, 101, 114, 107);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(142, 107);
  ctx.quadraticCurveTo(155, 101, 170, 108);
  ctx.stroke();

  // Eyes
  for (const ex of [100, 156]) {
    ctx.fillStyle = '#f6f6f6';
    ctx.beginPath();
    ctx.ellipse(ex, 124, 11.5, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2416';
    ctx.beginPath();
    ctx.arc(ex, 124, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0e0a08';
    ctx.beginPath();
    ctx.arc(ex, 124, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.8, 122, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // Upper lash line
    ctx.strokeStyle = '#1f140d';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(ex, 124, 11.5, 7.2, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  // Subtle nose bridge & nostril shadow
  ctx.fillStyle = 'rgba(110, 62, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(128, 148, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lips
  ctx.fillStyle = gender === 'female' ? '#b85b5c' : '#a86759';
  ctx.beginPath();
  ctx.moveTo(111, 173);
  ctx.quadraticCurveTo(128, 181, 145, 173);
  ctx.quadraticCurveTo(128, 168, 111, 173);
  ctx.fill();
  ctx.strokeStyle = 'rgba(85, 38, 32, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(111, 173);
  ctx.quadraticCurveTo(128, 176, 145, 173);
  ctx.stroke();

  // Subtle stubble on men
  if (gender === 'male') {
    ctx.fillStyle = 'rgba(35, 25, 20, 0.08)';
    ctx.beginPath();
    ctx.ellipse(128, 188, 38, 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  faceCache.set(key, tex);
  return tex;
}

function getDoppiTexture(): THREE.CanvasTexture {
  const key = 'uz_doppi';
  const cached = doppiCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#10161d';
  ctx.fillRect(0, 0, 256, 128);
  // Classic white almond (*bodom*) Uzbek embroidery motifs
  ctx.fillStyle = '#f4f6f8';
  for (let i = 0; i < 4; i++) {
    const cx = 32 + i * 64;
    ctx.beginPath();
    ctx.ellipse(cx, 54, 14, 7, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 12, 86, 4, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 112, 256, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  doppiCache.set(key, tex);
  return tex;
}

export function buildHumanCharacter(opts: HumanStyleOptions = {}): ArticulatedHuman {
  const {
    gender = 'male',
    skinHex = 0xdfac84,
    topHex = 0x0f766e,
    pantsHex = 0x1e293b,
    shoesHex = 0x26292e,
    hairHex = 0x201812,
    hasDoppi = false,
    hasScarf = false,
    hasJacket = true,
  } = opts;

  const isFem = gender === 'female';
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72, metalness: 0.02 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture(skinHex, gender),
    roughness: 0.7,
    metalness: 0.02,
  });
  const topMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.84, metalness: 0.03 });
  const innerShirtMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.88, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoesHex, roughness: 0.65, metalness: 0.08 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.86 });

  const hips = new THREE.Group();
  hips.position.y = isFem ? 0.9 : 0.94;
  root.add(hips);

  // Pelvis / hip rounded block
  const pelvisGeo = new THREE.CylinderGeometry(isFem ? 0.145 : 0.138, isFem ? 0.155 : 0.132, 0.18, 12);
  pelvisGeo.scale(1.12, 1, 0.8);
  const pelvis = new THREE.Mesh(pelvisGeo, isFem && hasScarf ? topMat : pantsMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Belt
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(isFem ? 0.148 : 0.142, isFem ? 0.148 : 0.142, 0.035, 12).scale(1.12, 1, 0.82),
    new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.48 })
  );
  belt.position.y = 0.075;
  hips.add(belt);

  // Spine & sculpted torso
  const spine = new THREE.Group();
  spine.position.y = 0.09;
  hips.add(spine);

  const chestGeo = new THREE.CylinderGeometry(isFem ? 0.15 : 0.175, isFem ? 0.125 : 0.138, 0.44, 14);
  chestGeo.scale(1.12, 1, 0.72);
  const chest = new THREE.Mesh(chestGeo, topMat);
  chest.position.y = 0.24;
  chest.castShadow = true;
  spine.add(chest);

  // Optional open jacket lapels / crisp collar
  if (hasJacket) {
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.045), innerShirtMat);
    shirtFront.position.set(0, 0.25, 0.105);
    spine.add(shirtFront);
  }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 8, 14), topMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.455, 0);
  spine.add(collar);

  // Optional flared skirt/tunic hem for traditional female attire
  if (isFem && hasScarf) {
    const tunic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.22, 0.34, 14).scale(1.1, 1, 0.82),
      topMat
    );
    tunic.position.y = -0.14;
    tunic.castShadow = true;
    hips.add(tunic);
  }

  // Neck + Sculpted Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.12, 10), skinMat);
  neck.position.y = 0.49;
  spine.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.625;
  spine.add(head);

  const skullGeo = new THREE.SphereGeometry(0.122, 18, 16);
  skullGeo.scale(0.92, 1.08, 0.96);
  const skull = new THREE.Mesh(skullGeo, faceMat);
  // Rotate sphere so UV center (u=0.5) faces +Z forward!
  skull.rotation.y = -Math.PI / 2;
  skull.castShadow = true;
  head.add(skull);

  // Nose & ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.044, 6), skinMat);
  nose.rotation.x = Math.PI / 2 + 0.18;
  nose.position.set(0, -0.01, 0.118);
  head.add(nose);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8).scale(0.55, 1.15, 0.8), skinMat);
    ear.position.set(s * 0.108, -0.005, -0.005);
    head.add(ear);
  }

  // Hair / Uzbek Doppi / Traditional Scarf (*Romol*)
  if (hasScarf) {
    const scarfMat = new THREE.MeshStandardMaterial({ color: topHex === 0x0f766e ? 0xe6d4b5 : 0xf2f0eb, roughness: 0.85 });
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.66), scarfMat);
    wrap.position.set(0, 0.016, -0.018);
    wrap.rotation.x = -0.35;
    head.add(wrap);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.125, 0.16, 12), scarfMat);
    drape.position.set(0, -0.08, -0.04);
    head.add(drape);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.127, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.set(0, 0.02, -0.012);
    hair.rotation.x = -0.25;
    head.add(hair);
    if (isFem) {
      const ponytail = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.022, 0.2, 8), hairMat);
      ponytail.position.set(0, -0.06, -0.125);
      ponytail.rotation.x = 0.25;
      head.add(ponytail);
    }
    if (hasDoppi) {
      const doppiMat = new THREE.MeshStandardMaterial({ map: getDoppiTexture(), roughness: 0.78 });
      const doppi = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.126, 0.072, 12), doppiMat);
      doppi.position.set(0, 0.095, -0.008);
      doppi.rotation.x = -0.14;
      head.add(doppi);
    }
  }

  // Arms (shoulder -> upper arm -> elbow -> forearm -> hand)
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isFem ? 0.195 : 0.228), 0.405, 0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), topMat);
    shoulder.add(cap);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.28, 10), topMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.034, 0.25, 10),
      hasJacket ? topMat : skinMat
    );
    forearm.position.y = -0.125;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8).scale(0.85, 1.15, 0.65), skinMat);
    hand.position.y = -0.265;
    elbow.add(hand);

    spine.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);

  // Legs (hip -> thigh -> knee -> calf -> shoe)
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * (isFem ? 0.088 : 0.095), -0.06, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.42, 12), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.042, 0.4, 12), pantsMat);
    calf.position.y = -0.2;
    calf.castShadow = true;
    knee.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.21), shoeMat);
    shoe.position.set(0, -0.42, 0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    hips.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  const baseHipsY = isFem ? 0.9 : 0.94;

  const animate = (state: HumanAnimState, time: number, speed01 = 1) => {
    // Reset default pose softly
    spine.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    leftArm.shoulder.rotation.set(0, 0, 0.08);
    rightArm.shoulder.rotation.set(0, 0, -0.08);
    leftArm.elbow.rotation.set(-0.12, 0, 0);
    rightArm.elbow.rotation.set(-0.12, 0, 0);
    leftLeg.hip.rotation.set(0, 0, 0);
    rightLeg.hip.rotation.set(0, 0, 0);
    leftLeg.knee.rotation.set(0, 0, 0);
    rightLeg.knee.rotation.set(0, 0, 0);
    hips.position.y = baseHipsY;

    if (state === 'idle') {
      const b = Math.sin(time * 2.1);
      spine.position.y = 0.09 + b * 0.008;
      leftArm.shoulder.rotation.z = 0.1 + b * 0.02;
      rightArm.shoulder.rotation.z = -0.1 - b * 0.02;
      head.rotation.y = Math.sin(time * 0.7) * 0.12;
      return;
    }

    if (state === 'wave') {
      const b = Math.sin(time * 2.4);
      spine.position.y = 0.09 + b * 0.008;
      leftArm.shoulder.rotation.set(0, 0, 2.5 + Math.sin(time * 7.5) * 0.28);
      leftArm.elbow.rotation.set(0, 0, -0.35 + Math.sin(time * 7.5) * 0.18);
      rightArm.shoulder.rotation.z = -0.12;
      head.rotation.y = Math.sin(time * 1.3) * 0.16;
      return;
    }

    if (state === 'sit') {
      hips.position.y = 0.56;
      leftLeg.hip.rotation.x = -1.45;
      rightLeg.hip.rotation.x = -1.45;
      leftLeg.knee.rotation.x = 1.45;
      rightLeg.knee.rotation.x = 1.45;
      leftArm.shoulder.rotation.x = -0.82;
      rightArm.shoulder.rotation.x = -0.82;
      leftArm.elbow.rotation.x = -0.45;
      rightArm.elbow.rotation.x = -0.45;
      return;
    }

    if (state === 'crouch') {
      hips.position.y = baseHipsY - 0.34;
      spine.rotation.x = 0.28;
      leftLeg.hip.rotation.x = -0.78;
      rightLeg.hip.rotation.x = -0.78;
      leftLeg.knee.rotation.x = 1.25;
      rightLeg.knee.rotation.x = 1.25;
      const stride = speed01 > 0.08 ? Math.sin(time * 6.5) * 0.28 : 0;
      leftLeg.hip.rotation.x += stride;
      rightLeg.hip.rotation.x -= stride;
      leftArm.shoulder.rotation.x = -0.25 - stride * 0.6;
      rightArm.shoulder.rotation.x = -0.25 + stride * 0.6;
      return;
    }

    if (state === 'jump') {
      spine.rotation.x = 0.14;
      leftLeg.hip.rotation.x = -0.62;
      rightLeg.hip.rotation.x = -0.18;
      leftLeg.knee.rotation.x = 0.85;
      rightLeg.knee.rotation.x = 0.32;
      leftArm.shoulder.rotation.x = -0.95;
      rightArm.shoulder.rotation.x = -0.65;
      leftArm.elbow.rotation.x = -0.55;
      rightArm.elbow.rotation.x = -0.55;
      return;
    }

    // Walk or Sprint cycle
    const isSprint = state === 'sprint';
    const freq = isSprint ? 12.2 : 7.8;
    const amp = (isSprint ? 0.78 : 0.5) * Math.max(0.35, speed01);
    const phase = time * freq;
    const s = Math.sin(phase);

    hips.position.y = baseHipsY + Math.abs(Math.cos(phase)) * (isSprint ? 0.06 : 0.025) - 0.015;
    spine.rotation.x = isSprint ? 0.2 : 0.05;
    spine.rotation.y = s * (isSprint ? 0.12 : 0.06);

    leftLeg.hip.rotation.x = s * amp;
    rightLeg.hip.rotation.x = -s * amp;
    leftLeg.knee.rotation.x = Math.max(0, -s) * (isSprint ? 0.95 : 0.55);
    rightLeg.knee.rotation.x = Math.max(0, s) * (isSprint ? 0.95 : 0.55);

    leftArm.shoulder.rotation.x = -s * amp * 0.88;
    rightArm.shoulder.rotation.x = s * amp * 0.88;
    leftArm.elbow.rotation.x = isSprint ? -0.95 : -0.28 - Math.max(0, s) * 0.35;
    rightArm.elbow.rotation.x = isSprint ? -0.95 : -0.28 - Math.max(0, -s) * 0.35;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          if (mat && mat !== faceMat) mat.dispose();
        });
      }
    });
    faceMat.dispose();
  };

  return {
    root,
    hips,
    spine,
    head,
    leftShoulder: leftArm.shoulder,
    rightShoulder: rightArm.shoulder,
    leftElbow: leftArm.elbow,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    animate,
    dispose,
  };
}
