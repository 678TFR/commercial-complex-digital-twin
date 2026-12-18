import { defaultParameters, fields, fixedStep, parameterPatch, speeds } from './simulation-config.js';
import { createSimulation, stepSimulation, refreshOperations } from './simulation-engine.js';
import { record as recordEvent } from './simulation-systems.js';
import { makeReport, recordOperations, sealSimulation } from './simulation-recorder.js';
import { incidentEnvironment } from './environment-state.js';
const location = (id,label,region,device,view,anchor) => ({id,label,region,device,view,anchor});
export const scenarios = {
  dining:{name:'商业餐饮区火灾',short:'餐饮区',occupants:58,heat:1,levels:{
    '1F':[location('west','西翼餐饮区','shopping','IC-D1','surface',[-94,9,67]), location('atrium','中庭餐饮入口','atrium','IC-DA','surface',[10,8,64])],
    '2F':[location('upper','二层餐饮环廊','shopping','IC-D2','surface',[-91,15,65])],
    'B1':[location('b1-food','地下商业街餐饮区','concourse','IC-D0','b1',[-42,4.4,39])],
  }},
  electrical:{name:'配电室电气火灾',short:'配电室',occupants:24,heat:1.12,levels:{
    '12F':[location('tower-power','A 塔 12F 配电室','tower-a','IC-E12','surface',[-67,86,20])],
    '1F':[location('west-power','西翼配电室','shopping','IC-E1','surface',[-118,6,52])],
    'B1':[location('b1-power','B1 低压配电室','concourse','IC-E0','b1',[46,4.2,39])],
    'B2':[location('b2-power','B2 消防配电间','parking','IC-E2','b2',[-72,4.4,31])],
  }},
  vehicle:{name:'地下停车场车辆火灾',short:'停车场',occupants:42,heat:1.19,levels:{
    'B2':[location('b2-west','B2 西区车位','parking','IC-G2','b2',[-53,4.3,52])],
    'B3':[location('b3-east','B3 东区车位','parking','IC-G3','b3',[62,4.3,57])],
  }},
};
export const faultNames = {
  pump:'消防泵故障', pressure:'喷淋压力不足', fan:'排烟风机故障',
  detector:'探测器离线', exit:'西侧疏散出口不可用',
};
export const stages = [
  ['initial','事故初始化'],['ignition','火源出现'],['growth','火灾发展'],['alarm','探测器报警'],
  ['response','消防设施联动'],['evacuate','人员疏散'],['finish','事故结束及报告'],
];

export const disclaimer = '本项目所有监测、事故模拟和疏散结果仅用于教学演示，不可作为真实消防安全评价、工程计算或现场控制依据。';
export const incidentDetectors = Object.values(scenarios).flatMap(config=>Object.values(config.levels).flat())
  .map(area=>({id:area.device,name:area.label+'探测器',type:'事故演练探测器',family:'fire',
    region:area.region,view:area.view,anchor:area.anchor,position:area.label,reading:'待机正常',primary:true}));

const listeners = new Set();
const archive = [];
let run = null;
let counter = 0;
const blankFaults = () => Object.fromEntries(Object.keys(faultNames).map(key=>[key,false]));
function initialDraft(type='dining') {
  const floor=Object.keys(scenarios[type].levels)[0];
  return {type,floor,area:scenarios[type].levels[floor][0].id,speed:1,parameters:defaultParameters(scenarios[type].occupants),faults:blankFaults()};
}
let draft = initialDraft();
const round = value => Math.round(value*10)/10;

export const isIncidentActive = item => Boolean(item && ['running','paused'].includes(item.status));
export function chooseArea(config) {
  return scenarios[config.type].levels[config.floor].find(item=>item.id===config.area);
}
function notify(){for(const callback of listeners)callback(readIncident());}
export function subscribeIncident(callback){listeners.add(callback);return ()=>listeners.delete(callback);}
export function readIncident(){return {draft,run,archive};}


