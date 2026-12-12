const $=selector=>document.querySelector(selector);
const all=selector=>document.querySelectorAll(selector);

export function bindPanel(state,apply,reset) {
  const panel=$('#panel'), expand=$('#expand');
  function collapse(value){
    panel.hidden=value;
    expand.hidden=!value;
  }
  const compact=matchMedia('(max-width:880px),(max-aspect-ratio:6/5),(pointer:coarse) and (max-height:720px)');
  collapse(compact.matches);
  compact.addEventListener('change',()=>collapse(compact.matches));
  expand.onclick=()=>collapse(false);
  $('#collapsePanel').onclick=()=>collapse(true);
  const help=$('#touchHelp');
  $('canvas').addEventListener('pointerdown',()=>help.hidden=true,{once:true});
  setTimeout(()=>help.hidden=true,6500);
  if(!document.fullscreenEnabled)$('#fullscreen').hidden=true;

  function refresh(){
    for(const el of all('[data-switch]'))el.setAttribute('aria-checked',state[el.dataset.switch]);
    for(const group of all('[data-key]')){
      const key=group.dataset.key;
      const value=key==='sharp' && state.quality===0?0:+state[key];
      [...group.children].forEach((button,i)=>button.setAttribute('aria-pressed',value===i));
    }
    for(const el of all('input')){
      el.value=state[el.id];
      el.style.setProperty('--value',el.value+'%');
      el.nextElementSibling.value=el.value+'%';
    }
    for(const group of all('[data-group]')){
      const off=!state[group.dataset.group];
      group.classList.toggle('inactive',off);
      for(const el of group.querySelectorAll('button,input,select'))el.disabled=off;
    }
    $('#rhythm').selectedIndex=state.rhythm;
    $('#resolutionHint').textContent=state.quality===0?'低档使用省电分辨率，选清晰将切至中档。':
      state.sharp?'渲染长边 2560 像素，受设备上限约束。':'省电模式的渲染长边不超过 1600 像素。';
    $('#stats').hidden=!state.stats;
    if(state.stats)help.hidden=true;
    $('#color').textContent=state.lit&&state.brightness?['暖金灯光','彩色灯光','冰蓝灯光'][state.mode]:'灯串已关';
    $('#weather').textContent=!state.snow||!state.density?'无雪':!state.speed?'雪花静止':state.big?'大雪纷飞':'正在飘雪';
  }
  function change(key,value){
    if(key==='sharp' && value && state.quality===0){
      state.quality=1;
      state.bloom=true;
    }
    if(key==='quality' && value!==state.quality){
      if(value===0)state.bloom=false;
      else if(state.quality===0)state.bloom=true;
    }
    state[key]=value;
    apply(key);
    refresh();
  }
  for(const el of all('[data-switch]')){
    const key=el.dataset.switch;
    el.onclick=()=>change(key,!state[key]);
  }
  for(const group of all('[data-key]')){
    const key=group.dataset.key;
    [...group.children].forEach((button,i)=>button.onclick=()=>change(key,typeof state[key]==='boolean'?!!i:i));
  }
  for(const el of all('input'))el.oninput=()=>change(el.id,+el.value);
  $('#rhythm').onchange=e=>change('rhythm',e.target.selectedIndex);
  $('#resetScene').onclick=()=>{reset();refresh()};
  $('#fullscreen').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{
      showTip('浏览器未允许全屏，可使用 F11',innerWidth/2,innerHeight*.8);
    }
  };
  document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement;
    $('#fullscreen use').setAttribute('href',full?'#leave':'#full');
    $('#fullscreen span').textContent=full?'退出全屏':'全屏';
  });
  refresh();
  const rotation=$('#rotation');
  return rotating=>{
    const label=rotating?'自动旋转':state.auto?'旋转已暂停':'自由视角';
    if(rotation.textContent!==label)rotation.textContent=label;
  };
}

let timer;
export function hideTip(){
  $('#tip').hidden=true;
  clearTimeout(timer);
}
export function showTip(text,x,y,radius=0){
  hideTip();
  const tip=$('#tip');
  tip.textContent=text;
  tip.hidden=false;
  tip.style.left=Math.max(8,Math.min(x-tip.offsetWidth/2,innerWidth-tip.offsetWidth-8))+'px';
  tip.style.top=(y-radius<80?y+radius+26:y-radius-tip.offsetHeight-26)+'px';
  timer=setTimeout(hideTip,2400);
}
