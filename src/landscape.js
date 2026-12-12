import * as THREE from 'three'

const TAU = Math.PI * 2
const {sin, cos} = Math

// Seamless noise for the cirrus and the broken bands of rock above the snow line.
function cloudMap(random) {
  const bytes = Uint8Array.from({length: 256 * 256}, () => random() * 256)
  const map = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function night(scene, random, noise) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(144, 48, 28), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {noiseTex: {value: noise}},
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position+cameraPosition,1.);
      }`,
    fragmentShader: `
      uniform sampler2D noiseTex;
      varying vec3 direction;
      float clouds(vec2 p) {
        return .48*texture2D(noiseTex,p).r+.29*texture2D(noiseTex,p*2.18).r
          +.16*texture2D(noiseTex,p*4.51).r+.07*texture2D(noiseTex,p*9.3).r;
      }
      void main() {
        vec3 d = normalize(direction);
        float h = max(d.y,0.);
        vec3 sky = mix(vec3(.001,.003,.018),vec3(.024,.124,.52),exp(-11.*max(0.,h-.05)));
        sky += vec3(.11,.18,.28)*exp(-17.*max(0.,h-.035));
        vec2 p = d.xz*.037/max(h+.04,.04);
        float cloud = clouds(p+clouds(p*.52)*.016);
        sky += smoothstep(.40,.84,cloud)*vec3(.019,.043,.089)*exp(-4.*h);
        // Two overlapping curtains with a softer upper edge and fine vertical rays.
        float a = atan(d.x,-d.z);
        float low = .29+.046*cos(5.*a+.6)+.018*sin(11.*a+.4)+.008*sin(17.*a);
        vec2 t = d.xz*vec2(.6,.38)+vec2(h*.12,h*.04);
        float rays = .62+.34*texture2D(noiseTex,t*.4).r+.18*texture2D(noiseTex,t*2.).r;
        float u = h-low+.008*(rays-.82);
        float veil = smoothstep(-.024,.016,u)*exp(-max(0.,u)*20.);
        float v = u+.04+.025*sin(7.*a+1.);
        veil += .41*smoothstep(-.018,.012,v)*exp(-max(0.,v)*22.);
        float tape = sin(a*4.-.37);
        float band = .28+.72*tape*tape;
        sky += vec3(.001,.124,.12)*rays*band*veil;
        sky *= 1.+(texture2D(noiseTex,gl_FragCoord.xy/256.).r-.5)*.045;
        gl_FragColor = vec4(sky,1.);
      }`
  }))
  dome.renderOrder = -10
  dome.frustumCulled = false
  scene.add(dome)

  const points = [], sizes = []
  for (let i = 0; i < 5700; i++) {
    const angle = TAU*random(), h = .06+random()**1.65*.94, r = Math.sqrt(1-h*h)
    points.push(r*sin(angle), h, r*cos(angle))
    sizes.push(random()**5)
  }
  const sky = new THREE.BufferGeometry()
  sky.setAttribute('position', new THREE.Float32BufferAttribute(points,3))
  sky.setAttribute('magnitude', new THREE.Float32BufferAttribute(sizes,1))
  const stars = new THREE.Points(sky, new THREE.ShaderMaterial({
    depthWrite:false, transparent:true, blending:THREE.AdditiveBlending,
    vertexShader: `
      attribute float magnitude;
      varying float value;
      void main() {
        value = magnitude*smoothstep(.09,.23,position.y)*.66;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position*132.,1.);
        gl_PointSize = (1.3+5.*magnitude)*sqrt(projectionMatrix[1][1]/3.);
      }`,
    fragmentShader: `
      varying float value;
      void main(){
        vec2 p = gl_PointCoord-.5;
        float r = dot(p,p);
        gl_FragColor = vec4(vec3(.69,.86,1.)*(.05+value)*(exp(-r*59.)+.08*exp(-r*14.)),1.);
      }`
  }))
  stars.frustumCulled = false
  scene.add(stars)
}

// Each ring is a closed height field. Ridge spurs curve and subdivide as they descend.
function mountains(scene, noise, far) {
  const points = [], faces = []
  const count = far ? 900 : 1500
  const rows = 36
  for (let j = 0; j <= rows; j++) {
    const t = j/rows
    for (let i = 0; i < count; i++) {
      const a = TAU*i/count, b = a + (far ? 1.7 : 0)
      const r = (far ? 78 : 42) + 32*t + 3*cos(7*b) + 2*sin(14*b)
      const peak = .76+.05*sin(8*b)+.04*sin(17*b)
      const v = b + .025*sin(9*b+t*3) - .034*t
      const spurs = 1.45*Math.abs(sin(25*v+t)) + .57*Math.abs(cos(62*v+3*t))
        + .19*sin(123*v+t*9)+.13*sin(208*b+36*t) + .1*cos(450*v-52*t)
      const height = (far ? 20.8 : 12.8) + 1.9*sin(5*b)+1.7*cos(12*b)+1.1*sin(19*b)
        - (far ? 28 : 18)*Math.abs(peak-t) - spurs
      // Keep the foothills below the farthest trees.
      const rise = THREE.MathUtils.smoothstep(t,.26,.62)
      points.push(sin(a)*r, (height+1)*rise-1, -cos(a)*r)
      if (j>0) {
        const k = j*count+i, l = j*count+(i+1)%count
        faces.push(k-count,l,k, k-count,l-count,l)
      }
    }
  }
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  geom.setIndex(faces)
  geom.computeVertexNormals()
  scene.add(new THREE.Mesh(geom,new THREE.ShaderMaterial({
    side:THREE.DoubleSide, uniforms: {noiseTex:{value:noise}, mist:{value:far ? .66 : .32}},
    vertexShader: `
      varying vec3 p,n;
      void main() {
        n = normal; p = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 p,n;
      uniform sampler2D noiseTex;
      uniform float mist;
      void main() {
        vec2 uv = vec2(p.x+p.z*.8,p.y*.68+p.z*.4)*.011;
        float grain = texture2D(noiseTex,uv).r + .51*texture2D(noiseTex,uv*3.6).r-.74;
        vec3 norm = normalize(n);
        float slope = abs(norm.y)+grain*.46;
        float side = smoothstep(-.65,.89,dot(norm,normalize(vec3(-.91,.25,.28)))+grain*.2);
        float ice = smoothstep(.34,.81,slope)*smoothstep(3.,12.,p.y+grain*4.);
        vec3 rock = vec3(.004,.012,.045)*(1.+side*.62);
        vec3 cap = vec3(.016,.049,.126)+vec3(.091,.139,.225)*side;
        vec3 color = mix(rock,cap,ice);
        float haze = mix(mist,1.,exp(-.16*max(0.,p.y-4.)));
        vec3 air = mix(vec3(.069,.161,.338),vec3(.016,.051,.155),smoothstep(4.,22.,p.y));
        gl_FragColor = vec4(mix(color,air,haze),1.);
      }`
  })))
}

// Four silhouettes painted once. Build each fan from its shaded needles up to the snow crust.
function firMap(random) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 896
  const ctx = canvas.getContext('2d')
  ctx.lineCap='round'
  for (let k = 0; k < 4; k++) {
    const axis = 384*k+192
    const width = 112+k*14
    ctx.fillStyle='#17253d'
    ctx.fillRect(axis-6, 250, 12, 630)
    for (let j = 0; j < 58; j++) {
      const t = j/58, y = 18+t*741
      const radius = width*(.045+.94*Math.pow(t,.86))*(.67+random()*.36)
      for (let f = 0; f < 7; f++) {
        const sign = f%2 ? 1 : -1
        const x = axis + (random()-.5)*radius*.19
        const span = Math.max(5,radius*(1.12-f*.138)*(.74+.26*random()))
        const rise = (25+53*t)*(.6+random()*.6)
        const offset = y + random()*20
        const sag = 2+rise*(.2+random()*.53)
        const size = 9+14*t
        const paint = (s,u) => {
          const bend = u*rise+sin(Math.PI*u)*sag
          ctx.lineTo(x+sign*(span*u+s),offset+bend)
        }
        ctx.beginPath()
        for (let i=0;i<=10;i++) paint(-random()*3,i*.1)
        for (let i=10;i>=0;i--) {
          const u=i*.1
          const xx=x+sign*span*u, yy=offset+u*rise+sin(Math.PI*u)*sag
          ctx.lineTo(xx+sign*size*.3,yy+size*(.4+random()))
          ctx.lineTo(xx,yy+size*.5)
        }
        ctx.fillStyle = ['#09162d','#101f39','#13233f'][Math.floor(random()*3)]
        ctx.fill()
        const light = Math.floor((sign<0 ? .9 : .2)+random()*3.7)
        for (let i=12;i>=0;i--) {
          const u=i/12
          const xx=x+sign*span*u, yy=offset+u*rise+sin(Math.PI*u)*sag
          ctx.beginPath()
          ctx.moveTo(xx,yy+3)
          ctx.lineTo(xx+sign*size*.3,yy+size*(.6+random()*.9))
          ctx.lineWidth=1+random()*2
          ctx.strokeStyle='#0a1931'
          ctx.stroke()
          if (random()<.17) continue
          const snow = size*(.1+random()*.32)
          ctx.beginPath()
          ctx.moveTo(xx,yy+snow*.65)
          ctx.lineTo(xx+sign*(snow+1),yy-1)
          ctx.strokeStyle=['#1b2c51','#263f65','#35517b','#47618d','#587198'][light]
          ctx.lineWidth=snow
          ctx.stroke()
        }
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function forest(scene, random, houses) {
  const trees = [], shade = []
  function plant(x,z,h) {
    trees.push([x,-.12,z,h])
    shade.push([x,.028,z,h*.33,h*.26])
  }
  // Leave small clearings on the inward-facing side of each chalet.
  for (const [radius,count,size] of [[50,274,8],[42,218,7],[34,134,6.2],[29,82,5],[25,49,5.3]]) {
    for (let i=0;i<count;i++) {
      const angle = TAU*(i+random()*.65)/count
      const r = radius+random()*5
      const x = r*sin(angle), z = -r*cos(angle)
      if (r<40 && houses.some(([u,v])=>Math.hypot(x-u,z-v)<5.7)) continue
      const crest = .85+.19*cos(17*angle+r*.03)+.11*sin(7*angle)
      const height = size*(.43+1.02*random())*crest
      plant(x,z,height)
      if (r<36 && height>4 && random()<.47) {
        plant(x+1.1,z+.62,height*(.43+.33*random()))
        plant(x-.76,z-.35,height*(.29+.26*random()))
      }
    }
  }
  for (const p of [
    [-17,-17,13.3],[-17.8,-16.7,5.5],[-16,-17,4.1],[-16.2,-19,8.8],
    [-15.2,-20.5,6.9],[-14.4,-21.5,3.5],[-14.7,-20.1,2.3],
    [-7.1,-23,4.6],[-6.6,-22.5,2.8],[-6.1,-22.4,1.9],
    [-8.7,-25.7,2.7],[-14.4,-26.2,8.2],[-15.5,-27.6,6.9],
    [7.9,-24,4.9],[8.6,-23.7,3.7],[8.4,-22.4,1.76],[14,-20.5,7.2],
    [16.6,-18.2,11.7],[17.8,-16,13.1],[16.1,-16.8,4.8],[4,-23,4.4]
  ]) plant(...p)
  const geometry = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1))
  geometry.setAttribute('tree', new THREE.InstancedBufferAttribute(new Float32Array(trees.flat()),4))
  geometry.instanceCount = trees.length
  const grove = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms:{ atlas:{value:firMap(random)} },
    vertexShader: `
      attribute vec4 tree;
      varying vec2 tc;
      varying float mist;
      varying vec3 tint;
      void main() {
        vec3 p=tree.xyz;
        vec3 toEye=normalize(cameraPosition-p);
        vec3 right=normalize(vec3(toEye.z,0.,-toEye.x));
        float variety=fract(float(gl_InstanceID)*.618);
        p += tree.w*(position.x*(.39+.23*variety)*right+vec3(0.,uv.y,0.));
        float id = mod(float(gl_InstanceID),4.);
        tc=vec2((id+uv.x)*.25,uv.y);
        tint = mix(vec3(.43,.57,.75),vec3(.73,1.,1.14),variety);
        mist = smoothstep(20.,60.,length(p.xz))*.84+.095*smoothstep(30.,76.,distance(cameraPosition,p));
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 tc;
      varying float mist;
      varying vec3 tint;
      void main() {
        vec4 pine=texture2D(atlas,tc);
        if(pine.a<.37) discard;
        vec3 haze = mix(vec3(.044,.104,.24),vec3(.022,.064,.159),tc.y);
        gl_FragColor=vec4(mix(pine.rgb*tint,haze,mist),1.);
      }`
  }))
  grove.frustumCulled=false
  scene.add(grove)
  for (const [x,z,s] of houses) shade.push([x,.034,z,5*s,4*s])
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthWrite:false,transparent:true,
    vertexShader:`
      varying vec2 tc;
      void main(){
        tc=uv;
        gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 tc;
      void main(){
        vec2 p=tc*2.-1.;
        gl_FragColor=vec4(.011,.029,.075,.47*pow(max(0.,1.-dot(p,p)),2.));
      }`
  }),shade.length)
  const matrix = new THREE.Matrix4()
  shade.forEach(([x,y,z,w,d],i)=>{
    matrix.makeRotationX(-Math.PI/2).scale(new THREE.Vector3(w,d,1)).setPosition(x,y,z)
    shadows.setMatrixAt(i,matrix)
  })
  scene.add(shadows)
}

function cabins(scene,houses,random) {
  const coords=[], colors=[], glows=[], intensities=[], spill=[]
  const color = new THREE.Color()
  const air = new THREE.Color(0x254776)
  for (const [cx,cz,s,a] of houses) {
    const mist = .046+.21*THREE.MathUtils.smoothstep(Math.hypot(cx,cz),24,36)
    const point = ([x,y,z]) => [cx+s*(x*cos(a)+z*sin(a)),y*s,cz+s*(z*cos(a)-x*sin(a))]
    function quad(c, p,q,r,t,light=1) {
      color.set(c).multiplyScalar(light).lerp(air,mist)
      for (const v of [p,q,r,r,t,p]) {
        coords.push(...point(v))
        colors.push(color.r,color.g,color.b)
      }
    }
    function glow(x,y,z,size,brightness) {
      glows.push(...point([x,y,z]))
      intensities.push(size*s,brightness*(1-mist))
    }
    const wood = 0x432834, dark = 0x211c2a
    // Overlapping log faces, recessed panes and a timber frame on all four facades.
    for (let face=0;face<4;face++) {
      const sign = face<2 ? 1 : -1
      const side = face%2
      const wall = (x,y,z) => side ? [sign*(2+z),y,x] : [x,y,sign*(1.68+z)]
      const w = side ? 1.68 : 2
      function panel(c,x1,x2,y1,y2,z,l=1) {
        quad(c,wall(x1,y1,z),wall(x2,y1,z),wall(x2,y2,z),wall(x1,y2,z),l)
      }
      for(let j=0;j<17;j++) {
        const y = j*.147
        const l = (.67+random()*.38)*(1-.58*(j/17)**5)
        panel(wood,-w,w,y,y+.15,0,l)
        panel(dark,-w,w,y+.129,y+.15,.003)
      }
      if(!side) {
        quad(wood,wall(-2,2.49,0),wall(2,2.49,0),wall(0,4.42,0),wall(0,4.42,0))
        panel(dark,-2,2,2.32,2.47,.024)
        panel(dark,-.08,.08,2.4,4.41,.012)
        panel(dark,-w,w,.03,.2,.03)
        panel(dark,-.47,.47,.02,1.99,.03)
        panel(0x603832,-.37,.37,.09,1.9,.05)
        panel(0xffb65a,-.21,.21,1.08,1.68,.06,1.6)
        panel(wood,-.22,.22,1.35,1.41,.07)
        panel(wood,-.035,.035,1.06,1.69,.07)
        panel(0x462539,-.27,.27,.29,.87,.069)
        panel(0xffad45,.24,.31,.89,.97,.074)
        // Recessed doorway under a snow-capped awning.
        quad(dark,wall(-.63,2.16,0),wall(.63,2.16,0),wall(.63,1.94,.58),wall(-.63,1.94,.58))
        quad(0x9db5df,wall(-.63,2.26,0),wall(.63,2.26,0),wall(.63,2.07,.58),wall(-.63,2.07,.58))
        panel(0x6c86a9,-.63,.63,1.99,2.07,.58)
        panel(dark,-.63,.63,1.91,1.99,.58)
        panel(0x56678c,-.55,.55,.025,.13,.38)
        quad(0x9baacc,wall(-.55,.13,0),wall(.55,.13,0),wall(.55,.13,.38),wall(-.55,.13,.38))
        glow(...wall(0,1.4,.14),1.8,.17)
      }
      for(const u of [-1,1]) {
        panel(dark,u*w-.08,u*w+.08,.06,2.49,.035)
      }
      function windowAt(x,y,r,h) {
        panel(0x281826,x-r-.1,x+r+.1,y-h-.09,y+h+.1,.05)
        panel(0xff9a3f,x-r,x+r,y-h,y+h,.069,1.32)
        panel(0xffc469,x-r*.82,x+r*.82,y-h*.89,y+h*.78,.073,2.09)
        panel(wood,x-.042,x+.042,y-h-.03,y+h+.03,.09)
        panel(wood,x-r,x+r,y+.03,y+.10,.095)
        panel(0x7182a5,x-r-.15,x+r+.15,y-h-.14,y-h-.07,.21)
        quad(0xb9c6dc,wall(x-r-.15,y-h-.07,.21),wall(x+r+.15,y-h-.07,.21),
          wall(x+r+.15,y-h-.03,.03),wall(x-r-.15,y-h-.03,.03))
        if (r>.34) {
          const [px,,pz] = point(wall(x,0,.42))
          const m = new THREE.Matrix4().makeRotationY(a+side*Math.PI/2)
          m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI/2))
          spill.push(m.scale(new THREE.Vector3(1.45*s,3.6*s,1)).setPosition(px,.043,pz))
          for(const u of [-1,1]) {
            panel(0x572328,x+(r+.19)*u-.12,x+(r+.19)*u+.12,y-h,y+h,.06)
          }
        }
        glow(...wall(x,y,.15),r*7.8,.29)
      }
      if(!side) windowAt(0,3.02,.3,.34)
      windowAt(w*.637,1.34,.36,.49)
      windowAt(-w*.637,1.34,.36,.49)
    }
    for (const k of [-1,1]) {
      const edge = 2.5*k, eave = 2.06
      quad(dark,[0,4.46,-2.12],[edge,eave,-2.12],[edge,eave,2.12],[0,4.46,2.12])
      quad(k===1?0x7087ae:0x92add7,[0,4.71,-2.12],[edge,eave+.25,-2.12],[edge,eave+.25,2.12],[0,4.71,2.12])
      quad(0x607398,[edge,eave,-2.12],[edge,eave+.25,-2.12],[edge,eave+.25,2.12],[edge,eave,2.12])
      for(let i=0;i<29;i++) {
        const z=-2.1+i*.145
        const tip=[edge,eave-random()*.22,z+.03]
        quad(0x91b2d6,[edge*1.003,eave+.09,z],[edge*1.003,eave+.09,z+.065],tip,tip)
      }
      for(const z of [-2.12,2.12]) {
        quad(0x7890ba,[0,4.71,z],[edge,eave+.25,z],[edge,eave+.06,z],[0,4.52,z])
        quad(0x372530,[0,4.52,z],[edge,eave+.06,z],[edge,eave-.13,z],[0,4.33,z])
        for (let j=0;j<12;j++) {
          const x=(j+.5)*edge/12, y=4.34-Math.abs(x)*.96
          quad(0xffab46,[x-.032,y-.045,z*1.004],[x+.032,y-.045,z*1.004],[x+.032,y+.04,z*1.004],[x-.032,y+.04,z*1.004],3)
          glow(x,y,z*1.016,.37,.64)
        }
      }
    }
    for (let j=0;j<2;j++) {
      const q = j ? .31 : .24, h = j ? 4.87 : 4.74
      const b = j ? 4.68:3.04
      for(const k of [-1,1]) {
        const z = -.68+q*k, x=1.13+q*k
        quad(j?0x89a1c8:0x45333e,[1.13-q,b,z],[1.13+q,b,z],[1.13+q,h,z],[1.13-q,h,z])
        quad(j?0x677999:0x282132,[x,b,-.68-q],[x,b,-.68+q],[x,h,-.68+q],[x,h,-.68-q])
      }
      quad(0xaac0dc,[1.13-q,h,-.68-q],[1.13+q,h,-.68-q],[1.13+q,h,-.68+q],[1.13-q,h,-.68+q])
    }
  }
  const buildings = new THREE.BufferGeometry()
  buildings.setAttribute('position',new THREE.Float32BufferAttribute(coords,3))
  buildings.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  scene.add(new THREE.Mesh(buildings,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false})))
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 tc;
      void main(){
        tc=uv*2.-1.;
        gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 tc;
      void main(){
        float falloff=max(0.,1.-dot(tc,tc));
        gl_FragColor=vec4(vec3(.32,.109,.017)*falloff*falloff*falloff,1.);
      }`
  }),spill.length)
  spill.forEach((m,i)=>pools.setMatrixAt(i,m))
  pools.renderOrder=1
  scene.add(pools)
  const halos = new THREE.BufferGeometry()
  halos.setAttribute('position',new THREE.Float32BufferAttribute(glows,3))
  halos.setAttribute('shine',new THREE.Float32BufferAttribute(intensities,2))
  const lights = new THREE.Points(halos,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec2 shine;
      varying float glow;
      void main(){
        gl_Position = projectionMatrix*viewMatrix*vec4(position,1.);
        gl_PointSize = min(180.,shine.x*540.*projectionMatrix[1][1]/max(.1,gl_Position.w));
        glow=shine.y;
      }`,
    fragmentShader:`
      varying float glow;
      void main(){
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(vec3(1.,.36,.065)*glow*exp(-dot(p,p)*24.),1.);
      }`
  }))
  scene.add(lights)
}

export function addLandscape(scene) {
  let seed = 603
  const random = () => (seed = Math.imul(1664525,seed)+1013904223>>>0)/4294967296
  const noise = cloudMap(random)
  night(scene, random, noise)
  mountains(scene,noise,true)
  mountains(scene,noise,false)
  const houses = [
    [-12.6,-22.8,.83,-.32],[-11.2,-32.4,.72,.61],
    [12.9,-27.9,.75,.18],[17.6,-31.4,.65,-.72],
    [25.6,-6,.92,-1.1],[29,1.4,.73,-1.5],[17,24.6,.78,-2.1],
    [-2,26.8,1.1,2.94],[-21.8,16,.85,1.74],[-29,13,.73,1.2]
  ]
  forest(scene,random,houses)
  cabins(scene,houses,random)
}