let accumulator=0;
function record(key,message){recordEvent(run,key,message);}
export function configureIncident(patch) {
  const speed=speeds.includes(patch.speed)?patch.speed:isIncidentActive(run)?run.speed:draft.speed;
  if(isIncidentActive(run)){
    const changes=parameterPatch(patch.parameters,true);
    const changed=Object.keys(changes).filter(key=>run.parameters[key]!==changes[key]);
    if(changed.length){
      Object.assign(run.parameters,changes);
      record('config',changed.map(key=>fields[key].label+' '+changes[key]+' '+fields[key].unit).join(' · '));
      refreshOperations(run);recordOperations(run);
    }
    run.speed=speed;
    notify();return;
  }
  const type=Object.hasOwn(scenarios,patch.type)?patch.type:draft.type;
  const changesType=type!==draft.type;
  const floors=scenarios[type].levels;
  const floor=Object.hasOwn(floors,patch.floor)?patch.floor:changesType?Object.keys(floors)[0]:draft.floor;
  const area=floors[floor].some(item=>item.id===patch.area)?patch.area:
    (changesType||floor!==draft.floor)?floors[floor][0].id:draft.area;
  const base=changesType?defaultParameters(scenarios[type].occupants):draft.parameters;
  const legacy=patch.intensity?{ignition:[10,25,45][patch.intensity-1]}:{};
  draft={...draft,type,floor,area,speed,
    parameters:{...base,...parameterPatch({...legacy,...patch.parameters})}};
  notify();
}
export function setIncidentFault(key,enabled) {
  if(!Object.hasOwn(faultNames,key))return;
  const on=Boolean(enabled);
  if(!isIncidentActive(run)){
    draft={...draft,faults:{...draft.faults,[key]:on}};
  }else if(run.faults[key]!==on){
    run.faults={...run.faults,[key]:on};
    record('fault',faultNames[key]+(on?' · 已注入':' · 已解除'));
    refreshOperations(run);recordOperations(run);
    if(Object.hasOwn(run.milestones,'evacuate')&&key==='exit')record('route','疏散路线调整为'+run.effects.route);
  }
  notify();
}
export function startIncident(now=Date.now()) {
  if(isIncidentActive(run))return false;
  const config=structuredClone(draft),area=chooseArea(config);
  run=createSimulation(config,config.faults,area);
  run.externalEnvironment=incidentEnvironment();
  Object.assign(run,{id:'INC-'+new Date(now).toISOString().slice(0,10).replaceAll('-','')+'-'+String(++counter).padStart(3,'0')+'-'+String(now).slice(-5),
    name:scenarios[config.type].name,startedAt:now,speed:config.speed,status:'running',summary:null,operations:[]});
  accumulator=0;
  for(const [key,on] of Object.entries(run.faults))if(on)record('fault',faultNames[key]+' · 初始注入');
  notify();return true;
}
export function pauseIncident(){
  if(run?.status!=='running')return false;
  run.status='paused';record('pause','模拟时钟暂停');notify();return true;
}
export function resumeIncident(){
  if(run?.status!=='paused')return false;
  run.status='running';record('resume','继续推进模拟时钟');notify();return true;
}
function finish(result){
  if(!isIncidentActive(run))return false;
  run.status=result;
  sealSimulation(run,result==='completed'?'模拟时间轴结束，生成事故报告':'操作员停止模拟，生成事故报告');
  run.summary=makeReport(run,result,disclaimer);
  archive.unshift(run);
  if(archive.length>30)archive.length=30;
  return true;
}
export function stopIncident(){if(finish('stopped')){notify();return true;}return false;}
export function resetIncident(){
  if(isIncidentActive(run))finish('stopped');
  run=null;accumulator=0;notify();
}
export function acknowledgeIncident(id){
  if(!isIncidentActive(run)||id!==run.id||!run.triggered||run.acknowledged)return false;
  run.acknowledged=true;record('ack','已确认模拟报警');notify();return true;
}
function step(){
  stepSimulation(run);
  if(run.simulationTime>=run.duration)finish('completed');
}
export function stepIncident(){
  if(run?.status!=='paused')return false;
  step();notify();return true;
}
export function advanceIncident(realSeconds){
  if(run?.status!=='running'||!Number.isFinite(realSeconds)||realSeconds<=0)return;
  accumulator+=Math.min(realSeconds,2)*run.speed;
  let stepped=false;
  while(accumulator+1e-9>=fixedStep&&run.status==='running'){
    step();stepped=true;accumulator=Math.max(0,accumulator-fixedStep);
  }
  if(stepped)notify();
}

