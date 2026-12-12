import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addLandscape } from './landscape.js';
import { addGifts } from './gifts.js';
import { addOrnaments } from './ornaments.js';
import { addFir } from './fir.js';
import { lightStrings,topper } from './lights.js';
import { createPost } from './post.js';
import { illuminate,restoreReflections,snowfield,snowfall } from './winter.js';
import { point,random,radiusAt,tau } from './util.js';
import { bindPanel } from './panel.js';
import { picking } from './picking.js';

function placeOrnaments(lamps) {
  const rand=random(1643), sites=[];
  const kinds=['red','gold','blue','red','silver','gold','bell','red','star','blue','gold','flake','red','parcel','gold','silver','flake','red'];
  for(let i=0;i<190;i++){
    for(let attempt=0;attempt<100;attempt++){
      const y=7.41-Math.sqrt(rand(.003,1))*6.38;
      const angle=rand(0,tau), kind=kinds[i%kinds.length];
      const r=rand(.099,.188)*(1.07-y*.039);
      const p=point(radiusAt(y)+rand(.11,.23),y,angle);
      if(lamps.some(l=>l.p.distanceToSquared(p)<(r+.035)**2))continue;
      if(sites.some(s=>s.position.distanceToSquared(p)<(s.r+r+.123)**2))continue;
      sites.push({...p,position:p,angle,r,kind});
      break;
    }
  }
  return sites;
}

const canvas=document.querySelector('canvas');
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
if(!gl){
  document.querySelector('#error').textContent='此场景需要 WebGL 2。请开启浏览器硬件加速后重新打开。';
  throw Error('WebGL2 unavailable');
}
const renderer=new T.WebGLRenderer({canvas,context:gl});
renderer.info.autoReset=false;
const post=createPost(renderer);
const scene=new T.Scene(), tree=new T.Group();
const uniforms={};
for(const key of ['time','mode','rhythm','scale','snowTime','size','power','pulse'])uniforms[key]={value:1};
scene.add(tree);
const lights=illuminate(scene,renderer);
addLandscape(scene);
snowfield(scene,uniforms);
const snow=snowfall(scene,uniforms);
const strings=lightStrings(tree,uniforms);
const sites=placeOrnaments(strings.lamps);
const qualityFir=addFir(tree,uniforms,strings.field,sites);
const decorations=new T.Group();
tree.add(decorations);
addOrnaments(decorations,sites);
const star=topper(scene,uniforms), gifts=addGifts(scene);
const camera=new T.PerspectiveCamera(35.5,1,.1,205);
const controls=new OrbitControls(camera,canvas);
controls.enableDamping=true;
controls.dampingFactor=.082;
controls.minDistance=5.1;
controls.maxDistance=21;
controls.maxPolarAngle=Math.PI*.56;
controls.minPolarAngle=.64;
controls.rotateSpeed=.64;
controls.zoomSpeed=.88;
controls.panSpeed=.73;
const phone=matchMedia('(max-width:720px), (pointer:coarse) and (max-height:720px)');
const maxEdge=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
  ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
const defaults={lit:true,mode:0,brightness:90,rhythm:2,snow:true,density:57,speed:55,big:false,
  decor:true,auto:true,quality:phone.matches?1:2,sharp:true,bloom:true,stats:false};
