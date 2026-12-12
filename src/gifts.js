import * as THREE from 'three';

const V = THREE.Vector3;

// One atlas for the paper, metallic ink, satin and lining. G/B in the second
// texture store roughness and metalness, so the printed stars catch the light.
function wrapping() {
  const colors = ['#b00a21', '#006457', '#ffe4b9', '#102e5d', '#ce172e', '#dbab57',
    '#fdb94c', '#d10b28', '#edb657', '#58200b', '#fff0cf'];
  const textures = [false, true].map(surface => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const c = canvas.getContext('2d');
    colors.forEach((color, tile) => {
      c.save();
      c.translate((tile % 4) * 256, Math.floor(tile / 4) * 256);
      c.beginPath();
      c.rect(0, 0, 256, 256);
      c.clip();
      c.fillStyle = surface ? (tile >= 5 && tile <= 8 ? '#0055b3' : '#008520') : color;
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = c.strokeStyle = surface ? '#0043c8' : (tile === 2 ? '#b77835' : '#ffe29c');
      if (tile < 4) {
        for (let row = 0; row < 7; row++) {
          for (let col = 0; col < 6; col++) {
            const x = 11 + col * 46 + row % 2 * 23, y = 14 + row * 39;
            c.beginPath();
            if (tile === 1) {
              c.moveTo(x - 23, y - 39);
              c.lineTo(x, y);
              c.lineTo(x + 23, y - 39);
              c.stroke();
              c.fillRect(x - 2, y - 2, 4, 4);
            } else {
              const tips = tile === 3 ? 5 : 4;
              for (let j = 0; j < tips * 2; j++) {
                const a = j * Math.PI / tips;
                const r = j % 2 ? 2 : (tile === 0 ? 5 : 8);
                c.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r);
              }
              c.fill();
              c.fillRect(x + 18, y + 8, 3, 3);
            }
          }
        }
      }
      if (tile === 6 || tile === 7) {
        for (const x of [10, 240]) c.fillRect(x, 0, 6, 256);
        c.globalAlpha = 0.12;
        for (let i = 0; i < 256; i += 5) c.fillRect(i, 0, 1, 256);
      }
      if (tile === 10) {
        c.strokeStyle = surface ? '#0043c8' : '#b77d32';
        c.lineWidth = 5;
        c.strokeRect(20, 28, 178, 200);
        c.fillStyle = surface ? '#009310' : '#85232b';
        c.font = 'bold italic 94px Georgia, serif';
        c.textAlign = 'center';
        c.fillText('For You', 109, 156, 162);
      }
      c.restore();
    });
    const texture = new THREE.CanvasTexture(canvas);
    if (!surface) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
  return new THREE.MeshStandardMaterial({
    map: textures[0], metalnessMap: textures[1], roughnessMap: textures[1],
    metalness: 1, roughness: 1, side: THREE.DoubleSide, envMapIntensity: .65
  });
}

// Each independently animated part has just one indexed draw call.
function part(material) {
  const positions = [], normals = [], uv = [], indices = [];
  function append(geometry, tile, swap = false) {
    const { position: p, normal: n, uv: t } = geometry.attributes;
    const start = positions.length / 3;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      const u = swap ? t.getY(i) : t.getX(i), v = swap ? t.getX(i) : t.getY(i);
      if (tile === undefined) uv.push(u, v);
      else uv.push((tile % 4 + .03 + u * .94) / 4, 1 - (Math.floor(tile / 4) + .03 + v * .94) / 4);
    }
    for (const i of geometry.index.array) indices.push(start + i);
    geometry.dispose();
  }
  function block(x, y, z, w, h, d, tile, swap = false) {
    const g = new THREE.BoxGeometry(2, 2, 2, 3, 3, 3);
    const r = Math.min(.01, w * .33, h * .33, d * .33);
    const {position: p, normal: n, uv: t} = g.attributes;
    const extent = new V(w / 2 - r, h / 2 - r, d / 2 - r);
    const q = new V(), axis = new V();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      axis.set(Math.sign(q.x), Math.sign(q.y), Math.sign(q.z));
      q.addScaledVector(axis, -1/3).normalize();
      axis.multiply(extent).addScaledVector(q, r);
      // Project after rounding so the paper pattern keeps its scale across each face.
      const u = n.getX(i) ? -n.getX(i)*axis.z/d : (n.getZ(i) || 1)*axis.x/w;
      const v = n.getY(i) ? -n.getY(i)*axis.z/d : axis.y/h;
      t.setXY(i, u+.5, .5-v);
      n.setXYZ(i, q.x, q.y, q.z);
      p.setXYZ(i, x + axis.x, y + axis.y, z + axis.z);
    }
    append(g, tile, swap);
  }
  function mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    return new THREE.Mesh(g, material);
  }
  return { block, append, mesh };
}

