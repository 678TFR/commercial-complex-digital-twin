import { clamp, fixedStep } from './simulation-config.js';
const descriptions={initial:'初始化分区与设备',ignition:'设定火源开始释放热量与烟雾',growth:'火源进入增长阶段',
  response:'消防设备按监测条件联动',evacuate:'开始教学疏散',finish:'模拟时间轴结束'};
export function record(state,key,message){state.logs.push({second:state.simulationTime,key,message});}
export function milestone(state,key,message=descriptions[key]){
  if(Object.hasOwn(state.milestones,key))return;
  state.milestones[key]=state.simulationTime;
  record(state,key,message);
}
function sprinklerState(state){
  const {parameters:p,faults,simulationTime,spraySince}=state;
  const supply=p.supply/100*(faults.pressure ? .35 : 1);
  const demand=p.sprinkler&&spraySince!==null&&simulationTime-spraySince+1e-7>=p.sprayDelay;
  const pump=Boolean(demand&&!faults.pump);
  const pressure=demand?(pump?supply*.72:.04):0;
  return {demand,pump,pressure,sprinkler:pump&&pressure>=.08};
}
function ventilationState(state){
  const {parameters:p,faults,profile,zones,triggered}=state;
  const stopThreshold=state.effects?.fanDemand ? .55 : 1;
  const fanDemand=Boolean(triggered&&zones[profile.fanZone].smoke>=profile.fanSmoke*stopThreshold);
  const fanLevel=fanDemand&&!faults.fan?p.fanLevel/100:0;
  return {fan:fanLevel>0,fanLevel,fanDemand,valve:fanLevel?'开启':fanDemand?'隔离':'待机'};
}
export function equipmentState(state){
  const {demand,...supply}=sprinklerState(state);
  const extraction=ventilationState(state);
  return {...supply,...extraction,linked:Boolean(demand||extraction.fanDemand),
    exits:state.faults.exit?1:2,route:state.faults.exit?'东侧出口':'东西双出口'};
}
export function updateEquipment(state){
  const old=state.effects;
  state.effects=equipmentState(state);
  const e=state.effects;
  if(e.linked)milestone(state,'response');
  for(const [key,label] of [['pump','消防泵'],['sprinkler','喷淋'],['fan','排烟风机']]){
    if(old[key]!==e[key])record(state,'linkage-adjust',`${label} · ${e[key]?'启动':'停止'}`);
  }
}


export function updateAlarms(state){
  const {parameters:p,zones,sensors,faults}=state;
  zones.forEach((zone,i)=>{
    if(i===0&&faults.detector)return;
    const smokeLimit=(18-p.sensitivity*.135)*(1+i*.12);
    const heatLimit=(32-p.sensitivity*.19)*(1+i*.13);
    if(!sensors[i]&&(zone.smoke>=smokeLimit||zone.temperature-p.ambient>=heatLimit)){
      sensors[i]=true;
      const id=i===0?state.area.device:i===1?'FA-02':'FA-03';
      alarm(state,id,zone.label+'探测点');
    }
  });
  if(faults.detector&&!state.backup&&zones[0].smoke>=22-p.sensitivity*.14){
    state.backup=true;
    alarm(state,'FA-04',zones[0].label+'备用监测点');
  }
  updateActiveAlarms(state);
}
export function updateActiveAlarms(state){
  state.activeAlarmCount=state.sensors.filter((on,i)=>on&&(i!==0||!state.faults.detector)).length+Number(Boolean(state.backup));
}
function alarm(state,id,label){
  state.alarmCount++;
  const message=`${label} · ${id} 已触发`;
  if(!state.triggered){
    state.triggered={id,label,time:state.simulationTime};
    milestone(state,'alarm',message);
  }else record(state,'detector',message);
}
export function updateEvacuation(state){
  const {triggered,effects:e,parameters:p,zones}=state;
  if(!triggered||state.simulationTime-triggered.time+1e-7<p.evacDelay)return;
  milestone(state,'evacuate','开始教学疏散 · '+e.route);
  const visibility=clamp(1-(zones[1].smoke*.006+zones[2].smoke*.005),.25,1);
  state.evacuated=Math.min(state.people,state.evacuated+fixedStep*p.walking*e.exits*visibility*1.3);
}

