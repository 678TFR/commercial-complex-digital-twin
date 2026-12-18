import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';

export const nightRendering=Object.freeze({exposure:1.04,bloomStrength:.16,bloomRadius:.26,bloomThreshold:1.24});
export const qualityLevels=Object.freeze({
  low:{ratio:.72,reflection:0,capture:Infinity,shadow:0,facades:0,anisotropy:1,fxaa:false},
  medium:{ratio:1.22,reflection:320,capture:.36,shadow:768,facades:215,anisotropy:2,fxaa:true},
  high:{ratio:1.35,reflection:960,capture:.070,shadow:1024,facades:390,anisotropy:4,fxaa:false},
  ultra:{ratio:1.60,reflection:1280,capture:.046,shadow:1536,facades:495,anisotropy:8,fxaa:false},
});
export function cityPixelRatio(quality,deviceRatio=1,adaptiveScale=1){
  const {ratio}=qualityLevels[quality];
  if(quality==='low')return ratio;
  // Preserve at least one rendered pixel per CSS pixel. On standard DPI,
  // explicitly selected high presets still supersample instead of both capping at 1x.
  if(quality!=='medium')return ratio;
  return Math.max(1,Math.min(ratio,Math.max(1.13,deviceRatio))*adaptiveScale);
}
export const cityWeatherFog={value:0};

// Atmospheric attenuation is anchored to world position so moving the camera cannot wash out a district.
function worldHaze(shader){
  shader.uniforms.cityWeatherFog=cityWeatherFog;
  shader.vertexShader='uniform float cityWeatherFog;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>', `
    #ifdef USE_FOG
      vec3 p = cameraPosition + vec3(dot(mvPosition.xyz, viewMatrix[0].xyz), dot(mvPosition.xyz, viewMatrix[1].xyz), dot(mvPosition.xyz, viewMatrix[2].xyz));
      float north = max(0.0, -p.z*.65 + abs(p.x)*.15);
      vFogDepth = 400.0 + 1090.0 * (1.0 - exp(-north/1230.0))
        + cityWeatherFog * 1280.0 * smoothstep(255.0, 1050.0, length(p.xz));
    #endif`);
  if(this.userData.quietFacade){
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float facadeLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=mix(vec3(facadeLuma),diffuseColor.rgb,.33);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float windowLuma=dot(totalEmissiveRadiance,vec3(.2126,.7152,.0722));
      totalEmissiveRadiance=mix(windowLuma*vec3(1.10,1.01,.89),totalEmissiveRadiance,.22);`);
  }
  const pbr=this.userData.nightPbr;
  if(!pbr||!this.map)return;
  shader.uniforms.nightPbr={value:new T.Vector3(1/pbr.metres,pbr.blend,pbr.vertical?1:0)};
  shader.vertexShader='uniform vec3 nightPbr;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    vec4 pbrVertex=vec4(position,1.0);
    #ifdef USE_INSTANCING
      pbrVertex=instanceMatrix*pbrVertex;
    #endif
    vec3 pbrWorld=(modelMatrix*pbrVertex).xyz;
    vec2 worldUV=mix(pbrWorld.xz,vec2(pbrWorld.x+pbrWorld.z,pbrWorld.y),nightPbr.z)*nightPbr.x;
    #ifdef USE_MAP
      vMapUv=worldUV;
    #endif
    #ifdef USE_NORMALMAP
      vNormalMapUv=worldUV;
    #endif
    #ifdef USE_AOMAP
      vAoMapUv=worldUV;
    #endif
    #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv=worldUV;
    #endif
    #ifdef USE_METALNESSMAP
      vMetalnessMapUv=worldUV;
    #endif`);
  shader.fragmentShader='uniform vec3 nightPbr;\n'+shader.fragmentShader.replace('#include <map_fragment>',
    T.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;',
      'diffuseColor.rgb *= mix(vec3(1.0),clamp(sampledDiffuseColor.rgb*1.58,0.0,1.36),nightPbr.y);'));
}
const programKey=function(){
  if(this.userData.quietFacade)return 'world-fog-quiet-facade';
  return this.userData.nightPbr&&this.map?'world-fog-pbr':'world-fog';
};

export function applyCitySurfaces(scene,sets){
  const updated=new Set();
  scene.traverse(object=>{
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      const config=sets[material?.userData.nightPbr?.key];
      if(!config?.map||updated.has(material))continue;
      updated.add(material);
      const {map,normalMap,orm,roughnessMap,metalnessMap}=config;
      material.map=map;
      material.normalMap=normalMap??null;
      material.aoMap=orm??null;
      material.aoMapIntensity=.38;
      material.roughnessMap=roughnessMap??orm??null;
      material.metalnessMap=metalnessMap??orm??null;
      material.normalScale.setScalar(material.userData.nightPbr.key==='asphalt'?.36:.47);
      material.needsUpdate=true;
    }
  });
  return updated.size;
}

export function fixWorldAtmosphere(scene){
  scene.traverse(object=>{
    const list=Array.isArray(object.material)?object.material:[object.material];
    for(const material of list)if(material?.fog){
      material.onBeforeCompile=worldHaze;
      material.customProgramCacheKey=programKey;
    }
  });
}

