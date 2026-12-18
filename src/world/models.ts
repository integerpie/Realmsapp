import * as THREE from 'three';

/**
 * Generates procedural canvas textures for terrain grain and water normal/foam detail.
 * Zero external asset dependencies.
 */
export function createTerrainDetailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6f6f6';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.8 + Math.random() * 2.2;
    const shade = 236 + ((Math.random() * 19) | 0);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(8, 12, 18, 0.55)');
  grad.addColorStop(0.6, 'rgba(8, 12, 18, 0.22)');
  grad.addColorStop(1, 'rgba(8, 12, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export interface CityVisualParts {
  group: THREE.Group;
  bannerMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  bannerMesh: THREE.Mesh;
  selectionRing: THREE.Mesh;
  selectionBeacon: THREE.Mesh;
}

/**
 * Builds a composite architectural settlement pivoted at bottom-center (y = 0)
 * with vivid kingdom-colored roofs, facade trims, banners, and selection highlight.
 */
export function buildCityModel(
  kingdomColor: THREE.Color,
  isCapital: boolean,
  shadowTex: THREE.CanvasTexture,
  castShadow: boolean,
): CityVisualParts {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xc9c2b6,
    roughness: 0.84,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf7f1e3,
    roughness: 0.72,
    metalness: 0.03,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: kingdomColor.clone(),
    emissive: kingdomColor.clone(),
    emissiveIntensity: 0.14,
    roughness: 0.45,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: kingdomColor.clone().lerp(new THREE.Color(0xffffff), 0.12),
    emissive: kingdomColor.clone(),
    emissiveIntensity: 0.1,
    roughness: 0.5,
    metalness: 0.06,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: kingdomColor.clone(),
    emissive: kingdomColor.clone(),
    emissiveIntensity: 0.25,
    roughness: 0.36,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf6c957,
    roughness: 0.22,
    metalness: 0.85,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd778,
    emissive: 0xffa73b,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });

  // 1. Contact shadow grounded at y=0.02
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.45 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  group.add(shadowPlane);

  // 2. Beveled stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.26, 8), stoneMat);
  plinth.position.y = 0.13;
  plinth.castShadow = castShadow;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 3. Main keep body + kingdom-colored wall trim band
  const keepHeight = isCapital ? 0.95 : 0.65;
  const keep = new THREE.Mesh(new THREE.BoxGeometry(0.86, keepHeight, 0.82), wallMat);
  keep.position.y = 0.26 + keepHeight / 2;
  keep.castShadow = castShadow;
  keep.receiveShadow = true;
  group.add(keep);

  const keepTrim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.88), accentMat);
  keepTrim.position.y = 0.26 + keepHeight - 0.08;
  group.add(keepTrim);

  // 4. Vivid kingdom-colored pitched roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.62, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.26 + keepHeight + 0.31;
  roof.castShadow = castShadow;
  group.add(roof);

  // 5. Flanking watchtower
  const towerHeight = isCapital ? 1.35 : 0.9;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, towerHeight, 8), stoneMat);
  tower.position.set(0.48, 0.26 + towerHeight / 2, 0.28);
  tower.castShadow = castShadow;
  group.add(tower);

  const towerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 8), accentMat);
  towerBand.position.set(0.48, 0.26 + towerHeight - 0.1, 0.28);
  group.add(towerBand);

  // 6. Watchtower spire in kingdom color
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.44, 8), roofMat);
  spire.position.set(0.48, 0.26 + towerHeight + 0.22, 0.28);
  spire.castShadow = castShadow;
  group.add(spire);

  // 7. Side cottage wing + kingdom-colored facade accent & roof
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.52), wallMat);
  wing.position.set(-0.48, 0.26 + 0.22, -0.22);
  wing.castShadow = castShadow;
  group.add(wing);

  const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.56), accentMat);
  wingTrim.position.set(-0.48, 0.26 + 0.4, -0.22);
  group.add(wingTrim);

  const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.34, 4), roofMat);
  wingRoof.rotation.y = Math.PI / 4;
  wingRoof.position.set(-0.48, 0.26 + 0.44 + 0.17, -0.22);
  group.add(wingRoof);

  // 8. Warm lantern glow
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), lanternMat);
  lantern.position.set(0, 0.52, 0.42);
  group.add(lantern);

  // 9. Flagpole + Larger vivid banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.8, 6), goldMat);
  pole.position.set(0.48, 0.26 + towerHeight + 0.62, 0.28);
  group.add(pole);

  const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.36), bannerMat);
  bannerMesh.position.set(0.81, 0.26 + towerHeight + 0.82, 0.28);
  group.add(bannerMesh);

  // 10-11. Capital golden crown finial & bastion wall ring
  if (isCapital) {
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), goldMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.set(0, 0.26 + keepHeight + 0.66, 0);
    group.add(crownRing);

    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.22, 8, 1, true), stoneMat);
    bastion.position.y = 0.24;
    group.add(bastion);
  }

  // Prominent pulsing selection halo ring
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(1.22, 1.62, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.14;
  selectionRing.visible = false;
  group.add(selectionRing);

  // Floating selection diamond beacon above selected capital
  const selectionBeacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshBasicMaterial({ color: 0xffe46b, toneMapped: false }),
  );
  selectionBeacon.position.set(0, (isCapital ? 2.55 : 2.1), 0);
  selectionBeacon.visible = false;
  group.add(selectionBeacon);

  return { group, bannerMat, roofMat, accentMat, bannerMesh, selectionRing, selectionBeacon };
}