function bow(lid, w, d, y, satin) {
  const unit = Math.min(w, d * 1.23);
  function strip(points, theta, width, twist, tail = false) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new V(...p)));
    const g = new THREE.PlaneGeometry(1, 1, 8, 24);
    const p = g.attributes.position;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, center = curve.getPoint(t), axis = curve.getTangent(t);
      const across = new V(0, 0, 1).applyAxisAngle(axis, twist * Math.cos(Math.PI * t));
      const up = new V().crossVectors(axis, across);
      for (let j = 0; j <= 8; j++) {
        const k = j / 4 - 1;
        const vertex = center.clone().addScaledVector(across, k * width * (.32 + .18 * Math.sin(Math.PI * t)));
        vertex.addScaledVector(up, width * (.08 * k * k + .025 * Math.cos(k * 5)));
        if (tail && i === 24) vertex.addScaledVector(axis, -.06 * (1 - Math.abs(k)));
        p.setXYZ(i * 9 + j, vertex.x, vertex.y, vertex.z);
      }
    }
    g.scale(unit, unit, unit).rotateY(theta).translate(0, y, 0);
    g.computeVertexNormals();
    lid.append(g, satin);
  }
  for (const a of [0, Math.PI]) {
    strip([[0,.06,0],[.22,.25,0],[.36,.22,0],[.39,.12,0],[.28,.04,0],[0,.04,0]],
      a - .14, .19, .95);
    strip([[0,.045,0],[.16,.18,0],[.28,.15,0],[.29,.07,0],[.18,.025,0],[0,.06,0]],
      a + .69, .15, -.84);
    const distance = (d / 2 + .045 + .035 * unit) / (Math.sin(1.02) * unit);
    strip([[0,.065,0],[.15,.09,0],[.29,.03,0],[distance-.04,.02,0],
      [distance+.02,-.03,0],[distance+.06,-.18,0],[distance+.10,-.27,0]], a - 1.02, .165, .34, true);
  }
  const knot = new THREE.SphereGeometry(1, 14, 10);
  knot.scale(.103 * unit, .082 * unit, .11 * unit).translate(0, y + .093 * unit, 0);
  lid.append(knot, satin);
}

// The tag, eyelet and cord travel with the lid in the same draw call.
function giftTag(lid, w, d, cap, side) {
  const edge = d / 2 + .05, turn = side > 0 ? 0 : Math.PI;
  const tag = new THREE.ShapeGeometry(new THREE.Shape([
    [-.5, -.5], [.29, -.5], [.5, -.16], [.5, .16], [.29, .5], [-.5, .5]
  ].map(([x, y]) => new THREE.Vector2(x, y))));
  const uv = tag.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + uv.getX(i), .5 - uv.getY(i));
  const eye = new V(-.135 * w, cap - .13 * w, edge);
  tag.scale(.29 * w, .155 * w, 1).translate(-.106 * w, 0, 0).rotateZ(.32);
  lid.append(tag.translate(eye.x, eye.y, eye.z).rotateY(turn), 10);
  const ring = new THREE.TorusGeometry(.013 * w, .004, 4, 12);
  lid.append(ring.translate(eye.x, eye.y, edge + .003).rotateY(turn), 8);
  const cord = new THREE.CatmullRomCurve3([
    new V(0, cap + .04, 0), new V(-.09 * w, cap + .027, edge * .8),
    new V(eye.x, cap + .018, edge), eye
  ]);
  lid.append(new THREE.TubeGeometry(cord, 12, .005, 4).rotateY(turn), 8);
}

function texture(shadow) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (shadow) {
    ctx.filter = 'blur(9px)';
    ctx.fillStyle = '#10132c';
    ctx.fillRect(18, 18, 92, 92);
  } else {
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, '#ffffdf');
    glow.addColorStop(.25, '#ffac47cc');
    glow.addColorStop(1, '#ff7e0300');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

function reveal(box, w, h, d, glowMap) {
  const magic = new THREE.Group();
  box.add(magic);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  glow.position.y = h;
  glow.scale.set(w * 1.65, w * 1.25, 1);
  const light = new THREE.Mesh(new THREE.PlaneGeometry(w - .05, d - .05),
    new THREE.MeshBasicMaterial({color: new THREE.Color(5, 2.3, .48)}));
  light.rotation.x = -Math.PI / 2;
  light.position.y = h - .022;
  const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    size: .085, color: new THREE.Color(6, 4, 1.8), map: glowMap, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  const points = new THREE.BufferAttribute(new Float32Array(36 * 3), 3);
  stars.geometry.setAttribute('position', points);
  stars.frustumCulled = false;
  magic.add(glow, light, stars);
  magic.visible = false;
  for (const object of magic.children) object.raycast = () => {};
  return (amount, time) => {
    magic.visible = amount > .01;
    if (!magic.visible) return;
    glow.material.opacity = amount * (.82 + .16 * Math.cos(time * 6));
    stars.material.opacity = amount;
    for (let i = 0; i < points.count; i++) {
      const t = (i * .617 + time * (.42 + .04 * (i % 8))) % 1;
      const a = i * 16.3 + t * 1.3;
      const radius = w * (.26 + t * .56) * (.65 + .1 * (i % 5));
      points.setXYZ(i, radius * Math.cos(a), h + t * (1.35 - t * .53), radius * Math.sin(a) + d * .26);
    }
    points.needsUpdate = true;
  };
}