function skyBackdrop(){
  const width=512,height=256,bytes=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++){
    const altitude=Math.cos(y*Math.PI/height);
    const horizon=Math.exp(-Math.abs(altitude)*6.5);
    for(let x=0;x<width;x++){
      const angle=x*Math.PI*2/width;
      const skyGlow=horizon*(.69+.31*Math.sin(angle-.4)**2);
      const band=Math.sin(altitude*48+Math.sin(angle*4)*1.65+Math.cos(angle*9)*.49);
      const cloud=Math.max(0,band+.31*Math.sin(angle*17+altitude*94)-.30)*Math.exp(-((altitude-.175)**2)*36);
      const dusk=Math.max(0,Math.cos(angle+1.1))**5*horizon;
      const above=altitude>=0?1:.73;
      bytes.set([(10+28*skyGlow+8*dusk-7*cloud)*above,
        (23+40*skyGlow-9*cloud)*above,(47+53*skyGlow+5*dusk-12*cloud)*above,255],(y*width+x)*4);
    }
  }
  const texture=new T.DataTexture(bytes,width,height);
  texture.colorSpace=T.SRGBColorSpace;
  texture.mapping=T.EquirectangularReflectionMapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// A small linear-HDR sky for reflections, with cool cloud bands near the horizon.
function reflectionSky(renderer) {
  const width = 256, height = 128;
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const altitude = Math.cos(Math.PI * (y + .5) / height);
    const horizon = Math.exp(-Math.abs(altitude) * 4.8);
    for (let x = 0; x < width; x++) {
      const angle = (x + .5) * Math.PI * 2 / width;
      const cloudEdge = .16 + .055 * Math.sin(angle * 3.0) + .022 * Math.cos(angle * 7.0);
      const skyBand = Math.exp(-((altitude - cloudEdge) ** 2) / .012);
      const dusk = Math.max(0, Math.cos(angle + .6)) ** 8;
      const upper = Math.max(0, altitude);
      const index = (y * width + x) * 4;
      data[index] = .025 + .24 * horizon + .34 * skyBand + .34 * dusk * horizon;
      data[index + 1] = .04 + .32 * horizon + .50 * skyBand + .18 * dusk * horizon;
      data[index + 2] = .062 + .52 * horizon + .76 * skyBand + .18 * upper;
      data[index + 3] = 1;
    }
  }
  const sky = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType);
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.magFilter = T.LinearFilter;
  sky.minFilter = T.LinearFilter;
  sky.needsUpdate = true;
  const generator = new T.PMREMGenerator(renderer);
  const environment = generator.fromEquirectangular(sky);
  generator.dispose();
  sky.dispose();
  return environment;
}

function calibratedHdr(renderer,hdr){
  const {data,width,height}=hdr.image;
  const pixels=[];
  const read=hdr.type===T.HalfFloatType?T.DataUtils.fromHalfFloat:value=>value;
  const write=hdr.type===T.HalfFloatType?T.DataUtils.toHalfFloat:value=>value;
  for(let i=0;i<width*height*2;i+=252)pixels.push(read(data[i])*.22+read(data[i+1])*.67+read(data[i+2])*.11);
  pixels.sort((a,b)=>a-b);
  const gain=T.MathUtils.clamp(.29/Math.max(.005,pixels[Math.floor(pixels.length*.87)]),.015,2);
  const tint=[.91,1,1.12];
  for(let i=0;i<data.length;i+=4)for(let c=0;c<3;c++){
    const value=read(data[i+c])*gain*tint[c];
    data[i+c]=write(value/(1+value*.19));
  }
  hdr.mapping=T.EquirectangularReflectionMapping;
  hdr.needsUpdate=true;
  const generator=new T.PMREMGenerator(renderer),environment=generator.fromEquirectangular(hdr);
  generator.dispose();
  hdr.dispose();
  return environment;
}

export function lightArchitecture(scene, renderer, hdr) {
  scene.background = skyBackdrop();
  scene.environment = (hdr?calibratedHdr(renderer,hdr):reflectionSky(renderer)).texture;
  scene.environmentIntensity = .83;
  scene.add(new T.HemisphereLight(0xd9e1ed, 0x6b6760, .84));
  const evening = new T.DirectionalLight(0xd3deed, .79);
  evening.position.set(-145, 235, 160);
  const fill = new T.DirectionalLight(0xb0c4df, .56);
  fill.position.set(125, 110, -165);
  scene.add(evening, fill);
  evening.shadow.mapSize.set(1024,1024);
  Object.assign(evening.shadow.camera,{left:-215,right:215,top:215,bottom:-215,near:3,far:620});
  evening.shadow.camera.updateProjectionMatrix();
  evening.shadow.bias=-.00045;
  evening.shadow.normalBias=.065;
  return evening;
}

export function architecturalComposer(renderer, scene, camera) {
  const target = new T.WebGLRenderTarget(1, 1, {type: T.HalfFloatType});
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom=new UnrealBloomPass(new T.Vector2(1,1),nightRendering.bloomStrength,nightRendering.bloomRadius,nightRendering.bloomThreshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const antialias=new FXAAPass();
  composer.addPass(antialias);
  return {composer,bloom,antialias};
}
