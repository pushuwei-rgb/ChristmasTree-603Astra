import * as T from 'three';

export const tau = Math.PI * 2;
export const point = (radius, y, a) => new T.Vector3(radius * Math.sin(a), y, radius * Math.cos(a));
export const radiusAt = y => 2.5 * Math.pow(Math.max(.008, (7.72-y)/6.62), .9);

export function random(seed) {
  return (a=0, b=1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return a + (b-a) * seed / 4294967296;
  };
}

export function mesh(parent, geometry, material, y=0) {
  const m = new T.Mesh(geometry, material);
  parent.add(m);
  m.position.y = y;
  return m;
}

export function points(parent, positions, params, material) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(params,4));
  const obj = new T.Points(geometry,material);
  obj.frustumCulled = false;
  parent.add(obj);
  return obj;
}
