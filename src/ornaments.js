import * as THREE from 'three';

const TAU = 2 * Math.PI;
const enamel = { red: 0xeb0928, blue: 0x195cdb, silver: 0xe5edf6, gold: 0xffb332 };

// A gilded border on the equator. The sphere UV seam falls between two motifs.
function goldLeaf() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  c.fillStyle = c.strokeStyle = 'white';
  c.translate(0, 256);
  for (const sign of [-1, 1]) {
    c.fillRect(0, sign * 47 - 4, 1024, 8);
    c.fillRect(0, sign * 61 - 1.5, 1024, 3);
  }
  c.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    c.save();
    c.translate((i + 0.5) * 1024 / 12, 0);
    c.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8;
      c.lineTo(Math.sin(a) * (j % 2 ? 10 : 24), Math.cos(a) * (j % 2 ? 10 : 33));
    }
    c.fill();
    c.beginPath();
    c.arc(1024 / 24, 0, 6, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(-31, 0);
    c.lineTo(0, 42);
    c.lineTo(31, 0);
    c.lineTo(0, -42);
    c.closePath();
    c.stroke();
    c.restore();
  }
  return new THREE.CanvasTexture(canvas);
}

// Folded sheet metal, alternating raised ridges and inset valleys.
function starGeometry() {
  const vertices = [];
  const point = (i, side) => {
    const a = i * TAU / 10, r = i % 2 ? 0.45 : 1;
    return [Math.sin(a) * r, Math.cos(a) * r, side * 0.036];
  };
  for (let i = 0; i < 10; i++) {
    const a = point(i, 1), b = point(i + 1, 1);
    const c = point(i, -1), d = point(i + 1, -1);
    vertices.push(0, 0, 0.34, ...b, ...a, 0, 0, -0.34, ...c, ...d);
    vertices.push(...a, ...b, ...c, ...c, ...b, ...d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Twist eight pressed ribs from pole to pole, with the stripe following each ridge.
function stripedBauble() {
  const geometry = new THREE.SphereGeometry(1, 48, 16);
  const p = geometry.attributes.position, colors = [];
  const band = [0x9e061c, 0xde0422, 0xde0422, 0xffba52, 0xfffae1, 0xd69b3a].map(c => new THREE.Color(c));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const stripe = i % 49 % 6, turn = .65 * y;
    const r = 1 - .025 * (1 - y*y) * (1 - Math.cos((stripe - 4) * TAU / 6));
    p.setXYZ(i, r * (x * Math.cos(turn) - z * Math.sin(turn)), y,
      r * (z * Math.cos(turn) + x * Math.sin(turn)));
    colors.push(...band[stripe].toArray());
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function flakeGeometry() {
  const edge = [[0.13, 0.225], [0.051, 0.266], [0.056, 0.34], [0.235, 0.50],
    [0.19, 0.55], [0.052, 0.449], [0.05, 0.63], [0.216, 0.76],
    [0.174, 0.82], [0.048, 0.735], [0.046, 0.856], [0.08, 0.891]];
  const arm = [...edge, [0, 1], ...edge.slice(1).reverse().map(([x, y]) => [-x, y])];
  const points = [];
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    for (const [x, y] of arm) {
      points.push(new THREE.Vector2(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)));
    }
  }
  const shape = new THREE.Shape(points);
  // Use distinct vertices at the seam so the bevel has no zero-area faces.
  const hole = Array.from({length: 12}, (_, i) =>
    new THREE.Vector2(0.14 * Math.cos(i * TAU / 12), 0.14 * Math.sin(i * TAU / 12)));
  shape.holes.push(new THREE.Path(hole));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 1
  }).translate(0, 0, -0.035);
  // Keep the centre cool and let the bevels and tips catch more light.
  const { position, normal } = geometry.attributes;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i));
    const t = Math.min(1, r + 0.5 * (1 - Math.abs(normal.getZ(i))));
    colors.push(0.16 + 0.74 * t, 0.41 + 0.57 * t, 0.72 + 0.28 * t);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function lathe(profile, segments) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

