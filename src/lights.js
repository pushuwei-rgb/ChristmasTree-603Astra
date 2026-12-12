import * as T from 'three';
import { point, radiusAt, random, mesh, points, tau } from './util.js';

export const paletteGLSL = `
vec3 lamp(float index) {
  if(mode==1) return index < .5 ? vec3(1.,.035,.04) :
     index < 1.5 ? vec3(.055,.29,1.) : vec3(.13,1.,.35);
  if(mode==2) return mix(vec3(.08,.56,1.),vec3(.69,.89,1.),index*.45);
  return mix(vec3(1.,.29,.045),vec3(1.,.70,.24),index*.46);
}`;

// Cache the spatial contribution of the three circuits, independent of their palette.
function irradiance(lamps) {
  const n=48, h=60, data=new Uint8Array(n*h*n*4);
  for(const {p,c} of lamps) {
    const x=(p.x/6.6+.5)*n-.5, y=p.y/8.2*h-.5, z=(p.z/6.6+.5)*n-.5;
    for(let k=Math.floor(z)-3;k<=z+4;k++)
      for(let j=Math.floor(y)-3;j<=y+4;j++)
        for(let i=Math.floor(x)-3;i<=x+4;i++){
          const d=(i-x)**2+(j-y)**2+(k-z)**2;
          if(d>14 || i<0 || j<0 || k<0 || i>=n || j>=h || k>=n) continue;
          const index=4*(i+n*(j+h*k))+c;
          data[index]=Math.min(255, data[index]+205/(1+d*2.4)-5);
        }
  }
  const tex=new T.Data3DTexture(data,n,h,n);
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

export function lightStrings(parent, uniforms) {
  const rand=random(2503), lamps=[], beads=[], strand=[];
  const turns=9.35;
  for(let i=0;i<=1400;i++) {
    const u=i/1400, angle=tau*turns*u+.24;
    const y=1.28+6.23*u+(.13-.07*u)*Math.sin(5*angle+.15*angle)+.042*Math.sin(3*angle);
    const p=point(radiusAt(y)+.095+.06*Math.sin(7*angle),y,angle);
    strand.push(p);
    if(!lamps.length || lamps.at(-1).p.distanceTo(p)>.156)
      lamps.push({p,c:lamps.length%3,phase:u, size:rand(.34,.50)});
    if(!beads.length || beads.at(-1).distanceTo(p)>.077) beads.push(p);
  }
  const wire=new T.TubeGeometry(new T.CatmullRomCurve3(strand),1350,.009,4);
  mesh(parent,wire,new T.MeshStandardMaterial({color:0xa76b26,metalness:.62,roughness:.33}));
  const links=new T.InstancedMesh(new T.SphereGeometry(.019,7,5),
    new T.MeshStandardMaterial({color:0xffb54e,metalness:.76,roughness:.27}),beads.length);
  beads.forEach((p,i)=>links.setMatrixAt(i,new T.Matrix4().setPosition(p)));
  parent.add(links);
  for(let i=0;i<375;i++){
    const y=rand(1.01,7.57);
    lamps.push({p:point(radiusAt(y)+rand(-.22,.20),y,rand(0,tau)),
      c:i%3,phase:y/7.8,size:rand(.18,.43)});
  }
  const positions=[], params=[];
  for(const {p,c,phase,size} of lamps){
    positions.push(...p.toArray());
    params.push(c,phase,size,rand(0,100));
  }
  const lights=points(parent,positions,params,new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 seed;
      uniform float time, scale, power;
      uniform int mode, rhythm;
      varying vec3 vColor;
      varying float star;
      ${paletteGLSL}
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(seed.z*scale/-p.z,1.,240.);
        float f=1.;
        if(rhythm==1) f=.62+.38*sin(time*1.72);
        if(rhythm==2) f=.75+.39*sin(time*(1.66+fract(seed.w)*2.9)+seed.w)+.18*cos(seed.w*.79+time);
        if(rhythm==3) f=.17+1.28*pow(.5+.5*cos(time*3.7-seed.y*34.),3.);
        vec3 col=lamp(seed.x);
        if(mode==1 && rhythm!=0) col=mix(col,lamp(mod(seed.x+1.,3.)),.48+.48*sin(time*.84+seed.w));
        vColor=col*max(.09,f)*power;
        star=pow(fract(seed.w*.583),5.)*max(f-.44,0.);
      }`,
    fragmentShader:`
      varying vec3 vColor;
      varying float star;
      void main(){
        vec2 p=abs(gl_PointCoord*2.-1.);
        float r=length(p);
        float core=1.-smoothstep(.053,.14,r);
        float rays=exp(-min(p.x,p.y)*64.)*max(0.,1.-r);
        float light=4.1*core+1.3*exp(-r*8.)+.29*exp(-r*3.6)+2.1*star*rays;
        gl_FragColor=vec4(vColor*light*smoothstep(0.,.25,1.-r),1.);
      }`
  }));
  lights.renderOrder=3;
  return { lights, field:irradiance(lamps), lamps };
}

export function topper(scene,uniforms) {
  const star=new T.Group();
  scene.add(star);
  star.position.y=8.05;
  const rim=[], triangles=[], colors=[];
  for(let i=0;i<10;i++){
    const a=i*tau/10, r=i%2?.262:.61;
    rim.push(new T.Vector3(r*Math.sin(a),r*Math.cos(a),0));
  }
  for(const side of [-1,1]) for(let i=0;i<10;i++){
    const a=rim[i], b=rim[(i+1)%10];
    const tone=(i%2===0 ? .98 : .43)+Math.sin(i*.93)*.14;
    triangles.push(0,0,.193*side,...a.toArray(),...b.toArray());
    for(const s of [.79,1,1]) colors.push(tone*s,tone*tone*.67*s,.049*tone);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(triangles,3));
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  shape.computeVertexNormals();
  const finish=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    metalness:.77,roughness:.21,emissive:0xff971c});
  mesh(star,shape,finish);
  const border=new T.MeshBasicMaterial({color:new T.Color(4,2,.44)});
  for(const s of [1,.87]){
    const path=new T.CurvePath();
    const v=rim.map(p=>p.clone().multiplyScalar(s).setZ(.194*(1-s)));
    v.forEach((p,i)=>path.add(new T.LineCurve3(p,v[(i+1)%10])));
    mesh(star,new T.TubeGeometry(path,100,s===1?.013:.006,5,true),border);
  }
  mesh(star,new T.CylinderGeometry(.025,.057,.39,12),finish,-.37);
  const position=[], params=[], rand=random(401);
  for(let i=0;i<156;i++){
    const p=point(rand(.22,1.42),rand(-.8,.85),i*2.4);
    position.push(...p.toArray());
    params.push(rand(),rand(),rand(),rand());
  }
  const burst={value:4};
  const sparks=points(star,position,params,new T.ShaderMaterial({
    uniforms:{...uniforms,burst},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      uniform float burst, scale;
      attribute vec4 seed;
      varying float intensity;
      void main(){
        float t=burst*(.64+.46*seed.y);
        vec3 p=position*(1.-exp(-3.*t))*1.65;
        p.y+=t*(1.2-t*1.75);
        intensity=(1.-smoothstep(.35,1.6,t))*(.55+.45*sin(t*12.+seed.x*31.));
        vec4 pos=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*pos;
        gl_PointSize=(.08+.18*seed.z)*scale/-pos.z;
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        vec2 p=abs(gl_PointCoord*2.-1.);
        float k=exp(-length(p)*5.)+exp(-min(p.x,p.y)*36.)*max(0.,1.-length(p));
        gl_FragColor=vec4(intensity*vec3(6.,3.4,.77)*k,1.);
      }`
  }));
  const flare=points(star,[0,0,-.12],[0,0,0,0],new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float scale;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=min(900.,scale*3.6/-p.z);
      }`,
    fragmentShader:`
      uniform float pulse;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=length(p);
        float ray=pow(abs(cos(5.*atan(p.x,p.y))),22.);
        float k=(1.05+.38*ray)*exp(-r*5.6)*smoothstep(0.,.35,1.-r);
        gl_FragColor=vec4(vec3(1.,.46,.074)*k*pulse,1.);
      }`
  }));
  flare.renderOrder=1;
  return {star, trigger:()=>burst.value=0, reset:()=>burst.value=4,
    update(dt,camera){
      const t=uniforms.time.value;
      burst.value+=dt;
      sparks.visible=burst.value<2.55;
      star.rotation.y=Math.atan2(camera.position.x,camera.position.z)+.14*Math.sin(t*.7);
      const pulse=.99+.16*Math.sin(2*t)+3.2*Math.exp(-burst.value*2.8);
      uniforms.pulse.value=pulse;
      finish.emissiveIntensity=pulse*.50;
      border.color.setRGB(4*pulse,2*pulse,.48*pulse);
    }};
}
