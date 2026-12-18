import * as T from 'three';
import { regions, riskStates } from './twin-data.js';
import { categoryNames, sceneDevices as monitors, snapshot, subscribe } from './safety-data.js';
import { coreName, objectTypes, plazaObject } from './scene-objects.js';
import { chooseObject, cityOverview, coreView, inspectCore, interiorZones } from './drilldown-state.js';
import { specialties } from './professional-config.js';
import { scenarios } from './incident-state.js';
import { environmentState,onEnvironmentChange } from './environment-state.js';
import { simulatedRoad, trafficLevels } from './traffic-service.js';

const regionIndex = new Map(regions.map(region => [region.id, region]));
const monitorIndex = new Map(monitors.map(monitor => [monitor.id, monitor]));
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function drillLink(region,mode){
  for(const [scenario,item] of Object.entries(scenarios))for(const [floor,areas] of Object.entries(item.levels)){
    const area=areas.find(a=>a.region===region&&(region!=='parking'||a.view===(mode==='b3'?'b3':'b2')&&a.id.startsWith('b')));
    if(area&&!(region==='parking'&&scenario==='electrical'))return '#/simulate?'+new URLSearchParams({scenario,floor,area:area.id});
  }
  return '#/simulate';
}

function option(value, text) {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = text;
  return element;
}

function token(root, className, text, callback) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.hidden = true;
  button.addEventListener('click', callback);
  root.append(button);
  return button;
}