export function addOrnaments(parent, sites) {
  const metal = (color, roughness) => new THREE.MeshStandardMaterial({ color, metalness: 0.82, roughness });
  const gilt = metal(0xffc357, 0.22);
  const glass = new THREE.MeshPhysicalMaterial({
    metalness: 0.58, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.105
  });
  const trim = metal(0xffd36c, 0.33);
  trim.map = goldLeaf();
  trim.alphaTest = 0.43;
  const brass = metal(0xffb237, 0.25);
  brass.side = THREE.DoubleSide;

  // Store all repeated parts in the tree's local coordinates, one draw per batch.
  const root = new THREE.Object3D(), part = new THREE.Object3D();
  const batches = [];
  let owner;
  function batch(geometry, material) {
    const entries = [];
    batches.push({ geometry, material, entries });
    return (y = 0, sx = 1, sy = sx, sz = sx, x = 0, roll = 0, color) => {
      part.position.set(x, y, 0);
      part.scale.set(sx, sy, sz);
      part.rotation.z = roll;
      part.updateMatrix();
      entries.push({ matrix: root.matrix.clone().multiply(part.matrix), color, owner });
    };
  }

  const sphere = new THREE.SphereGeometry(1, 28, 18);
  const bauble = batch(sphere, glass);
  const stripedGlass = glass.clone();
  stripedGlass.vertexColors = true;
  const striped = batch(stripedBauble(), stripedGlass);
  const border = batch(sphere, trim);
  const crown = batch(lathe([[0.18, 0.957], [0.21, 1], [0.17, 1.03],
    [0.17, 1.12], [0.145, 1.155], [0, 1.155]], 16), gilt);
  const ring = batch(new THREE.TorusGeometry(1, 0.155, 5, 14), gilt);
  const cord = batch(new THREE.CylinderGeometry(0.01, 0.01, 1, 5, 1, true), gilt);
  const star = batch(starGeometry(), gilt);
  const crystal = flakeGeometry();
  const snow = batch(crystal, new THREE.MeshStandardMaterial({
    vertexColors: true, emissive: 0x203b50, metalness: 0.2, roughness: 0.53, envMapIntensity: 0.45
  }));
  const bell = batch(lathe([[0.72, -0.59], [0.83, -0.665], [0.89, -0.61], [0.89, -0.55],
    [0.77, -0.44], [0.72, -0.34], [0.75, -0.3], [0.71, -0.255], [0.65, -0.13],
    [0.57, 0.345], [0.52, 0.49], [0.43, 0.61], [0.25, 0.717], [0.15, 0.75],
    [0.15, 0.83], [0, 0.83]], 26), brass);
  const clapper = batch(new THREE.SphereGeometry(0.22, 14, 10), gilt);
  const box = new THREE.BoxGeometry();
  const wrapping = batch(box, new THREE.MeshStandardMaterial({ color: 0xc9072b, roughness: 0.48 }));
  const ribbon = batch(box, gilt);

  sites.forEach(({ x, y, z, r, angle, kind }, i) => {
    owner = sites[i];
    const tilt = 0.15 * Math.sin(i * 5.1);
    root.position.set(x, y, z);
    root.rotation.set(0, angle + 0.26 * Math.sin(i * 2.4), tilt, 'YXZ');
    root.scale.setScalar(r);
    root.updateMatrix();
    let top = 1;
    if (kind in enamel) {
      owner.striped = kind === 'red' && i % 5 === 0;
      if (owner.striped) striped();
      else {
        bauble(0, 1, 1, 1, 0, 0, enamel[kind]);
        if (i % 7 < 3 && kind !== 'gold') border(0, 1.006);
      }
      crown();
      top = 1.14;
    } else if (kind === 'bell') {
      bell();
      clapper(-0.67);
      top = 0.81;
    } else if (kind === 'star') {
      star();
    } else if (kind === 'flake') {
      snow();
    } else if (kind === 'parcel') {
      wrapping(0.035, 1.27, 1.12, 1.27);
      wrapping(0.49, 1.34, 0.28, 1.34);
      ribbon(0.055, 0.23, 1.17, 1.35);
      ribbon(0.055, 1.35, 1.18, 0.23);
      for (const side of [-1, 1]) ring(0.814, 0.316, 0.12, 0.87, side * 0.263, side * 0.42);
      top = 0.69;
    }
    ring(top + 0.103, 0.113);
    const length = 1.69 - (top + 0.19);
    cord(1.69 - length/2, 1, length, 1);
  });

  for (const { geometry, material, entries } of batches) {
    if (!entries.length) continue;
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    mesh.userData.sites = entries.map(entry => entry.owner);
    entries.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      if (color !== undefined) mesh.setColorAt(i, new THREE.Color(color));
    });
    if (geometry === crystal) {
      const tint = new THREE.Color();
      mesh.userData.sites.forEach((site, i) => {
        site.glow = strength => {
          mesh.setColorAt(i, tint.setRGB(1 + strength * 0.45, 1 + strength, 1 + strength * 1.25));
          mesh.instanceColor.needsUpdate = true;
        };
        site.glow(0);
      });
    }
    parent.add(mesh);
  }
}