/**
 * Builds a composite 5-part naval vessel (boat, warship, or blockade fleet).
 */
export function buildShipModel(
  kingdomColor: THREE.Color,
  isWarship: boolean,
  castShadow: boolean,
): { group: THREE.Group; sailMesh: THREE.Mesh } {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: isWarship ? 0x4b3324 : 0x7a5436,
    roughness: 0.78,
    metalness: 0.08,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xb88b5b,
    roughness: 0.72,
    metalness: 0.04,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    color: isWarship ? kingdomColor : kingdomColor.clone().lerp(new THREE.Color(0xf6f0e4), 0.55),
    roughness: 0.52,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd9b15f,
    roughness: 0.3,
    metalness: 0.75,
  });

  // 1. Hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 1.05), hullMat);
  hull.position.y = 0.12;
  hull.castShadow = castShadow;
  group.add(hull);

  // 2. Prow
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), hullMat);
  prow.rotation.x = Math.PI / 2;
  prow.rotation.y = Math.PI / 4;
  prow.position.set(0, 0.14, 0.68);
  group.add(prow);

  // 3. Deck cabin
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.55), deckMat);
  deck.position.set(0, 0.26, -0.1);
  group.add(deck);

  // 4. Mast
  const mastHeight = isWarship ? 0.95 : 0.72;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, mastHeight, 6), hullMat);
  mast.position.set(0, 0.24 + mastHeight / 2, 0.06);
  group.add(mast);

  // 5. Sail
  const sailMesh = new THREE.Mesh(new THREE.PlaneGeometry(isWarship ? 0.64 : 0.48, isWarship ? 0.52 : 0.4), sailMat);
  sailMesh.position.set(0, 0.34 + mastHeight * 0.5, 0.12);
  group.add(sailMesh);

  if (isWarship) {
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.04), trimMat);
    pennant.position.set(0.11, 0.24 + mastHeight + 0.04, 0.06);
    group.add(pennant);
  }

  return { group, sailMesh };
}

/**
 * Builds the 6-part playable explorer avatar for ground-level exploration.
 */
export function buildExplorerAvatar(castShadow: boolean): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  cloak: THREE.Mesh;
} {
  const group = new THREE.Group();

  const tunicMat = new THREE.MeshStandardMaterial({ color: 0x2a4f7a, roughness: 0.62, metalness: 0.1 });
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0xb83b3b, roughness: 0.72, metalness: 0.05 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c7a5, roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xebc265, roughness: 0.24, metalness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x38281e, roughness: 0.82 });

  // 1. Left & Right legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), bootMat);
  leftLeg.position.set(-0.12, 0.21, 0);
  leftLeg.castShadow = castShadow;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), bootMat);
  rightLeg.position.set(0.12, 0.21, 0);
  rightLeg.castShadow = castShadow;
  group.add(rightLeg);

  // 2. Torso tunic
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.26), tunicMat);
  torso.position.y = 0.68;
  torso.castShadow = castShadow;
  group.add(torso);

  // 3. Royal cloak
  const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.08), cloakMat);
  cloak.position.set(0, 0.64, -0.16);
  cloak.castShadow = castShadow;
  group.add(cloak);

  // 4. Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), skinMat);
  head.position.y = 1.1;
  head.castShadow = castShadow;
  group.add(head);

  // 5. Crown / circlet
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.1, 8), goldMat);
  crown.position.y = 1.28;
  group.add(crown);

  // 6. Lantern staff
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), bootMat);
  staff.position.set(0.3, 0.68, 0.1);
  group.add(staff);

  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe082, emissive: 0xffb347, emissiveIntensity: 1.2, roughness: 0.2 }),
  );
  orb.position.set(0.3, 1.28, 0.1);
  group.add(orb);

  return { group, leftLeg, rightLeg, cloak };
}
