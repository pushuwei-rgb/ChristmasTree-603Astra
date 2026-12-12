import * as T from 'three';
import { random, mesh, points } from './util.js';

// Procedural studio reflections include the cool sky, snowy ground and warm lights.
export function restoreReflections(scene,renderer) {
  const rnd=random(603), w=512,h=256;
  const data=new Float32Array(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const u=x/w, v=y/h;
    const value=v<.42?[.34,.43,.63]:v<.61?[.032,.052,.095]:[.15,.25,.46];
    if(v>.53&&v<.8&&u*6%1<.15) value.splice(0,3,2.65,2.55,2.34);
    if(v>.68&&v<.71) value.splice(0,3,2,2.1,2.25);
    data.set(value,(x+y*w)*4);
  }
  for(let i=0;i<85;i++){
    const x=Math.floor(rnd(3,w-4)),y=Math.floor(rnd(73,200));
    const power=rnd(3,24);
    for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++)
      if(j*j+k*k<=5)data.set([power,power*.64,power*.26,1],((y+j)*w+x+k)*4);
  }
  for(let i=0;i<data.length;i++)data[i]*=.51;
  const env=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  env.mapping=T.EquirectangularReflectionMapping;
  env.needsUpdate=true;
  const generator=new T.PMREMGenerator(renderer);
  scene.environment=generator.fromEquirectangular(env).texture;
  generator.dispose();
  env.dispose();
}

export function illuminate(scene,renderer) {
  restoreReflections(scene,renderer);
  scene.fog=new T.FogExp2(0x2d5182,.009);
  const key=new T.DirectionalLight(0xe0ecff,1.78);
  key.position.set(-6,9,5);
  const gold=new T.PointLight(0xffac4d,8,7,1.75);
  gold.position.set(0,1.94,0);
  const top=new T.PointLight(0xffbd54,3,3);
  top.position.y=8.18;
  const bounce=new T.PointLight(0xffdfa8,8,6.4,1.85);
  bounce.position.set(-1.14,2.18,4.32);
  scene.add(new T.HemisphereLight(0xb6d3ff,0x77759d,.66),key,gold,top,bounce);
  return {gold,top};
}

export function snowfield(scene,uniforms) {
  const g=new T.PlaneGeometry(174,174,188,188).rotateX(-Math.PI/2);
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),r=Math.hypot(x,z);
    const k=T.MathUtils.smoothstep(r,4,12)*(1-T.MathUtils.smoothstep(r,17,22));
    pos.setY(i,k*(.24+.21*Math.cos(.65*x+.31*z)+.24*Math.cos(.58*z-.2*x)));
  }
  g.computeVertexNormals();
  mesh(scene,g,new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 world, n;
      void main(){
        world=position;
        n=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 world, n;
      uniform float power;
      uniform int mode;
      float hash(vec2 p){
        vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=world.xz;
        float radius=length(p), depth=distance(world,cameraPosition);
        vec2 d=normalize(cameraPosition.xz);
        float grain=noise(p*75.);
        float drift=.5*noise(p*.65)+.32*noise(p*2.6)+.18*noise(p*11.);
        float shade=.92+dot(n,vec3(-.5,.1,.6))*.83+.31*(drift-.5)+.12*(grain-.5);
        vec3 color=mix(vec3(.18,.295,.54),vec3(.047,.11,.25),smoothstep(3.,23.,radius))*shade;
        vec3 tint=mode==2?vec3(.21,.64,1.):mode==1?vec3(.72,.26,.32):vec3(1.,.51,.105);
        float trail=abs(dot(p,vec2(-d.y,d.x)));
        float reflectivity=exp(-.28*trail*trail)*smoothstep(0.,3.,dot(d,p));
        color+=tint*(.52*exp(-radius*radius*.11)+.18*reflectivity*(.1+drift))*power;
        color*=.16+.84*smoothstep(.88,4.4,radius);
        color+=vec3(.3,.47,.68)*smoothstep(.935,.993,grain);
        color=mix(color,vec3(.065,.133,.283),smoothstep(20.,52.,depth));
        gl_FragColor=vec4(color,1.);
      }`
  }));
}

export function snowfall(scene,uniforms) {
  const rand=random(12391), centers=[], params=[], total=23500;
  for(let i=0;i<total;i++){
    centers.push(rand(-26,26),rand(0,17),rand(-26,26));
    params.push(rand(),rand(),rand(),rand());
  }
  const snow=points(scene,centers,params,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms,
    vertexShader:`
      uniform float snowTime, scale, size;
      attribute vec4 seed;
      varying float softness, intensity;
      void main(){
        float t=snowTime;
        vec3 p=position;
        p.y=mod(p.y-t*(.43+seed.w*.66),17.);
        p.x+=sin(seed.x*100.+t*.65)*.35+t*.18;
        p.x=mod(p.x+26.,52.)-26.;
        p.z+=cos(seed.y*61.+t*.46)*.55;
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        float z=-view.z;
        softness=1.-smoothstep(2.,11.,z);
        float diameter=(.022+.063*seed.z*seed.z)*size;
        gl_PointSize=clamp(diameter*scale/max(z,1.),1.,100.);
        intensity=(.31+.66*seed.y)*smoothstep(.03,.46,p.y)*smoothstep(.48,3.2,z);
        intensity*=1.-.83*smoothstep(18.,47.,z);
      }`,
    fragmentShader:`
      varying float softness,intensity;
      void main() {
        float r=length(gl_PointCoord*2.-1.);
        float k=mix(1.-smoothstep(.21,1.,r),exp(-4.*r*r)*.57,softness);
        gl_FragColor=vec4(.91,.97,1.15,intensity*k);
      }`
  }));
  snow.renderOrder=9;
  return snow;
}
