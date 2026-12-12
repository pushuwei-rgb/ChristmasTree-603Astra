import * as T from 'three';

// Four downsampled scales keep most of the bloom work off the full-size buffer.
export function createPost(renderer) {
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  function target(depthBuffer=false) {
    return new T.WebGLRenderTarget(2,2,{depthBuffer,type:hdr?T.HalfFloatType:T.UnsignedByteType});
  }
  const full=target(true), mips=[target(),target(),target(),target()];
  const plane=new T.PlaneGeometry(2,2), ortho=new T.OrthographicCamera();
  function pass(fragmentShader,uniforms) {
    return new T.Mesh(plane,new T.ShaderMaterial({uniforms, depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 vUv;`+fragmentShader}));
  }
  const blur=pass(`
    uniform sampler2D src;
    uniform vec2 stepSize;
    uniform bool first;
    uniform float threshold;
    vec3 readColor(vec2 d){
      vec3 c=texture2D(src,vUv+d*stepSize).rgb;
      if(first){
        float peak=max(c.r,max(c.g,c.b));
        c*=smoothstep(.64*threshold,1.6*threshold,peak);
      }
      return c;
    }
    void main(){
      vec3 color=readColor(vec2(0.))*.2;
      color+=.2*(readColor(vec2(-1.,-1.))+readColor(vec2(-1.,1.))+
                 readColor(vec2(1.,-1.))+readColor(vec2(1.,1.)));
      gl_FragColor=vec4(color,1.);
    }`,{src:{value:null},stepSize:{value:new T.Vector2()},first:{value:true},threshold:{value:hdr?1.04:.84}});
  const resolve=pass(`
    uniform sampler2D base,b0,b1,b2,b3;
    void main(){
      vec3 c=texture2D(base,vUv).rgb;
      c+=.24*texture2D(b0,vUv).rgb+.25*texture2D(b1,vUv).rgb+
         .28*texture2D(b2,vUv).rgb+.34*texture2D(b3,vUv).rgb;
      vec2 p=vUv-.5;
      c*=1.02-.8*dot(p,p);
      vec3 excess=max(vec3(0.),c-.74);
      c=min(c,vec3(.74))+.26*excess/(excess+.26);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,{base:{value:full.texture},b0:{value:mips[0].texture},b1:{value:mips[1].texture},
         b2:{value:mips[2].texture},b3:{value:mips[3].texture}});
  return {
    resize(w,h,quality){
      full.samples=quality===2 && renderer.capabilities.isWebGL2 ? 2 : 0;
      full.setSize(w,h);
      mips.forEach((rt,i)=>rt.setSize(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1))));
    },
    render(scene,camera) {
      renderer.setRenderTarget(full);
      renderer.render(scene,camera);
      let src=full;
      for(const mip of mips){
        const u=blur.material.uniforms;
        u.src.value=src.texture;
        u.first.value=src===full;
        const delta=src===full?.68:1.22;
        u.stepSize.value.set(delta/src.width,delta/src.height);
        renderer.setRenderTarget(mip);
        renderer.render(blur,ortho);
        src=mip;
      }
      renderer.setRenderTarget(null);
      renderer.render(resolve,ortho);
    }
  };
}
