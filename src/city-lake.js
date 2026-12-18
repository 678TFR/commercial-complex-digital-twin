import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const lakeLayer=6;
const shader={
  name:'Planar waterfront reflection',
  uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},time:{value:0},texel:{value:new T.Vector2(1/640,1/360)},reflectionEnabled:{value:1}},
  vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 shore;
    void main(){
      projected=textureMatrix*vec4(position,1.0);
      shore=(modelMatrix*vec4(position,1.0)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader:`
    #include <logdepthbuf_pars_fragment>
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform vec2 texel;
    uniform float reflectionEnabled;
    varying vec4 projected;
    varying vec3 shore;
    void main(){
      vec3 eye=normalize(cameraPosition-shore);
      vec2 uv=projected.xy/projected.w;
      float slope=clamp(eye.y,0.0,1.0);
      float w1=sin(shore.z*.22+shore.x*.034+time*.57);
      float w2=sin(shore.z*.46-shore.x*.026-time*.43);
      vec3 waveColor=color*(.81+.027*w1+.018*w2);
      if(reflectionEnabled<.5){
        gl_FragColor=vec4(waveColor,1.0);
      }else{
      uv+=vec2((w1*.00068+w2*.00042)*(1.0-slope*.4),w2*.00042);
      vec3 a=texture2D(tDiffuse,uv).rgb*.42;
      a+=.22*texture2D(tDiffuse,uv+texel*vec2(0.36,1.9)).rgb;
      a+=.22*texture2D(tDiffuse,uv-texel*vec2(0.36,1.9)).rgb;
      a+=.07*texture2D(tDiffuse,uv+texel*vec2(0.73,3.9)).rgb;
      a+=.07*texture2D(tDiffuse,uv-texel*vec2(0.73,3.9)).rgb;
      float fresnel=.18+.57*pow(1.0-slope,2.3);
      float fade=smoothstep(0.0,.033,min(min(uv.x,uv.y),min(1.0-uv.x,1.0-uv.y)));
      gl_FragColor=vec4(waveColor+a*fresnel*fade*vec3(.85,.92,1.0),1.0);
      }
      #include <logdepthbuf_fragment>
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export function createLake(geometry){
  const elevation=-2.30;
  geometry.translate(0,-elevation,0).rotateX(Math.PI/2);
  const mesh=new Reflector(geometry,{color:0x10263c,textureWidth:640,textureHeight:360,
    clipBias:.0018,multisample:0,shader});
  mesh.rotation.x=-Math.PI/2;mesh.position.y=elevation;mesh.material.side=T.DoubleSide;
  const capture=mesh.onBeforeRender;
  let elapsed=0,last=-Infinity,interval=.098;
  mesh.onBeforeRender=function(renderer,scene,camera){
    if(!mesh.material.uniforms.reflectionEnabled.value||elapsed-last<interval)return;
    const reflectionCamera=this.getReflectionCamera(camera);
    reflectionCamera.layers.set(lakeLayer);
    last=elapsed;
    capture.call(this,renderer,scene,camera);
  };
  mesh.userData.updateScene=seconds=>{elapsed=seconds;mesh.material.uniforms.time.value=seconds;};
  mesh.userData.setQuality=(size,frequency)=>{
    mesh.material.uniforms.reflectionEnabled.value=Number(size>0);
    if(!size){interval=Infinity;return;}
    const height=Math.round(size*9/16);
    mesh.getRenderTarget().setSize(size,height);
    mesh.material.uniforms.texel.value.set(1/size,1/height);
    interval=frequency;last=-Infinity;
  };
  return mesh;
}

export function registerLakeReflection(city){
  city.updateWorldMatrix(true,true);
  const bounds=new T.Box3();
  city.traverse(mesh=>{
    if(!mesh.isMesh||mesh.isReflector)return;
    const box=mesh.isInstancedMesh?(mesh.boundingBox??(mesh.computeBoundingBox(),mesh.boundingBox)):
      (mesh.geometry.boundingBox??(mesh.geometry.computeBoundingBox(),mesh.geometry.boundingBox));
    bounds.copy(box).applyMatrix4(mesh.matrixWorld);
    // Capture the shores, visible structures and their light geometry in one planar pass.
    if(bounds.min.z < -245&&bounds.max.z > -1260&&bounds.min.x<1300&&bounds.max.x>-1450&&
      (bounds.max.y> .25||bounds.max.z-bounds.min.z>250))mesh.layers.enable(lakeLayer);
  });
}