const state={...defaults};
const stats=document.querySelector('#stats'), error=document.querySelector('#error');
let lost=false, frameCount=0, sampleStart=0;
const center=new T.Vector3(0,3.92,0);
const header=document.querySelector('header');
const offset=new T.Vector3(), limit=new T.Vector3();
function constrainCamera(){
  offset.subVectors(camera.position,controls.target);
  limit.copy(controls.target).setY(0).clampLength(0,1.45);
  limit.y=T.MathUtils.clamp(controls.target.y,1,7.58);
  controls.target.copy(limit);
  camera.position.addVectors(controls.target,offset);
  if(camera.position.y<.62)camera.position.y=.62;
  camera.lookAt(controls.target);
  const near=controls.getDistance()<11;
  if(near!==header.hidden)header.hidden=near;
}
function frameCamera(){
  controls.enableDamping=false;
  controls.update();
  controls.enableDamping=true;
  camera.position.set(0,3.15,16.95);
  controls.target.copy(center);
  controls.update();
}
frameCamera();
function resize(){
  if(lost)return;
  const w=canvas.clientWidth||innerWidth, h=canvas.clientHeight||innerHeight;
  const long=Math.max(w,h), q=state.quality;
  const clear=phone.matches && q>0 && state.sharp;
  const eco=Math.min(devicePixelRatio,1.9,1600/long);
  const ratio=phone.matches
    ? clear ? 2560/long : eco*(q===0 ? .8 : 1)
    : Math.min(devicePixelRatio*[.62,.8,1][q],[1,1.3,1.65][q],
        [1600,2048,2560][q]/long,Math.sqrt([1440000,2359296,3686400][q]/(w*h)));
  const scale=Math.min(ratio,maxEdge/long)*(1+Number.EPSILON);
  const width=Math.max(1,Math.floor(w*scale)),height=Math.max(1,Math.floor(h*scale));
  if(canvas.width!==width || canvas.height!==height)renderer.setSize(width,height,false);
  const msaa=post.resize(width,height,q,state.bloom);
  document.querySelector('#phoneResolution').hidden=!phone.matches;
  document.querySelector('#renderSize').textContent='渲染 '+width+' × '+height;
  document.querySelector('#antialias').textContent=msaa?'MSAA 开':'MSAA 关';
  camera.aspect=w/h;
  camera.fov=Math.max(35.5,T.MathUtils.radToDeg(2*Math.atan(.232/camera.aspect)));
  camera.updateProjectionMatrix();
  uniforms.scale.value=height*.5*camera.projectionMatrix.elements[5];
  frameCount=0;
}
window.addEventListener('resize',resize);
function apply(key){
  if(!key||key==='quality'||key==='sharp'||key==='bloom')resize();
  if(key==='stats'||!key){frameCount=0;stats.textContent='正在测量帧率…'}
  if(key==='auto')lastInput=-Infinity;
  uniforms.mode.value=state.mode;
  uniforms.rhythm.value=state.rhythm;
  uniforms.size.value=state.big?2.25:1;
  strings.lights.visible=state.lit && state.brightness>0;
  snow.visible=state.snow;
  const flakes=snow.geometry.attributes.position.count*[.4,.72,1][state.quality];
  snow.geometry.setDrawRange(0,Math.floor(flakes*state.density/100));
  decorations.visible=state.decor;
}
let active=false, lastInput=-Infinity;
const interaction=picking(canvas,camera,tree,sites,star,gifts,decorations);
function reset(){
  Object.assign(state,defaults,{quality:phone.matches?1:2});
  frameCamera();
  lastInput=-Infinity;
  tree.rotation.y=0;
  uniforms.snowTime.value=0;
  gifts.reset();
  star.reset();
  interaction.clear();
  apply();
}
const status=bindPanel(state,apply,reset);
apply();
function pause(){lastInput=performance.now()}
controls.addEventListener('start',()=>{active=true;pause()});
controls.addEventListener('end',()=>{active=false;pause()});
const interval=1000/60;
let t=0, last=performance.now(), due=last, raf;
function loop(now) {
  if(document.hidden||lost)return;
  raf=requestAnimationFrame(loop);
  // Allow a slightly early refresh without skipping the whole frame during gestures.
  if(now<due-2)return;
  due=now-due>interval?now+interval:due+interval;
  const dt=T.MathUtils.clamp((now-last)/1000,0,.06);
  last=now;
  t+=dt;
  controls.update();
  constrainCamera();
  qualityFir(state.quality,controls.getDistance());
  const rotating=state.auto && !active && now-lastInput>5000;
  status(rotating);
  if(rotating)tree.rotation.y+=dt*.065;
  interaction.update(now);
  uniforms.time.value=t;
  if(state.snow)uniforms.snowTime.value+=dt*state.speed/60;
  const level=state.lit?state.brightness/100:0;
  const power=level*(state.rhythm===1?.62+.38*Math.sin(t*1.72):1);
  uniforms.power.value=power;
  lights.gold.intensity=power*7.5;
  lights.gold.color.set([0xffac4d,0xff6777,0x60caff][state.mode]);
  star.update(dt,camera);
  lights.top.intensity=uniforms.pulse.value*3;
  gifts.update(dt,t);
  renderer.info.reset();
  post.render(scene,camera);
  if(state.stats){
    if(frameCount===0)sampleStart=now;
    if(now-sampleStart>=750){
      const ms=(now-sampleStart)/frameCount;
      stats.textContent=(1000/ms).toFixed(1)+' FPS · '+ms.toFixed(1)+' ms · '+canvas.width+' × '+canvas.height;
      frameCount=0;
      sampleStart=now;
    }
    frameCount++;
  }
}
function syncLoop(){
  cancelAnimationFrame(raf);
  frameCount=0;
  if(document.hidden||lost)return;
  last=due=performance.now();
  raf=requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange',syncLoop);
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  lost=true;
  active=false;
  syncLoop();
  error.textContent='图形连接暂时中断，正在等待恢复。若长时间未恢复，请刷新页面。';
});
canvas.addEventListener('webglcontextrestored',()=>{
  // Three reuploads CPU-backed assets. The reflection map only existed on the GPU.
  restoreReflections(scene,renderer);
  lost=false;
  resize();
  error.textContent='';
  syncLoop();
});
loop(last);
performance.mark('ready');
