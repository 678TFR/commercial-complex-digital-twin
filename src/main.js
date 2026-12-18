import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createComplex } from './building.js';
import { accessOpenings, createSite } from './site.js';
import { createCity } from './city.js';
import { applyCitySurfaces, architecturalComposer, cityPixelRatio, fixWorldAtmosphere, lightArchitecture, nightRendering, qualityLevels } from './rendering.js';
import { createUnderground } from './underground.js';
import { levels } from './underground-layout.js';
import { createTwinScene } from './twin-scene.js';
import { mountTwinUI } from './twin-ui.js';
import { readIncident, subscribeIncident, isIncidentActive } from './incident-state.js';
import { mountFireVisual } from './fire-visual-system.js';
import { smoke } from './pro-scene-kit.js';
import { createCameraSpace } from './camera-space.js';
import { mountCameraNavigation } from './camera-navigation.js';
import { environmentState, effectiveWeather, weatherWind, onEnvironmentChange } from './environment-state.js';
import { createWeatherEffectController } from './weather-effect-controller.js';
import { createTrafficVisualizationController } from './traffic-visualization-controller.js';
import { snapshot, subscribe } from './safety-data.js';
import { lakeLayer } from './city-lake.js';
import { createCityAssetService } from './city-assets.js';

const viewport = document.querySelector('#viewport');
const status = document.querySelector('#status');
const views = {
  overview: { from: [-.23, .29, 1], target: [0, 48, 18], distance: 1.17 },
  plaza: { from: [-.24, .84, 1], target: [0, 12, 97], minimum: 213, width: 132, distance: 1 },
  front: { from: [0, .16, 1], target: [0, 60, 4], distance: 1.22 },
  aerial: { from: [-.23, 2.35, 1], target: [0, 24, 31], minimum: 497, width: 206, distance: 1 },
  high: { from: [-.30, 1.045, 1], target: [0, 18, 30], minimum: 610, width: 281, distance: 1 },
  top: { from: [0, 1, .0015], target: [0, 0, 22], minimum: 665, width: 290, distance: 1 },
  city: { from: [-.49,.36,1], target: [20,43,-107], minimum: 885, maximum: 1060, width: 595, distance: 1 },
  transport: {from:[.71,.70,1],target:[-463,6,558],minimum:344,width:222,distance:1},
  lakeExpress: {from:[.50,.52,1],target:[-464,6,-116],minimum:750,width:415,distance:1},
  east: { from: [1, .43, .25], target: [3, 56, 6], distance: 1.13 },
  rear: { from: [.29, .50, -1], target: [0, 58, 10], distance: 1.16 },
  section: { from: [-.24, .38, 1], target: [6, -37, 22], minimum: 430, width: 188, distance: 1 },
  b1: { from: [-.25, .78, 1], target: [0, levels.b1.y + .2, 31], minimum: 306, width: 155, distance: 1 },
  b2: { from: [-.28, .88, 1], target: [0, levels.b2.y + .2, 14], minimum: 338, width: 170, distance: 1 },
  b3: { from: [-.28, .88, 1], target: [0, levels.b3.y + .2, 14], minimum: 338, width: 170, distance: 1 },
};
const modeInfo = {
  section: ['地下三层剖透', '地面半透明，三层沿竖向拉开显示。'],
  b1: ['B1 地下商业街', '中央大厅连接地面商业、地铁 A/B 口和局部站台。'],
  b2: ['B2 地下停车场', '西侧坡道接地面车库口，东侧坡道下行至 B3。'],
  b3: ['B3 地下停车场', '东侧坡道接 B2，两侧设疏散楼梯。'],
};

