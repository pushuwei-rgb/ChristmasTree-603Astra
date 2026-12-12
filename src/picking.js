import * as T from 'three';
import { showTip,hideTip } from './panel.js';
import { radiusAt } from './util.js';

const labels={red:'红宝石彩球',gold:'鎏金彩球',silver:'银霜彩球',blue:'蓝宝石彩球',
  star:'金色星饰',flake:'水晶雪花',bell:'平安铃铛',parcel:'圣诞小礼物'};

export function picking(canvas,camera,tree,sites,star,gifts,decorations) {
  const ray=new T.Raycaster(), sphere=new T.Sphere(), hit=new T.Vector3();
  const highlight=new T.Mesh(new T.SphereGeometry(1,32,22),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying float rim;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        rim=pow(1.-max(0.,dot(normalMatrix*normal*length(modelMatrix[0].xyz),normalize(-p.xyz))),1.8);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying float rim;
      void main(){gl_FragColor=vec4(vec3(1.,.63,.13)*(.15+rim*6.),1.);}`
  }));
  tree.add(highlight);
  // A CPU-only inner profile blocks clicks through the trunk and dense boughs.
  // Leave the outer sprays open and avoid raycasting millions of needles.
  const profile=[[.46,0],[.62,.6],[.23,.6],[.23,.96],
    ...[.96,2,4,6,7,7.7].map(y=>[radiusAt(y)*.96,y])];
  const core=new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),32));
  const solids=[core,...gifts.targets,...star.star.children.filter(o=>o.isMesh)];
  const targets=[...solids,...decorations.children];
  const pointer=new T.Vector2();
  function pick(x,y,touch=false){
    const rect=canvas.getBoundingClientRect();
    pointer.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
    ray.setFromCamera(pointer,camera);
    core.matrixWorld.copy(tree.matrixWorld);
    const first=ray.intersectObjects(decorations.visible?targets:solids,true)[0];
    if(first && first.object!==core){
      const {object,instanceId}=first;
      if(object.parent===star.star)return star;
      if(object.isInstancedMesh)return object.userData.sites[instanceId];
      return object.parent;
    }
    if(!decorations.visible)return null;

    // Accept the centre of the crystal cut-out and small finger misses only
    // when no solid object was hit. Never reach through the core.
    let nearest=first?.distance??Infinity, object=null;
    for(const site of sites){
      if(!touch && site.kind!=='flake')continue;
      sphere.center.copy(site.position).applyMatrix4(tree.matrixWorld);
      const pixel=2*sphere.center.distanceTo(camera.position)/(rect.height*camera.projectionMatrix.elements[5]);
      sphere.radius=touch?Math.min(site.r*1.22,site.r+4*pixel):site.r*.17;
      if(ray.ray.intersectSphere(sphere,hit)){
        const distance=hit.distanceTo(camera.position);
        if(distance<nearest){nearest=distance;object=site}
      }
    }
    return object;
  }
  let start=null, selected=null, stamp=0;
  function clear(){
    highlight.visible=false;
    selected?.glow?.(0);
    selected=null;
    hideTip();
  }
  clear();
  canvas.addEventListener('pointerdown',e=>{
    if(e.isPrimary && e.button===0)start={x:e.clientX,y:e.clientY};
    else start=null;
    clear();
    canvas.style.cursor='grabbing';
  });
  canvas.addEventListener('pointermove',e=>{
    if(start && Math.hypot(start.x-e.clientX,start.y-e.clientY)>5)start=null;
    if(!e.buttons && e.pointerType==='mouse')
      canvas.style.cursor=pick(e.clientX,e.clientY)?'pointer':'grab';
    if(!e.isPrimary)start=null;
  });
  canvas.addEventListener('pointercancel',()=>{start=null;canvas.style.cursor='grab'});
  canvas.addEventListener('pointerup',e=>{
    canvas.style.cursor='grab';
    if(!start||e.button!==0)return;
    start=null;
    const x=e.clientX,y=e.clientY, item=pick(x,y,e.pointerType==='touch');
    if(!item)return;
    canvas.style.cursor='pointer';
    if(item===star){
      star.trigger();
      showTip('星愿点亮，圣诞快乐！',x,y);
    }else if(item.kind){
      selected=item;
      highlight.position.copy(item.position);
      highlight.visible=!item.glow;
      stamp=performance.now();
      if(item.glow){
        const p=item.position.clone().applyMatrix4(tree.matrixWorld);
        const radius=item.r*innerHeight*camera.projectionMatrix.elements[5]/(2*p.distanceTo(camera.position));
        const cy=(1-p.project(camera).y)*innerHeight/2;
        showTip(labels[item.kind],x,cy,radius);
      }else showTip(item.striped?'螺旋糖霜彩球':labels[item.kind],x,y);
    }else{
      gifts.open(item);
      const yTip=y-.115*innerHeight;
      showTip(item.userData.label,x,yTip<80?y:yTip);
    }
  });
  return {clear, update(now){
    if(!selected)return;
    const elapsed=(now-stamp)/1000;
    if(elapsed>2.4||!decorations.visible)clear();
    else if(selected.glow)selected.glow((.65+.35*Math.cos(8*elapsed))*(1-elapsed/2.4));
    else highlight.scale.setScalar(selected.r*(1.15+.062*Math.sin(8*elapsed)));
  }};
}
