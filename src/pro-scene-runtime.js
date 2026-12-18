import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fire, garage, evacuation, video } from './pro-interiors.js';
import { water, electric, exhaust } from './pro-systems.js';
import { buildHistoryScene } from './pro-history.js';
import { disposeSceneObjects } from './pro-scene-kit.js';

const factories={fire,water,electric,exhaust,garage,evacuation,video,history:buildHistoryScene};

export function mountProfessionalScene(view,key,state,pick,history){
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.35));
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.18;
  view.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','独立三维专业监测场景');
  const scene=new T.Scene();
  scene.background=new T.Color(0x0b1522);
  scene.add(new T.HemisphereLight(0xd4e8ff,0x6f7486,2.05));
  const keyLight=new T.DirectionalLight(0xdbeaff,2.23); keyLight.position.set(4,18,14);scene.add(keyLight);
  const accent=new T.DirectionalLight(0x5cb4e6,.95);accent.position.set(-14,7,-12);scene.add(accent);
  const layout=factories[key](scene,history);
  const camera=new T.PerspectiveCamera(39,1,.18,185);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true; controls.dampingFactor=.12; controls.minDistance=10;controls.maxDistance=96;
  controls.maxPolarAngle=Math.PI/2-.055;
  function reset(){
    controls.target.fromArray(layout.target);
    const scale=Math.max(1,1.15/camera.aspect);
    camera.position.set(.66,.56,1).normalize().multiplyScalar(layout.distance*scale).add(controls.target);
    controls.update();
  }
  let width=1,height=1;
  const observer=new ResizeObserver(()=>{
    width=Math.max(1,view.clientWidth);height=Math.max(1,view.clientHeight);
    camera.aspect=width/height;camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    if(!interacted)reset();
  });
  observer.observe(view);
  let interacted=false; controls.addEventListener('start',()=>{interacted=true;});
  reset();
  const list=[];
  scene.traverse(object=>{
    if(!object.isMesh)return;
    if(object.userData.historySeries){list.push(object);return;}
    for(let parent=object;parent;parent=parent.parent)if(parent.userData.deviceId){list.push(object);break;}
  });
  const ray=new T.Raycaster();let down;
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',event=>{down=[event.clientX,event.clientY];});
  canvas.addEventListener('pointerup',event=>{
    if(!down||Math.hypot(event.clientX-down[0],event.clientY-down[1])>6)return;
    const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    if(layout.feeds&&x>width-Math.min(width*.39,270)-12&&y>height-Math.min(width*.39,270)/1.65-15)return;
    ray.setFromCamera(new T.Vector2(x/rect.width*2-1,1-y/rect.height*2),camera);
    const hit=ray.intersectObjects(list,false)[0];
    if(hit?.object.userData.historySeries&&hit.instanceId!==undefined){pick('day-'+(Math.floor(hit.instanceId/2)%7));return;}
    if(hit){ let item=hit.object;while(item&&!item.userData.deviceId)item=item.parent;if(item)pick(item.userData.deviceId); }
  });
  const selectedPin=new T.Mesh(new T.TorusGeometry(.56,.062,7,28),new T.MeshBasicMaterial({color:0x72daff}));
  selectedPin.rotation.x=-Math.PI/2;selectedPin.visible=false;scene.add(selectedPin);
  const feedTag=layout.feeds?document.createElement('div'):null;
  const offlineFeed=layout.feeds?document.createElement('div'):null;
  if(feedTag){
    feedTag.className='pro-feed-label';
    offlineFeed.className='pro-feed-offline';
    offlineFeed.textContent='模拟通道离线';
    offlineFeed.hidden=true;
    view.append(offlineFeed,feedTag);
  }
  const seen=new T.Vector3();
  let frame=0,previous=0;
  function draw(ms){
    frame=requestAnimationFrame(draw);
    if(document.hidden)return;
    const dt=Math.min(.055,(ms-(previous||ms))*.001);previous=ms;
    if(state.incident)state.elapsed=state.incident.elapsed;
    else if(state.running)state.elapsed+=dt;
    controls.update();
    layout.update?.(state.elapsed,state,dt);
    const selected=list.find(object=>{
      for(let item=object;item;item=item.parent)if(item.userData.deviceId===state.selected)return true;
      return false;
    });
    selectedPin.visible=Boolean(selected)&&key!=='history';
    if(selectedPin.visible){selected.getWorldPosition(seen);selectedPin.position.copy(seen).add(new T.Vector3(0,.48,0));}
    renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);renderer.render(scene,camera);
    if(layout.feeds){
      const feed=layout.feeds.get(state.selected)||layout.feeds.values().next().value;
      const w=Math.min(width*.39,270),h=w/1.65;
      const offline=state.channelOffline&&state.selected==='CAM-03';
      offlineFeed.hidden=!offline;
      if(offline){offlineFeed.style.width=w+'px';offlineFeed.style.height=h+'px';}
      const left=width-w-12,bottom=15;feed.aspect=w/h;feed.updateProjectionMatrix();
      if(!offline){
        renderer.setScissorTest(true);renderer.setScissor(left,bottom,w,h);renderer.setViewport(left,bottom,w,h);
        renderer.render(scene,feed);renderer.setScissorTest(false);
      }
      feedTag.textContent=state.selected+' · 模拟画面'+(offline?' · 离线':state.level===2&&state.selected==='CAM-02'?' · 火情关联':'');
    }
  }
  frame=requestAnimationFrame(draw);
  function dispose(){
    cancelAnimationFrame(frame);observer.disconnect();controls.dispose();
    disposeSceneObjects(scene);renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
  return {reset,dispose,history:layout.history};
}