async function init() {
  const renderer = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = nightRendering.exposure;
  renderer.domElement.setAttribute('aria-label', '商业综合体、城市广场和滨水天际线');
  viewport.prepend(renderer.domElement);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(37, 1, .18, 7200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = .082;
  controls.minDistance = 95;
  controls.maxDistance = 1800;
  controls.maxPolarAngle = Math.PI / 2 - .018;

  const service=createCityAssetService(renderer);
  status.textContent='正在准备本地城市模型、材质和夜景…';
  const [buildings,furnishings,surfaces,hdr]=await Promise.all([service.buildings(),service.furnishings(),service.surfaces(),service.hdr()]);
  if(service.warnings.length)console.warn('部分外部资源使用程序化后备',service.warnings);
  const shadowLight=lightArchitecture(scene, renderer,hdr);
  for(const object of scene.children)if(object.isLight)object.layers.enable(lakeLayer);
  scene.fog = new T.Fog(0x192b42, 595, 1750);
  const city = createCity(scene, accessOpenings,{buildings,furnishings});
  const complex = createComplex(scene);
  const site = createSite(scene);
  const underground = createUnderground(scene, complex, site);
  const trafficEffects=createTrafficVisualizationController(site,city.userData.routeSpecs,furnishings,camera);
  viewport.dataset.assetBuildings=String(city.userData.hybridBuildings.selected.length);
  viewport.dataset.assetFurnishings=String(Object.values(furnishings).filter(Boolean).length);
  viewport.dataset.assetSurfaces=String(applyCitySurfaces(scene,surfaces));
  viewport.dataset.assetLighting=hdr?'rooftop-night':'procedural';
  fixWorldAtmosphere(scene);
  const twin = createTwinScene(scene, { complex, city, site, floors: underground.floors });
  const {composer,bloom,antialias} = architecturalComposer(renderer, scene, camera);
  renderer.shadowMap.type=T.PCFShadowMap;
  city.traverse(object=>{
    if(!object.userData.weatherCanopy)return;
    object.computeBoundingSphere();
    object.castShadow=object.boundingSphere.center.length()<290;
  });
  const weatherEffects=createWeatherEffectController(scene,site,city,camera);
  const space=createCameraSpace(complex,city,accessOpenings);
  const incidentLayer=new T.Group();
  incidentLayer.name='教学事故效果';
  scene.add(incidentLayer);
  const incidentFire=mountFireVisual(incidentLayer,[0,0,0]);
  const incidentSmoke=[smoke(incidentLayer,[0,0,0],46),smoke(incidentLayer,[5,0,2],40)];
  function updateIncidentLayer(){
    const {run}=readIncident();
    const visible=isIncidentActive(run)&&(run.area.view===mode||mode==='section'&&run.area.view!=='surface');
    incidentLayer.visible=visible;
    if(!visible)return;
    const frame=run.sample;
    const [x,y,z]=run.area.anchor;
    const offset=underground.floors[run.area.view]?.position.y??0;
    const onSurface=run.area.view==='surface';
    incidentLayer.position.set(x,offset+y-(onSurface?2.6:2.9),z);
    incidentFire(frame.simulationTime,frame.fire);
    const drift=onSurface&&run.externalEnvironment?weatherWind(run.externalEnvironment.weather):null;
    incidentSmoke.forEach((paint,i)=>paint(frame.simulationTime,Math.min(1,frame.zones[i].smoke/37),frame.effects.fanLevel,drift));
  }

  const viewButtons = [...document.querySelectorAll('[data-view]')];
  const modeButtons = [...document.querySelectorAll('[data-mode]')];
  const cameraBar = document.querySelector('#surface-views');
  const cameraConsole=document.querySelector('#camera-console');
  const cameraHelp=document.querySelector('#camera-help');
  const cameraChoices=[...cameraConsole.querySelectorAll('[data-camera]')];
  const cruiseControls=document.querySelector('#camera-cruise');
  const cruiseRoute=document.querySelector('#cruise-route');
  const cruiseOptions=document.querySelector('#camera-routes');
  const altitudeControls=document.querySelector('#camera-altitude');
  const cruisePause=document.querySelector('#cruise-pause');
  const cruiseProgress=document.querySelector('#cruise-progress');
  const modeNote = document.querySelector('#mode-note');
  const noteTitle = document.querySelector('#mode-title');
  const noteDetail = document.querySelector('#mode-detail');
  const sectionKey = document.querySelector('#section-key');
  let mode = 'surface';
  let selected = 'city';
  let frame = 0;
  let active = true;
  let requestedCamera='city';
  let altitudeExpanded=false;
  let twinUI, interior, interiorKey, exteriorPose, sceneRequest=0, fade;
  let data=snapshot(), lastDraw=0, frameWidth=1, frameHeight=1, compositionOffset=0;
  const baseBackground=scene.background;
  const interiorBackground=new T.Color(0x0b1826);
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas=renderer.domElement;
  const displayQuality=document.querySelector('#display-quality');
  const shadowQuality=document.querySelector('#shadow-quality');
  const information=document.querySelector('#city-information');
  const cameraLabels=document.querySelector('#camera-labels');
  const captureButton=document.querySelector('#scene-capture');
  const captureStatus=document.querySelector('#scene-capture-status');
  let capturePending=false;
  let ratio=renderer.getPixelRatio(),adaptiveScale=1,avgMs=11,lastQuality=0;
  let profile=qualityLevels.medium;
  const desktopOverlay=()=>camera.aspect>1.36&&window.innerWidth>970&&Boolean(viewport.closest('#dashboard-home'));
  function setQuality(){
    const preference=displayQuality.value;
    profile=qualityLevels[preference];
    const next=cityPixelRatio(preference,window.devicePixelRatio||1,adaptiveScale);
    antialias.enabled=profile.fxaa;
    if(Math.abs(next-ratio)>.005){
      ratio=next;
      renderer.setPixelRatio(next);
      composer.setPixelRatio(next);
    }
    const lake=city.userData.lake;
    if(lake.getRenderTarget().width!==profile.reflection)lake.userData.setQuality(profile.reflection,profile.capture);
    const atlas=city.userData.windowAtlas,filter=Math.min(profile.anisotropy,renderer.capabilities.getMaxAnisotropy());
    if(atlas.anisotropy!==filter){atlas.anisotropy=filter;atlas.needsUpdate=true;}
    viewport.dataset.resolutionScale=ratio.toFixed(2);
    viewport.dataset.quality=preference;
    viewport.dataset.reflectionResolution=String(profile.reflection);
    setShadows();
  }
  function setShadows(){
    const mapSize=shadowQuality.value==='off'?0:shadowQuality.value==='soft'?(profile.shadow||768):profile.shadow;
    shadowLight.castShadow=renderer.shadowMap.enabled=mapSize>0;
    const shadow=shadowLight.shadow;
    if(mapSize&&shadow.mapSize.x!==mapSize){
      shadow.mapSize.set(mapSize,mapSize);
      if(shadow.map){shadow.map.dispose();shadow.map=null;}
    }
    renderer.shadowMap.needsUpdate=true;
    viewport.dataset.shadowQuality=mapSize?String(mapSize):'off';
    requestFrame();
  }
  const navigation=mountCameraNavigation({camera,controls,canvas:renderer.domElement,space,requestFrame,
    pose: name=>cameraPose(views[name]), onMode(state,paused,progress){
      if(state==='orbit'&&['cruise','fly','walk','waterwalk','tunnelwalk','junctionwalk'].includes(requestedCamera))requestedCamera='overview';
      viewport.dataset.cameraMode=state;
      twinUI?.cameraChanged(state);
      const high=['high','top','city','transport','lakeExpress'].includes(requestedCamera);
      altitudeControls.hidden=!high||!altitudeExpanded;
      cruiseControls.hidden=requestedCamera!=='cruise';
      cruiseOptions.hidden=requestedCamera!=='cruise';
      cruisePause.disabled=state!=='cruise';
      cruisePause.textContent=paused?'继续':'暂停';
      cruiseProgress.value=progress;
      for(const button of cameraChoices){
        const pressed=button.dataset.camera===requestedCamera||(button.parentElement.tagName==='NAV'&&button.dataset.camera==='high'&&high);
        button.setAttribute('aria-pressed',String(pressed));
      }
      cameraHelp.hidden=state==='orbit';
      cameraHelp.textContent=state==='transition'?'正在平滑切换视角':state==='walk'?'WASD 移动 · Shift 快走 · 拖动鼠标转向 · 双击锁定鼠标 · Esc 返回':
        state==='fly'?'WASD 平移 · Q/E 降升 · Shift 加速 · 拖动鼠标转向 · 双击锁定鼠标 · Esc 返回':'沿实时三维航线巡航';
    }});
  function draw(ms) {
    const started=performance.now();
    frame = 0;
    const moving=navigation.update(ms);
    const targetOffset=twinUI.panelOffset(frameWidth);
    const reframing=Math.abs(targetOffset-compositionOffset)>.45;
    if(reframing){
      compositionOffset=reduceMotion.matches?targetOffset:T.MathUtils.lerp(compositionOffset,targetOffset,.24);
      camera.setViewOffset(frameWidth,frameHeight,compositionOffset,0,frameWidth,frameHeight);
    }
    twinUI.animate(ms);
    const outside=mode==='surface'&&!interior;
    if(outside){
      city.userData.animateWater(ms*.001);city.userData.animateSignals(ms);site.userData.animateSignals(ms);
      city.userData.stageFacadeDetails(camera,profile.facades);
      camera.updateMatrixWorld();
      city.userData.hybridBuildings.update(camera);
    }
    weatherEffects.update(ms,outside);
    trafficEffects.update(ms,outside);
    if(interior){
      incidentLayer.visible=false;
      interior.update(ms,data,twinUI.selectedDevice(),Math.min(.06,(ms-(lastDraw||ms))*.001));
    }else updateIncidentLayer();
    lastDraw=ms;
    composer.render();
    if(capturePending){
      capturePending=false;
      canvas.toBlob(blob=>{
        captureButton.disabled=false;
        captureStatus.hidden=false;
        if(!blob){captureStatus.textContent='画面保存失败';return;}
        const link=document.createElement('a');
        const url=URL.createObjectURL(blob);
        link.href=url;link.download='城市夜景-'+displayQuality.value+'.jpg';
        link.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),30000);
        captureStatus.textContent='已导出当前画面';
      },'image/jpeg',.93);
    }
    twinUI.project();
    viewport.dataset.cameraPosition=camera.position.toArray().map(v=>v.toFixed(2)).join(',');
    viewport.dataset.renderLighting=[renderer.toneMappingExposure,bloom.strength,bloom.threshold,scene.environmentIntensity].join(',');
    viewport.dataset.weatherEffect=environmentState().effects&&mode==='surface'&&!interior?String(effectiveWeather().rain):'off';
    viewport.dataset.trafficScenario=environmentState().scenario;
    avgMs=T.MathUtils.lerp(avgMs,performance.now()-started,.035);
    if(displayQuality.value==='medium'&&ms-lastQuality>4500){
      lastQuality=ms;
      const minimum=1/cityPixelRatio('medium',window.devicePixelRatio||1);
      const desired=T.MathUtils.clamp(adaptiveScale+(avgMs>24?-.06:avgMs<15?.06:0),minimum,1);
      if(Math.abs(adaptiveScale-desired)>.01){adaptiveScale=desired;setQuality();}
    }
    if(moving||reframing)requestFrame();
  }
  function requestFrame() {
    if (active && !frame) frame = window.requestAnimationFrame(draw);
  }
  function setButtons(name) {
    for (const button of viewButtons) {
      button.setAttribute('aria-pressed', String(name === button.dataset.view));
    }
  }
  function cameraPose(preset) {
    const horizontal = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const distance = Math.min(preset.maximum ?? Infinity, Math.max(preset.minimum ?? 425, (preset.width ?? 183) / horizontal) * preset.distance);
    const target=new T.Vector3(...preset.target);
    const position=new T.Vector3(...preset.from).normalize().multiplyScalar(distance).add(target);
    return {position,target};
  }
  function moveCamera(preset, name, smooth=true) {
    const {position,target}=cameraPose(preset);
    if(!navigation.arrive(position,target,'orbit',smooth))return;
    selected = name;
    setButtons(name);
    requestFrame();
  }
  function fitBounds(bounds,{core=false,point}={}){
    if(!bounds||bounds.isEmpty())return;
    const center=point?.clone()??bounds.getCenter(new T.Vector3());
    if(core)center.y+=6;
    const size=bounds.getSize(new T.Vector3());
    const radius=core?0:Math.min(point?43:420,Math.max(7,size.length()/2));
    const directions=core?[[-.23,.34,1],[.33,.45,1]]:[[-.26,.7,1],[.6,.7,1],[1,.8,0],[-1,.9,0],[.3,.8,-1],[0,1,.15]];
    const fov=T.MathUtils.degToRad(camera.fov/2);
    const minAngle=Math.min(fov,Math.atan(Math.tan(fov)*camera.aspect));
    requestedCamera='focus';
    for(const direction of directions){
      const forward=new T.Vector3(...direction).normalize();
      const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),forward).normalize();
      const up=new T.Vector3().crossVectors(forward,right);
      let distance=Math.max(23,radius/Math.sin(minAngle)*1.12);
      if(core){
        for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
          const offset=new T.Vector3(x,y,z).sub(center);
          distance=Math.max(distance,offset.dot(forward)+Math.max(Math.abs(offset.dot(right))/(Math.tan(fov)*camera.aspect*(desktopOverlay()?.39:.63)),
            Math.abs(offset.dot(up))/(Math.tan(fov)*.78)));
        }
      }
      const end=center.clone().addScaledVector(forward,distance);
      if(navigation.arrive(end,center,'orbit')){setButtons(null);requestFrame();return;}
    }
  }
  function orient(name,smooth=true) {
    if(!['high','top','city','transport','lakeExpress'].includes(name))altitudeExpanded=false;
    requestedCamera=name;
    moveCamera(views[name], name,smooth);
  }
  function focus(point, distance) {
    if (!point) return;
    requestedCamera='focus';
    moveCamera({
      from: mode === 'surface' ? [-.22, .43, 1] : [-.28, .81, 1],
      target: point.toArray(), minimum: distance, width: distance * .20, distance: 1,
    }, null);
  }
  function syncScene(nextMode) {
    mode = nextMode;
    const atSurface = mode === 'surface'&&!interior;
    for (const group of [city, complex, site]) group.visible = atSurface;
    underground.setMode(interior?'surface':mode);
    twin.setSpatial(mode);
    twin.annotations(!interior&&twinUI.showWorldAnnotations());
    cameraBar.hidden = !atSurface;
    cameraConsole.hidden = !atSurface;
    navigation.setSurface(atSurface);
    scene.background=interior?interiorBackground:baseBackground;
    modeNote.hidden = atSurface||Boolean(interior);
    sectionKey.hidden = mode !== 'section'||Boolean(interior);
    if (!atSurface&&!interior) {
      [noteTitle.textContent, noteDetail.textContent] = modeInfo[mode];
    }
    for (const button of modeButtons) {
      button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
    }
    renderer.domElement.setAttribute('aria-label', interior?'核心综合体局部三维空间':atSurface
      ? '商业综合体、城市广场和滨水天际线'
      : modeInfo[mode][0]);
    controls.minDistance = interior?3:atSurface?3.5:32;
    controls.maxDistance = interior?Math.max(30,interior.distance*1.45):atSurface?1800:560;
    controls.enablePan=!interior;
    requestFrame();
  }
  function localPose(device,smooth=true){
    const deviceTarget=device&&interior.devicePosition(device);
    if(!deviceTarget)interior.clearDevice();
    const target=deviceTarget||interior.target;
    const usableAspect=camera.aspect*(desktopOverlay()?.63:1);
    const distance=deviceTarget?11:interior.distance*Math.max(1.34,1.6/usableAspect);
    const position=new T.Vector3(.57,.64,1).normalize().multiplyScalar(distance).add(target);
    navigation.arrive(position,target,'orbit',smooth);
  }
  async function present(modeName,options,move){
    const revision=++sceneRequest;
    fade?.cancel();
    const key=options?.key;
    if(key&&key===interiorKey){localPose(options.device);return;}
    if(!key&&!interior&&mode===modeName){
      syncScene(modeName);
      move?.();
      return;
    }
    let module;
    if(key){
      try{module=await import('./drilldown-interior.js');}
      catch(error){if(revision===sceneRequest)twinUI.interiorFailed(error);return;}
    }
    if(revision!==sceneRequest)return;
    if(!reduceMotion.matches){
      fade=canvas.animate([{opacity:1},{opacity:.05}],{duration:140,fill:'forwards'});
      try{await fade.finished;}catch{return;}
    }
    if(revision!==sceneRequest)return;
    if(!interior&&mode==='surface')exteriorPose=navigation.currentPose();
    interior?.dispose();
    interior=null;
    interiorKey=null;
    if(key){
      try{interior=module.createDrilldownInterior(scene,options);interiorKey=key;}
      catch(error){fade?.cancel();twinUI.interiorFailed(error);return;}
    }
    syncScene(modeName);
    if(interior){
      localPose(null,false);
      const target=interior.target;
      navigation.arrive(camera.position.clone().lerp(target,-.18),target,'orbit',false);
      localPose(options.device);
    }else{
      if(modeName==='surface'){
        const pose=exteriorPose??cameraPose(views.overview);
        navigation.arrive(pose.position,pose.target,'orbit',false);
      }else{
        const pose=cameraPose(views[modeName]);
        navigation.arrive(pose.position.lerp(pose.target,-.18),pose.target,'orbit',false);
      }
      move?.();
    }
    fade?.cancel();
    if(!reduceMotion.matches)fade=canvas.animate([{opacity:.05},{opacity:1}],{duration:240});
  }
  function contextFocus(record){
    const road=record.properties?.['车道数量'];
    fitBounds(record.bounds,{point:road?record.hitPoint??new T.Vector3(...record.position):null});
  }
  function resize() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!width || !height) return;
    frameWidth=width;frameHeight=height;
    camera.setViewOffset(width,height,compositionOffset,0,width,height);
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    requestFrame();
  }
  twinUI = mountTwinUI({
    twin, camera, viewport, canvas: renderer.domElement, requestFrame,
    getMode: () => mode, present, focus, orient, fitBounds, contextFocus,
    pickLocal:(x,y)=>interior?.pick(camera,x,y), hasInterior:()=>Boolean(interior),
  });
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);
  controls.addEventListener('start', () => {
    selected = null;
    setButtons(null);
  });
  controls.addEventListener('change', requestFrame);
  subscribeIncident(requestFrame);
  subscribe(value=>{data=value;});
  onEnvironmentChange(requestFrame);
  window.setInterval(()=>{if(active&&(mode==='surface'||interior)&&!document.hidden)requestFrame();},40);
  for(const button of cameraChoices)button.addEventListener('click',()=>{
    const choice=button.dataset.camera;
    if(['fly','walk','waterwalk','tunnelwalk','junctionwalk','cruise'].includes(choice)){
      requestedCamera=choice;selected=null;setButtons(null);navigation.begin(choice,choice==='cruise'?cruiseRoute.value:undefined);
    }else if(choice==='overview')twinUI.enterCore(true);
    else {
      altitudeExpanded=['high','top','city','transport','lakeExpress'].includes(choice);
      orient(choice);
    }
  });
  cruisePause.addEventListener('click',()=>navigation.pause());
  document.querySelector('#cruise-stop').addEventListener('click',twinUI.overview);
  cruiseRoute.addEventListener('change',()=>navigation.begin('cruise',cruiseRoute.value));
  document.querySelector('#cruise-speed').addEventListener('change',event=>navigation.setSpeed(Number(event.target.value)));
  cameraLabels.addEventListener('change',()=>{
    information.checked=cameraLabels.checked;twinUI.labels(cameraLabels.checked);
  });
  information.checked=cameraLabels.checked;
  information.addEventListener('change',()=>{
    cameraLabels.checked=information.checked;twinUI.labels(information.checked);
  });
  displayQuality.addEventListener('change',setQuality);
  shadowQuality.addEventListener('change',setShadows);
  captureButton.addEventListener('click',()=>{
    if(!active){captureStatus.hidden=false;captureStatus.textContent='请先返回城市总览';return;}
    captureStatus.hidden=true;
    captureButton.disabled=true;
    capturePending=true;requestFrame();
  });
  for (const button of viewButtons) {
    button.addEventListener('click', () => button.dataset.view==='overview'?twinUI.enterCore(true):orient(button.dataset.view));
  }
  for (const button of modeButtons) {
    button.addEventListener('click', () => twinUI.display(button.dataset.mode));
  }
  document.querySelector('#reset').addEventListener('click', twinUI.overview);
  window.addEventListener('keydown', event => {
    if (active && event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) {
      twinUI.overview();
    }
  });
  resize();
  setQuality();
  syncScene('surface');
  orient('city',false);
  status.hidden = true;
  return {
    ...twinUI,
    flyFromOverview(){
      twinUI.overview(()=>{
        requestedCamera='fly';
        const {position,target}=cameraPose(views.city);
        position.y=Math.min(position.y,1000);
        navigation.arrive(position,target,'fly');
      });
    },
    setActive(visible) {
      active = visible;
      navigation.setEnabled(visible);
      if (!active && frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      if (active) requestFrame();
    },
  };
}

let scenePromise;
export function getSceneControls() {
  return scenePromise ??= init();
}