export function incidentAlarms() {
  const source=[...archive];
  if(isIncidentActive(run)&&run.triggered)source.unshift(run);
  return source.map(item=>({
    id:item.id,device:item.area.device,explicitRegion:item.area.region,specialty:'fire',incident:true,
    historyType:{dining:'fire',electrical:'electric',vehicle:'garage'}[item.config.type],
    status:item.triggered?'alert':'watch', title:item.name+' · '+item.config.floor+' '+item.area.label,
    reading:item.triggered?`${item.activeAlarmCount} 个在警点位`:'教学演练结束',kind:'消防事故模拟',time:item.startedAt,
    simSecond:item.triggered?.time??null,
    handling:isIncidentActive(item)?(item.acknowledged?'acknowledged':'open'):'resolved',
  }));
}
export function incidentEffectsForDevices(item=run){
  if(!isIncidentActive(item))return [];
  const e=item.effects,triggered=Boolean(item.triggered),alarm=triggered?'alert':'normal';
  const sourceAlarm=item.sensors[0]?'alert':'normal';
  return [
    [item.area.device,item.faults.detector?'alert':sourceAlarm,item.faults.detector,item.faults.detector?'模拟离线':item.sensors[0]?'事故演练触发':'演练待机'],
    ['FA-01',item.faults.detector?'alert':sourceAlarm,item.faults.detector,item.faults.detector?'模拟离线':item.sensors[0]?'事故演练触发':'演练待机'],
    ['FA-02',item.sensors[1]?'alert':'normal',false,item.sensors[1]?'相邻区探测报警':'相邻区待机'],
    ['FA-03',item.sensors[2]?'alert':'normal',false,item.sensors[2]?'远端区探测报警':'远端区待机'],
    ['FA-04',alarm,false,triggered?'声光报警联动':'待机'],
    ['WT-02',item.faults.pump?'alert':'normal',item.faults.pump,item.faults.pump?'模拟故障':e.pump?'联动运行':'待机'],
    ['WT-05',item.faults.pressure?'watch':item.faults.pump?'alert':'normal',false,e.pressure.toFixed(2)+' MPa'],
    ['WT-06',item.faults.pressure?'watch':item.faults.pump?'alert':'normal',false,e.sprinkler?'联动喷水':'未开启'],
    ['EXH-01',item.faults.fan?'alert':'normal',item.faults.fan,item.faults.fan?'模拟故障':e.fan?'联动运行':'待机'],
    ['EXH-02',item.faults.fan?'watch':'normal',false,e.valve],
    ['EV-01',item.faults.exit?'alert':'normal',false,item.faults.exit?'出口不可用':'通行可用'],
    ['CAM-02',alarm,false,triggered?'事故画面已联动':'监控待机'],
  ];
}
export function incidentMetrics(key,item=run){
  if(!isIncidentActive(item))return null;
  return metricsAt(key,item.sample,item);
}
export function metricsAt(key,frame,item){
  if(!frame)return null;
  const e=frame.effects;
  const byKey={
    fire:[round(frame.smoke/8),round(frame.temperature),frame.activeAlarmCount],
    water:[Number(e.pressure.toFixed(2)),e.sprinkler?round(e.pressure*43):0,round(Math.max(0,83-frame.waterUsed))],
    exhaust:[round(e.fanLevel*8.4),round(e.fanLevel*62),round(frame.zones[1].smoke)],
    evacuation:[item.people-Math.floor(frame.evacuated),Math.round(frame.progress),e.exits],
    video:[3,frame.triggered?1:0,24],
  };
  if(item.config.type==='vehicle')byKey.garage=[round(frame.temperature),round(13+frame.smoke*.69),round(frame.smoke)];
  if(item.config.type==='electrical')byKey.electric=[round(frame.temperature+frame.fire*6),round(28+frame.heat*245),round(56+frame.heat*30)];
  return byKey[key]??null;
}
