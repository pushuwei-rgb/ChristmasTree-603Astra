import * as T from 'three';
import { random, point, radiusAt, mesh, tau } from './util.js';
import { paletteGLSL } from './lights.js';

const up = new T.Vector3(0,1,0);

// A twig is a ring of slightly flattened, tapered needles around a woody stem.
// Interleave the needles along its length so a shorter draw range still covers it.
function twigGeometry(rand) {
  const vertices = [], tones = [];
  function triangle(a,b,c,shade) {
    vertices.push(...a,...b,...c);
    tones.push(shade*.56,shade*.72,shade*1.32);
  }
  for(let i=0;i<5;i++) {
    const a=point(.014,0,tau*i/5), b=point(.014,0,tau*(i+1)/5);
    triangle([a.x,a.z,0],[b.x,b.z,0],[0,0,1],.38);
  }
  for(let i=0;i<96;i++) {
    const t=(i*.618034)%1, a=i*2.57+rand(-.48,.48);
    const nx=Math.cos(a), ny=Math.sin(a);
    const w=rand(.012,.025), h=rand(.17,.34)*(1-.45*t*t);
    const z=t*.93, dz=rand(.10,.26)+.07*t;
    const tip=[nx*h,ny*h*.8+.044,z+dz];
    const shade=rand(.62,1.22)*(.88+.19*ny+.22*t);
    triangle([ny*w,-nx*w,z],[-ny*w,nx*w,z+.04],tip,shade);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('tone', new T.Float32BufferAttribute(tones,1));
  return g;
}

function addTrunk(parent,rand) {
  const bark=new T.CylinderGeometry(.045,.245,7.4,32,22);
  const pos=bark.attributes.position, colors=[];
  for(let i=0;i<pos.count;i++){
    const k=rand(.92,1.05);
    pos.setXYZ(i,pos.getX(i)*k,pos.getY(i),pos.getZ(i)*k);
    const c=new T.Color(0x69402a).multiplyScalar(k*rand(.6,1.12));
    colors.push(...c.toArray());
  }
  bark.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh(parent,bark,new T.MeshStandardMaterial({vertexColors:true,flatShading:true}),3.7);
  const brass=new T.MeshStandardMaterial({color:0xda9943,metalness:.8,roughness:.24});
  const stand=new T.MeshStandardMaterial({color:0x922031,roughness:.35,metalness:.32});
  mesh(parent,new T.CylinderGeometry(.62,.46,.57,48),stand,.30);
  for(const [y,r] of [[.07,.498],[.18,.53],[.51,.624],[.585,.64]])
    mesh(parent,new T.CylinderGeometry(r,r-.01,.046,48),brass,y);
}

export function addFir(parent,uniforms,lightField,sites) {
  const rand=random(603);
  addTrunk(parent,rand);
  const sprays=[], wood=[];
  const obj=new T.Object3D();
  function branch(a,b,width) {
    obj.position.lerpVectors(a,b,.5);
    obj.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
    obj.scale.set(width,a.distanceTo(b)+.01,width);
    obj.updateMatrix();
    wood.push(obj.matrix.clone());
  }
  function sprig(pos,angle,lift,length,width=1) {
    obj.position.copy(pos);
    obj.rotation.set(-lift,angle,rand(0,tau),'YXZ');
    obj.scale.set(length*width,length*width,length);
    obj.updateMatrix();
    sprays.push({matrix:obj.matrix.clone(), s:rand(.65,1.2), frost:Math.pow(rand(),5)});
  }

  // Each whorl has its own phase. Lateral shoots fan out from bowed primary limbs.
  for(let tier=0;tier<23;tier++) {
    const t=tier/23, base=1.57+6.07*t;
    const count=Math.round(16-9*t), phase=rand(0,tau);
    for(let b=0;b<count;b++) {
      const az=phase+tau*(b+rand(-.27,.27))/count;
      const y0=base+rand(-.13,.13), sag=(1-t)*rand(.38,.77)-.02;
      const len=Math.max(.11,radiusAt(y0-sag)*rand(.85,1.075)-.16);
      const bend=rand(-.16,.16);
      const at=u=>point(len*u,y0-sag*Math.sin(u*1.93)+.105*u**6,az+bend*u);
      let previous=at(0);
      for(let j=1;j<=5;j++){
        const p=at(j/5);
        branch(previous,p,.009+(.052-j*.009)*(1-t));
        previous=p;
      }
      const n=Math.ceil(4+len*4.2), scale=.27+.16*(1-t);
      for(let j=0;j<n;j++) {
        const u=(j+rand(.13,.82))/n;
        const p=at(u), axis=az+bend*u;
        const elevation=rand(-.21,.32)+.48*u**4;
        sprig(p,axis+rand(-.28,.28),elevation,scale*rand(.78,1.23));
        for(const side of [-1,1]) {
          const a=axis+side*rand(.62,1.29);
          const reach=scale*rand(.75,1.27)*(1.15-.4*u**3);
          const tilt=rand(-.53,.33)+.17*u;
          sprig(p,a,tilt,reach,1.13);
          const q=p.clone().add(point(reach*.56,reach*.55*tilt,a));
          sprig(q,a+side*rand(-.81,.65),tilt+rand(.04,.69),reach*rand(.58,.91),1.23);
          if(u<.84) sprig(q,a-side*rand(.34,1.1),rand(-.44,.38),reach*.83,1.13);
        }
      }
      sprig(previous,az+bend,rand(.17,.69),scale*.66);
    }
  }
  for(let i=0;i<54;i++)
    sprig(new T.Vector3(0,rand(7.06,7.47),0),i*2.4,rand(.35,1.5),rand(.17,.36));

  // Extend a small shoot from the canopy through each suspension point.
  for(const {position,r,angle} of sites) {
    const hook=position.clone().addScaledVector(up,r*1.68);
    const root=hook.clone().add(point(-.43,.038,angle));
    branch(root,hook,.009);
    sprig(root,angle,-.075,.43,.89);
    sprig(root.lerp(hook,.55),angle+rand(-.66,.66),rand(.08,.46),.24);
  }
  const branches=new T.InstancedMesh(new T.CylinderGeometry(.63,1,1,5),new T.MeshLambertMaterial({color:0x493428}),wood.length);
  wood.forEach((m,i)=>branches.setMatrixAt(i,m));
  parent.add(branches);
  const geometry=twigGeometry(rand);
  const material=new T.ShaderMaterial({
    uniforms:{...uniforms, lightField:{value:lightField}}, side:T.DoubleSide,
    vertexShader:`
      attribute float tone;
      varying vec3 vColor;
      uniform highp sampler3D lightField;
      uniform float power;
      uniform int mode;
      uniform float pulse;
      ${paletteGLSL}
      void main() {
        vec3 p = (instanceMatrix*vec4(position,1.)).xyz;
        float surface = length(p.xz) - 2.5*pow(max(.008,(7.72-p.y)/6.62),.9);
        float ao = .15+.85*smoothstep(-.83,.22,surface);
        vec3 n=normalize(mat3(instanceMatrix)*vec3(position.xy, .11));
        float key=max(0.,dot(n,normalize(vec3(-.58,.77,.5))));
        float sky = .45+.55*n.y;
        float rim = max(0.,dot(n,normalize(vec3(.55,.75,-.67))));
        vec3 pine=mix(vec3(.008,.069,.039),vec3(.028,.167,.09),instanceColor.r);
        vec3 color=pine*(vec3(.29,.47,.76)+vec3(.78,1.,1.3)*key+rim*.59);
        color += vec3(.13,.21,.29)*sky*sky*(instanceColor.g*.75+rim*.22);
        vec3 field=texture(lightField, (p+vec3(3.3,0.,3.3))/vec3(6.6,8.2,6.6)).rgb;
        vec3 glow=field.r*lamp(0.)+field.g*lamp(1.)+field.b*lamp(2.);
        color += glow*vec3(.46,.49,.29)*power*(.54+.48*sky);
        color += vec3(.47,.23,.055)*smoothstep(7.04,7.88,p.y)*pulse;
        vColor = tone * instanceColor.b * color * ao;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`varying vec3 vColor; void main(){gl_FragColor=vec4(vColor,1.);}`
  });
  // Classify each twig once by its tip. Keep the outer silhouette dense at any angle.
  const layers=[[],[],[]], tip=new T.Vector3();
  for(const shoot of sprays){
    tip.set(0,0,1.2).applyMatrix4(shoot.matrix);
    const depth=radiusAt(tip.y)-Math.hypot(tip.x,tip.z);
    shoot.color=new T.Color(rand(),shoot.frost,shoot.s);
    layers[depth<.25?0:depth<.65?1:2].push(shoot);
  }
  const foliage=layers.map((layer,i)=>{
    const leaves=new T.InstancedMesh(i?geometry.clone():geometry,material,layer.length);
    layer.forEach(({matrix,color},j)=>{
      leaves.setMatrixAt(j,matrix);
      leaves.setColorAt(j,color);
    });
    // Write depth before shading the interior and the valley behind the tree.
    leaves.renderOrder=i-3;
    parent.add(leaves);
    return leaves;
  });
  return (quality,distance)=>{
    // The interleaved ordering keeps the entire twig covered at each distance.
    const fraction=1-.5*T.MathUtils.smoothstep(distance,10,21);
    const needles=Math.round([46,72,96][quality]*fraction);
    foliage[0].geometry.setDrawRange(0,(5+needles)*3);
    foliage[1].geometry.setDrawRange(0,(5+Math.min(needles,44))*3);
    foliage[2].geometry.setDrawRange(0,(5+Math.min(needles,17))*3);
  };
}