export function mountTwinUI({ twin, camera, viewport, canvas, requestFrame, getMode, present, focus, orient, fitBounds, contextFocus, pickLocal, hasInterior }) {
  const areaSelect = document.querySelector('#region-select');
  const monitorSelect = document.querySelector('#monitor-select');
  const floorSelect = document.querySelector('#region-floor');
  const floorRow = document.querySelector('#floor-row');
  const panel = document.querySelector('#region-panel');
  const annotations = document.querySelector('#scene-annotations');
  const lookButtons = [...document.querySelectorAll('[data-look]')];
  const details = document.querySelector('#region-detail');
  const heading = document.querySelector('#region-name');
  const regionCode = document.querySelector('#region-code');
  const reading = document.querySelector('#monitor-reading');
  const levelLabel = document.querySelector('#region-level');
  const riskKey = document.querySelector('#risk-key');
  const dotLegend = document.querySelector('#monitor-status');
  const deviceCode = document.querySelector('#monitor-code');
  const deviceLocation = document.querySelector('#monitor-location');
  const readingPanel = document.querySelector('#monitor-details');
  const tools = document.querySelector('#twin-tools');
  const modeNote = document.querySelector('#mode-note');
  const cityCard=document.querySelector('#city-card');
  const cityProperties=document.querySelector('#city-card-properties');
  const hoverTag=document.querySelector('#scene-hover');
  const safety=document.querySelector('#core-safety');
  const entries=document.querySelector('#interior-entries');
  const depthLabel=document.querySelector('#scene-depth-label');
  const backButton=document.querySelector('#scene-depth-back');
  const coreButton=document.querySelector('#scene-depth-core');
  const trend=document.querySelector('#monitor-trend');
  const specialtyLink=document.querySelector('#monitor-specialty');
  const modeNav=document.querySelector('.modes');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let data = snapshot();
  let selected = '';
  let located = '';
  let digital = false;
  let labelsVisible = true;
  let timer = 0;
  let pointer = null;
  let citySelected=null, hoverId='', hoverFrame=0, safetyMarkup='';
  let state={...cityOverview}, deviceBack=null, currentOptions=null;
  const histories=new Map();
  const zoneIndex=new Map(interiorZones.map(zone=>[zone.id,zone]));
  const projected = new T.Vector3();
  const activeSensorPoints = [];

  areaSelect.append(option('complex','综合体总览'));
  for (const region of regions.filter(item=>item.id!=='plaza')) areaSelect.append(option(region.id, region.name));
  for (const [family, name] of Object.entries(categoryNames)) {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const monitor of monitors.filter(device => device.family === family&&device.region!=='plaza')) {
      group.append(option(monitor.id, monitor.id + ' · ' + monitor.name));
    }
    monitorSelect.append(group);
  }

  const labels = regions.map(region => ({
    region,
    node: token(annotations, 'scene-area-tag', region.name, () => select(region.id)),
  }));
  const pins = monitors.map(sensor => {
    const element = token(annotations, 'scene-sensor-pin', '', () => locate(sensor.id));
    element.style.setProperty('--state', '#' + riskStates[data.deviceIndex[sensor.id].status].color.toString(16).padStart(6, '0'));
    element.setAttribute('aria-label', '定位 ' + sensor.name);
    element.title = sensor.id + ' · ' + sensor.name;
    return { sensor, element };
  });
  const hint = token(annotations, 'scene-live-tag', '', () => {
    if (hint.dataset.monitor) locate(hint.dataset.monitor);
  });

  function useLook(enabled) {
    digital = enabled;
    twin.setLook(enabled);
    twin.annotations(showWorldAnnotations());
    for (const button of lookButtons) button.setAttribute('aria-pressed', String(button.dataset.look === (enabled ? 'digital' : 'real')));
    riskKey.hidden = !enabled||!state.selectedBuildingId;
    if (timer) window.clearInterval(timer);
    timer = enabled && !motion.matches
      ? window.setInterval(() => { if (!document.hidden) requestFrame(); }, 72)
      : 0;
    requestFrame();
  }

  function updatePanel() {
    const region = regionIndex.get(selected)??(selected==='complex'?{id:selected,name:coreName,detail:'双塔拱门、购物中心、会展中心与地下配套空间。'}:null);
    const sensor = data.deviceIndex[located];
    const zone=zoneIndex.get(state.selectedZoneId);
    areaSelect.value = selected;
    monitorSelect.value = located;
    panel.hidden = !region;
    readingPanel.hidden = !sensor;
    if (!region) return;
    heading.textContent = zone?.name??region.name;
    details.textContent = zone?'教学局部剖面 · 与综合体区域及设备台账关联。':
      currentOptions?'简化楼板 · 展示功能分区、公共走廊、消防通道及已配置设备。':region.detail;
    regionCode.textContent = region.id;
    levelLabel.textContent = state.selectedFloorId??(region.id === 'parking' ? 'B2 · B3' : region.view === 'b1' ? 'B1' : '地上区域');

    const floorOptions=region.floors?Array.from({length:region.floors},(_,i)=>(i+1)+'F'):region.id==='parking'?['B2','B3']:region.view==='b1'?['B1']:[];
    floorRow.hidden = !floorOptions.length;
    floorSelect.replaceChildren(option('', '选择标高'));
    for(const floor of floorOptions)floorSelect.append(option(floor,floor));
    floorSelect.value=state.selectedFloorId??'';
    updateEntries(zone);
    if (sensor) {
      const state = riskStates[sensor.status];
      dotLegend.style.setProperty('--state', '#' + state.color.toString(16).padStart(6, '0'));
      dotLegend.textContent = state.label;
      deviceCode.textContent = sensor.id + ' · ' + sensor.name;
      deviceLocation.textContent = sensor.position;
      reading.textContent = sensor.reading;
      const specialty=Object.keys(specialties).find(key=>specialties[key].devices.some(([id])=>id===sensor.id));
      const query=new URLSearchParams({device:sensor.id,region:sensor.region});
      if(state.selectedFloorId)query.set('floor',state.selectedFloorId);
      if(zone)query.set('zone',zone.id);
      specialtyLink.href='#/pro/'+(specialty??zone?.specialty??(sensor.region==='parking'?'garage':'fire'))+'?'+query;
      updateTrend(sensor);
    }
    updateSafety();
  }

  function updateSafety(){
    if(!selected)return;
    const aggregate=selected==='complex';
    const devices=aggregate?data.devices:data.devices.filter(device=>device.region===selected);
    const live=aggregate?data.activeAlarms:data.activeAlarms.filter(alarm=>alarm.region===selected);
    const fire=devices.filter(d=>d.family==='fire');
    const ready=fire.filter(d=>d.online&&d.status==='normal').length;
    const area=data.areas.find(a=>a.id===selected);
    const level=live.some(a=>a.status==='alert')||devices.some(d=>d.status==='alert')?'alert':
      live.length||devices.some(d=>d.status==='watch')?'watch':'normal';
    const metrics=[['综合体安全指数',data.safety.toFixed(1)],['监测设备',devices.length+' 台'],['当前报警',live.length+' 起'],
      ['消防设施正常',ready+' / '+fire.length+' 台'],['风险状态',riskStates[level].label]];
    if(area)metrics.push(['环境温度',area.temperature.toFixed(1)+' °C']);
    const incident=data.incident;
    const linked=incident&&['running','paused'].includes(incident.status)&&(aggregate||incident.area.region===selected);
    const scope=aggregate?'':'&region='+encodeURIComponent(selected);
    const specialty=selected==='parking'?'garage':selected==='tower-a'?'electric':'fire';
    const markup=`<p class="core-designation">核心综合体 · 消防监测模拟</p>
      <dl class="scene-safety-metrics">${metrics.map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <nav aria-label="核心区域业务入口"><a href="#/floors">楼层分布</a><a href="#/pro/${specialty}">专业监测</a><a href="#/monitor/fire">消防监测</a>
      <a href="#/alarms?state=active${scope}">报警记录</a><a href="${escape(drillLink(selected,getMode()))}">事故模拟</a></nav>
      ${linked?`<button type="button" data-scene-device="${escape(incident.area.device)}">定位当前演练</button>`:''}
      ${live.length?`<ul aria-label="当前报警设备">${live.slice(0,4).map(a=>`<li><button type="button" data-scene-device="${escape(a.device)}" title="定位报警设备">${escape(a.title)} ›</button></li>`).join('')}</ul>`:''}`;
    if(markup!==safetyMarkup){safetyMarkup=markup;safety.innerHTML=markup;}
  }

  function showCity(record){
    if(!record){overview();return;}
    if(record.objectType!==objectTypes.city)return;
    commit(chooseObject(state,record),null,()=>contextFocus(record),record);
  }
  function updateCityProperties(){
    const record=citySelected;
    if(!record)return;
    document.querySelector('#city-card-description').textContent=record.description==='虚构城市 · 演示数据'
      ? (record.properties?.['建筑用途']?`${record.zone}的${record.properties['建筑用途']}，用于呈现周边街区空间。`:'用于展示综合体周边的交通、公共空间及城市环境。')
      : record.description;
    const environment=environmentState();
    const road=environment.traffic.find(r=>r.id===record.id)??(record.traffic?simulatedRoad(record.traffic,environment.scenario):null);
    const traffic=road?{'道路态势':trafficLevels[road.status]+' · '+({simulated:'模拟',cached:'高德缓存',online:'高德'}[road.source]),'参考速度':`${road.speed} km/h`,
      ...(road.realRoad?{'映射道路':road.realRoad}:{})}:record.category.includes('道路')||record.category.includes('支路')?{'道路态势':'模拟 · 未纳入重点路段'}:{};
    cityProperties.replaceChildren(...Object.entries({'对象编号':record.id,'类型':record.category,'所在区域':record.zone,...record.properties,...traffic}).flatMap(([key,value])=>{
      const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value;return [dt,dd];
    }));
  }
  onEnvironmentChange(updateCityProperties);

  const depthNames={L0:'城市总览',L1:'综合体外观',L2:'楼层与区域',L3:'重点空间',L4:'设备详情'};
  function showWorldAnnotations(){return labelsVisible&&Boolean(state.selectedBuildingId)&&!currentOptions;}
  function commit(next,options,move,context=null){
    state=next;
    currentOptions=options;
    selected=state.regionId??'';
    located=state.selectedDeviceId??'';
    citySelected=context;
    Object.assign(viewport.dataset,state);
    const isCore=Boolean(state.selectedBuildingId);
    depthLabel.textContent=context?'L0 · 周边对象':state.viewLevel+' · '+depthNames[state.viewLevel];
    backButton.hidden=!isCore&&!context;
    coreButton.hidden=state.viewLevel==='L1';
    coreButton.textContent=isCore?'返回核心建筑':'进入核心建筑';
    tools.hidden=!isCore;
    modeNav.hidden=!isCore;
    riskKey.hidden=!digital||!isCore;
    hideHover();
    cityCard.hidden=!context;
    if(context){
      cityCard.dataset.objectId=context.id;
      document.querySelector('#city-card-name').textContent=context.name;
      updateCityProperties();
    }else delete cityCard.dataset.objectId;
    twin.highlightCity(context);
    twin.setSelection(selected,located);
    updatePanel();
    if(panel.scrollTop)panel.scrollTop=0;
    present(state.mode,options,move);
    twin.annotations(showWorldAnnotations()&&!hasInterior());
    requestFrame();
  }
  function overview(after){
    deviceBack=null;
    commit({...cityOverview,cameraMode:state.cameraMode},null,typeof after==='function'?after:()=>orient('city'));
  }
  function enterCore(reference=false){
    deviceBack=null;
    commit(coreView(state),null,()=>reference?orient('overview'):fitBounds(twin.boundsFor('complex'),{core:true}));
  }
  function display(mode){
    if(mode==='surface'){enterCore();return;}
    floorView(mode==='b1'?'concourse':mode==='section'?'complex':'parking',mode==='section'?null:mode.toUpperCase(),mode);
  }
  function select(id){
    if(!id){back();return;}
    if(id==='complex'){enterCore();return;}
    if(id==='plaza'){showCity(twin.sceneObject(plazaObject.id));return;}
    const region=regionIndex.get(id);
    if(region)floorView(id,region.view==='surface'?null:region.view.toUpperCase());
  }
  function zonesFor(region,floor){return interiorZones.filter(zone=>zone.region===region&&(!floor||zone.floor===floor));}
  function floorView(region,floor,modeOverride){
    const mode=modeOverride??(/^[Bb]/.test(floor??'')?floor.toLowerCase():regionIndex.get(region)?.view??'surface');
    const next=inspectCore(coreView(state),{level:'L2',regionId:region,mode,floor});
    const bounds=mode==='surface'&&floor?twin.floorBand(region,Number(floor.slice(0,-1))):null;
    const ids=new Set(zonesFor(region,floor).flatMap(zone=>zone.devices));
    if(bounds){
      for(const sensor of monitors){
        if(sensor.region===region&&sensor.anchor[1]>=bounds.min.y&&sensor.anchor[1]<bounds.max.y)ids.add(sensor.id);
      }
    }
    const options=bounds?{key:region+'/'+floor,bounds,floor,regionName:regionIndex.get(region).name,devices:[...ids]}:null;
    commit(next,options,()=>mode==='surface'?fitBounds(twin.boundsFor(region)):orient(mode));
  }
  function enterZone(zone,device=null){
    const mode=zone.floor.startsWith('B')?zone.floor.toLowerCase():'surface';
    const next=inspectCore(coreView(state),{level:device?'L4':'L3',regionId:zone.region,mode,floor:zone.floor,zone:zone.id,device});
    const options={key:zone.id,zone,devices:zone.devices,device};
    commit(next,options);
  }
  function locate(id,zoneId){
    if(!id){if(state.viewLevel==='L4')back();return;}
    const sensor=monitorIndex.get(id);
    if(!sensor)return;
    if(sensor.region==='plaza'){showCity(twin.sceneObject(plazaObject.id));return;}
    if(state.viewLevel!=='L4')deviceBack={state,options:currentOptions};
    const zone=zoneIndex.get(zoneId??state.selectedZoneId);
    if(zone?.devices.includes(id)){enterZone(zone,id);return;}
    if(currentOptions?.devices.includes(id)){
      const next=inspectCore(state,{level:'L4',regionId:selected,mode:state.mode,floor:state.selectedFloorId,device:id});
      commit(next,{...currentOptions,device:id});
      return;
    }
    const associated=interiorZones.find(item=>item.devices.includes(id));
    if(associated){enterZone(associated,id);return;}
    const mode=sensor.view;
    const next=inspectCore(coreView(state),{level:'L4',regionId:sensor.region,mode,floor:mode==='surface'?null:mode.toUpperCase(),device:id});
    commit(next,null,()=>focus(twin.monitorPosition(id),mode==='surface'?96:58));
  }
  function back(){
    if(state.viewLevel==='L4'&&state.selectedZoneId){enterZone(zoneIndex.get(state.selectedZoneId));return;}
    if(state.viewLevel==='L4'&&deviceBack?.state.viewLevel==='L2'){
      const previous=deviceBack.state;floorView(previous.regionId,previous.selectedFloorId,previous.mode);return;
    }
    if(state.viewLevel==='L3'){floorView(selected,state.selectedFloorId,state.mode);return;}
    if(state.viewLevel==='L2'||state.viewLevel==='L4'){enterCore();return;}
    overview();
  }
  function updateEntries(zone){
    entries.replaceChildren();
    const buttons=zone?zone.devices.map(id=>[data.deviceIndex[id]?.name??id,()=>locate(id)]):
      state.viewLevel==='L1'?interiorZones.map(item=>[item.floor+' '+item.name,()=>floorView(item.region,item.floor)]):
        zonesFor(selected,state.selectedFloorId).map(item=>[item.name,()=>enterZone(item)]);
    entries.hidden=!buttons.length;
    if(!buttons.length)return;
    const heading=document.createElement('strong');
    heading.textContent=zone?'空间设备':state.viewLevel==='L1'?'重点空间所在楼层':'进入重点空间';
    entries.append(heading);
    for(const [label,action] of buttons){
      const button=document.createElement('button');button.type='button';button.textContent=label;
      button.addEventListener('click',action);entries.append(button);
    }
  }
  function trackReadings(){
    for(const device of data.devices){
      const values=histories.get(device.id)??[];
      const now=Date.now();
      if(values.length&&now-values.at(-1).time<2200&&device.reading===values.at(-1).reading)continue;
      values.push({time:now,reading:device.reading,status:device.status});
      if(values.length>36)values.shift();
      histories.set(device.id,values);
    }
  }
  trackReadings();
  function updateTrend(device){
    const points=histories.get(device.id)??[];
    const numeric=points.map(point=>parseFloat(point.reading));
    const continuous=numeric.length>0&&numeric.every(Number.isFinite);
    const values=continuous?numeric:points.map(point=>['normal','watch','alert'].indexOf(point.status));
    const min=continuous?Math.min(...values):0,max=continuous?Math.max(...values):2;
    const marks=values.map((value,i)=>[4+i*172/Math.max(1,values.length-1),30-(value-min)*24/Math.max(.01,max-min)]);
    trend.innerHTML=`<span>${continuous?'本次会话读数历史':'本次会话状态历史'} · ${points.length} 点</span>
      <svg viewBox="0 0 180 34" role="img" aria-label="设备监测历史"><polyline points="${marks.map(p=>p.join(',')).join(' ')}"/>${marks.slice(-1).map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.5"/>`).join('')}</svg>`;
  }

  function screenPoint(world, width, height) {
    if (!world) return null;
    projected.copy(world).project(camera);
    if (projected.z < -1 || projected.z > 1 ||
      Math.abs(projected.x) > .97 || Math.abs(projected.y) > .97) return null;
    return { x: (projected.x * .5 + .5) * width, y: (.5 - projected.y * .5) * height };
  }

  function place(element, point) {
    element.hidden = !point;
    if (!point) return;
    element.style.left = Math.round(point.x) + 'px';
    element.style.top = Math.round(point.y) + 'px';
  }

  function project() {
    const height = viewport.clientHeight, width = viewport.clientWidth;
    annotations.hidden = !digital || !labelsVisible || !showWorldAnnotations() || hasInterior();
    activeSensorPoints.length = 0;
    if(annotations.hidden)return;
    if (!digital) return;
    const sceneRect = viewport.getBoundingClientRect();
    const blocked = [tools, panel, cityCard, riskKey, modeNote,depthLabel.parentElement].filter(node => !node.hidden && node.offsetWidth).map(node => {
      const bounds = node.getBoundingClientRect();
      return { left: bounds.left - sceneRect.left - 13, top: bounds.top - sceneRect.top - 11,
        right: bounds.right - sceneRect.left + 13, bottom: bounds.bottom - sceneRect.top + 11 };
    });
    function safe(point) {
      return point && point.y > 56 && point.y < height - 41 && point.x > 23 && point.x < width - 23 &&
        !blocked.some(box => point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom);
    }
    for (const { sensor, element } of pins) {
      const inScope=sensor.region!=='plaza'&&(selected==='complex'||sensor.region===selected);
      const screen = inScope&&twin.isVisible(sensor.view) ? screenPoint(twin.monitorPosition(sensor.id), width, height) : null;
      const point = safe(screen) && (sensor.primary || sensor.id === located) ? screen : null;
      place(element, point);
      if (point) activeSensorPoints.push({ ...point, id: sensor.id });
    }
    const occupied = [];
    const ordered = selected ? [...labels].sort((a, b) => Number(b.region.id === selected) - Number(a.region.id === selected)) : labels;
    for (const { region, node } of ordered) {
      const point = region.id==='metro'&&getMode()==='surface'?null:screenPoint(twin.regionAnchor(region.id), width, height);
      const fits = safe(point) && point.x > 53 && point.x < width - 53 &&
        !occupied.some(neighbor => Math.abs(neighbor.x - point.x) < 101 && Math.abs(neighbor.y - point.y) < 25) &&
        !activeSensorPoints.some(neighbor => Math.abs(neighbor.x - point.x) < 43 && Math.abs(neighbor.y - point.y) < 19);
      node.classList.toggle('is-selected', region.id === selected);
      place(node, fits ? point : null);
      if (fits) occupied.push(point);
    }
    const featured = located || monitors.find(sensor => sensor.featured && twin.isVisible(sensor.view))?.id;
    const device = data.deviceIndex[featured];
    const featurePoint = activeSensorPoints.find(point => point.id === featured);
    const direction = featurePoint && featurePoint.x > width * .64 ? -1 : 1;
    const hintPoint = featurePoint && { x: featurePoint.x + direction * 82, y: featurePoint.y - 33 };
    if (device) {
      hint.dataset.monitor = device.id;
      hint.textContent = device.name + ' · ' + device.reading;
      hint.style.setProperty('--state', '#' + riskStates[device.status].color.toString(16).padStart(6, '0'));
      hint.classList.toggle('is-left', direction < 0);
    }
    place(hint, safe(hintPoint) && hintPoint.x > 74 && hintPoint.x < width - 74 ? hintPoint : null);
  }

  areaSelect.addEventListener('change', () => select(areaSelect.value));
  monitorSelect.addEventListener('change', () => locate(monitorSelect.value));
  floorSelect.addEventListener('change', () => floorView(selected,floorSelect.value||null));
  document.querySelector('#region-close').addEventListener('click', back);
  document.querySelector('#city-close').addEventListener('click', () => showCity(null));
  backButton.addEventListener('click',back);
  coreButton.addEventListener('click',()=>enterCore());
  safety.addEventListener('click',event=>{
    const device=event.target.closest('[data-scene-device]')?.dataset.sceneDevice;
    if(device)locate(device);
  });
  document.querySelector('#monitor-recenter').addEventListener('click', () => locate(located));
  for (const button of lookButtons) button.addEventListener('click', () => useLook(button.dataset.look === 'digital'));
  motion.addEventListener('change', () => useLook(digital));
  canvas.addEventListener('pointerdown', event => {
    pointer = event.isPrimary && event.button === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    if(hoverFrame){cancelAnimationFrame(hoverFrame);hoverFrame=0;}
  });
  function coordinates(event){
    const rect=canvas.getBoundingClientRect();
    const locked=document.pointerLockElement===canvas;
    const px=locked?rect.width/2:event.clientX-rect.left,py=locked?rect.height/2:event.clientY-rect.top;
    return {px,py,x:px/rect.width*2-1,y:1-py/rect.height*2};
  }
  function hideHover(){
    if(hoverFrame){cancelAnimationFrame(hoverFrame);hoverFrame=0;}
    if(!hoverId)return;
    hoverId='';hoverTag.hidden=true;twin.hover(null);canvas.classList.remove('scene-pickable');requestFrame();
  }
  canvas.addEventListener('pointermove', event => {
    if(event.buttons){
      if(pointer&&Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>5)pointer=null;
      hideHover();return;
    }
    if(hoverFrame||event.pointerType==='touch')return;
    hoverFrame=requestAnimationFrame(()=>{
      hoverFrame=0;
      const {px,py,x,y}=coordinates(event);
      const localId=hasInterior()?pickLocal(x,y):null;
      const hit=hasInterior()?monitorIndex.get(localId):twin.pick(camera,x,y);
      if(!hit){hideHover();return;}
      if(hoverId!==hit.id){hoverId=hit.id;hoverTag.textContent=hit.name;if(!localId)twin.hover(hit);requestFrame();}
      hoverTag.hidden=false;
      hoverTag.style.left=Math.max(8,Math.min(px+15,viewport.clientWidth-160))+'px';
      hoverTag.style.top=Math.max(8,py-31)+'px';
      canvas.classList.add('scene-pickable');
    });
  });
  canvas.addEventListener('pointerleave',hideHover);
  canvas.addEventListener('pointercancel', () => { pointer = null;hideHover(); });
  canvas.addEventListener('pointerup', event => {
    const origin = pointer;
    pointer = null;
    if (!origin || event.pointerId !== origin.id || Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 5) return;
    const {px,py,x,y}=coordinates(event);
    if(hasInterior()){
      const id=pickLocal(x,y);if(id)locate(id);
      return;
    }
    const device = activeSensorPoints.find(point => Math.hypot(point.x - px, point.y - py) <= 10);
    if (device) locate(device.id);
    else {
      const hit=twin.pick(camera,x,y);
      if(hit?.objectType===objectTypes.core){
        if(!state.selectedBuildingId||hit.id==='complex')enterCore();
        else if(getMode()==='surface')select(hit.id);
        else if(hit.id!==selected)select(hit.id);
      }else if(hit?.objectType===objectTypes.city)showCity(hit);
    }
  });
  window.addEventListener('keydown', event => {
    if(event.key==='Escape'&&viewport.dataset.cameraMode==='orbit'&&viewport.offsetWidth&&(selected||citySelected))back();
  });

  subscribe(next => {
    data = next;
    trackReadings();
    for (const { sensor, element } of pins) {
      const state = riskStates[data.deviceIndex[sensor.id].status];
      element.style.setProperty('--state', '#' + state.color.toString(16).padStart(6, '0'));
    }
    const monitor = data.deviceIndex[located];
    if (monitor) {
      const state = riskStates[monitor.status];
      dotLegend.textContent = state.label;
      dotLegend.style.setProperty('--state', '#' + state.color.toString(16).padStart(6, '0'));
      reading.textContent = monitor.reading;
      updateTrend(monitor);
    }
    updateSafety();
    requestFrame();
  });
  Object.assign(viewport.dataset,state);
  tools.hidden=true;modeNav.hidden=true;
  return { project, locate, select, display, overview, enterCore, look: useLook,showWorldAnnotations,
    panelOffset(width){
      if(width<480)return 0;
      const sidePanel=citySelected?cityCard:state.selectedBuildingId?panel:null;
      return sidePanel?.offsetWidth?Math.min(width*.17,(sidePanel.offsetWidth+12)*.47):0;
    },
    selectedDevice:()=>located,
    cameraChanged(mode){state={...state,cameraMode:mode};},
    interiorFailed(error){console.error(error);enterCore(true);depthLabel.textContent='局部空间加载失败 · 已返回核心建筑';},
    labels(visible){labelsVisible=visible;twin.annotations(showWorldAnnotations()&&!hasInterior());requestFrame();}, animate: ms => twin.animate(motion.matches ? 0 : ms) };
}