export function addGifts(scene) {
  const paper = wrapping(), glowMap = texture(false);
  const shadows = part(new THREE.MeshBasicMaterial({
    map: texture(true), transparent: true, opacity: .88, depthWrite: false
  }));
  const layout = [
    // x, z, width, height, depth, angle, paper, ribbon
    [-2.52,1.18,1.04,.99,.9,-.27,0,6],
    [-1.49,1.61,.73,.81,.68,.07,1,6],
    [-2.10,2.49,.74,.51,.67,.18,2,7],
    [-1.01,2.49,.86,.55,.68,-.16,3,6],
    [.55,2.26,.59,.48,.54,.22,5,7],
    [1.46,1.56,1.02,.83,.9,-.17,0,6],
    [2.62,1.47,.78,1,.73,.21,2,7],
    [1.93,2.58,.78,.56,.66,-.21,1,6],
    [2.96,.39,.59,.57,.56,-.15,4,6],
    [2.26,-1.27,.94,.86,.81,.28,3,6],
    [1.14,-2,.91,.72,.8,-.19,0,6],
    [.12,-2.24,.71,.52,.61,.14,2,7],
    [-1.61,-1.89,1.02,.84,.89,-.25,1,6],
    [-2.49,-1.12,.63,.48,.65,.24,5,7],
    [-2.54,-.17,.78,.8,.72,.07,0,6]
  ];
  const presents = new Map();
  for (const [x,z,w,h,d,angle,pattern,satin] of layout) {
    const box = new THREE.Group();
    box.position.set(x, 0, z);
    box.rotation.y = angle;
    const base = part(paper), lid = part(paper);
    const band = w * .155, rim = .025, cap = h * .185;
    for (const side of [-1, 1]) {
      base.block(0, h/2, side * (d-rim)/2, w, h, rim, pattern);
      base.block(side * (w-rim)/2, h/2, 0, rim, h, d-2*rim, pattern);
      base.block(0, h/2, side * d/2, band, h, .016, satin);
      base.block(side * w/2, h/2, 0, .016, h, band, satin);
    }
    base.block(0, .016, 0, w, .03, d, 9);
    lid.block(0, cap/2, 0, w + .046, cap, d + .046, pattern);
    lid.block(0, .012, 0, w + .05, .014, d + .05, 8);
    lid.block(0, cap/2, 0, band, cap + .017, d + .065, satin);
    lid.block(0, cap/2, 0, w + .065, cap + .021, band, satin, true);
    bow(lid, w, d, cap + .01, satin);
    if (w >= .8) giftTag(lid, w, d, cap, Math.sign(z));
    const top = lid.mesh();
    top.position.y = h;
    box.add(base.mesh(), top);
    scene.add(box);
    const shade = new THREE.PlaneGeometry(w * 1.8, d * 1.8);
    shade.rotateX(-Math.PI/2).rotateY(angle).translate(x+.065, .012, z+.04);
    shadows.append(shade);
    const label = ['绯红星愿','冬青礼盒','奶油雪花','星夜礼盒','莓果礼盒','鎏金礼盒'][pattern];
    box.userData = { label, opened: false };
    const sparkle = reveal(box, w, h, d, glowMap);
    presents.set(box, { top, h, w, label, sparkle, progress: 0 });
  }
  scene.add(shadows.mesh());

  const targets = [...presents.keys()];
  function open(box) {
    const state = box.userData;
    state.opened = !state.opened;
    state.label = state.opened ? ['愿你岁岁平安','愿你美梦成真','愿你常有惊喜','愿你喜乐常伴'][targets.indexOf(box) % 4]
      : presents.get(box).label;
  }
  function update(dt, time) {
    for (const [box, gift] of presents) {
      const { top, h, w, sparkle } = gift;
      const show = box.userData.opened;
      if (!show && !gift.progress) continue;
      gift.progress = THREE.MathUtils.clamp(gift.progress + dt * (show ? 1.55 : -2), 0, 1);
      const t = gift.progress;
      const a = t*t*(3-2*t), lift = a + .29 * Math.sin(Math.PI * t);
      top.position.set(w * a * .15, h + w * (lift * .56 + .04 * a * Math.sin(time * 2)), -w * .28 * a);
      top.rotation.set(-.44 * a, .18 * a, -.19 * a);
      sparkle(a, time);
    }
  }
  function reset() {
    for (const box of targets) {
      if (box.userData.opened) open(box);
    }
    update(1, 0);
  }
  return { targets, open, update, reset };
}
