import { clamp, durationFor, fixedStep, profiles, rounding } from './simulation-config.js';

import { equipmentState, milestone, record, updateActiveAlarms, updateEquipment, updateAlarms, updateEvacuation } from './simulation-systems.js';

export function refreshOperations(state){updateActiveAlarms(state);updateEquipment(state);capture(state);}
export function createSimulation(config,faults,area){
  const p={...config.parameters};
  const profile=profiles[config.type];
  const state={config,area,profile,parameters:p,faults:{...faults},simulationTime:0,elapsed:0,tick:0,duration:durationFor(p),
    zones:profile.zones.map((label,i)=>({label,volume:p.volume*[1,1.35,1.8][i],temperature:p.ambient,smoke:0,risk:0})),
    temperature:p.ambient,smoke:0,exchanges:[0,0],fire:0,flame:0,heat:0,evacuated:0,people:p.occupants,
    affected:0,alarmCount:0,activeAlarmCount:0,sensors:[false,false,false],triggered:null,spraySince:null,waterUsed:0,
    milestones:{},logs:[],frames:[],samples:[],acknowledged:false};
  state.effects=equipmentState(state);
  milestone(state,'initial');
  capture(state);
  return state;
}

// Airborne indicators are normalized teaching quantities. Exchange is balanced by volume across both ends.
function transport(state,q,roomTemperature){
  const {zones,profile,parameters:p,effects}=state;
  const source=zones[0];
  const heatRates=zones.map(z=>-(z.temperature-roomTemperature)*(.016+p.ventilation/z.volume));
  const smokeRates=zones.map(z=>-z.smoke*(.025+(p.ventilation+(p.door?3:0))/z.volume));
  heatRates[0]+=q*10.7*profile.heat*300/source.volume;
  smokeRates[0]+=q*5.9*profile.smoke*300/source.volume;
  if(effects.sprinkler)heatRates[profile.sprayZone]-=3.3*effects.pressure;
  if(effects.fan){
    zones.forEach((zone,i)=>{
      const draw=effects.fanLevel*(i===profile.fanZone?.23:.098)*300/zone.volume;
      smokeRates[i]-=zone.smoke*draw;
      heatRates[i]-=(zone.temperature-roomTemperature)*draw*.38;
    });
  }
  for(let i=0;i<2;i++){
    const left=zones[i],right=zones[i+1];
    const flow=p.connected?(p.door?44:6)*(i===1?.78:1):0;
    const exchange=flow*(left.smoke-right.smoke);
    const thermal=flow*.49*(left.temperature-right.temperature);
    state.exchanges[i]=exchange;
    heatRates[i]-=thermal/left.volume;heatRates[i+1]+=thermal/right.volume;
    smokeRates[i]-=exchange/left.volume;smokeRates[i+1]+=exchange/right.volume;
  }
  zones.forEach((zone,i)=>{
    zone.temperature=clamp(zone.temperature+heatRates[i]*fixedStep,roomTemperature,260);
    zone.smoke=clamp(zone.smoke+smokeRates[i]*fixedStep,0,100);
    zone.risk=clamp(Math.max((zone.temperature-roomTemperature)/95,zone.smoke/73),0,1);
  });
}

export function stepSimulation(state){
  const {parameters:p,profile}=state;
  state.simulationTime=state.elapsed=rounding(++state.tick*fixedStep,1);
  const t=state.simulationTime;
  if(t===fixedStep)milestone(state,'ignition');
  if(t>fixedStep&&t<p.burn&&state.fire>p.ignition/100+.025)milestone(state,'growth');
  // A slow approach to the growth or decay target preserves continuity when controls change.
  const growthTime=Math.min(t,p.burn);
  const phase=growthTime<7?growthTime*.52:3.64+(growthTime-7)*.85;
  const target=clamp((p.ignition+p.growth*phase)/100,0,1.75)*Math.exp(-Math.max(0,t-p.burn)*.18);
  const suppression=state.effects.sprinkler?1-state.effects.pressure*.76:1;
  const equilibrium=target*suppression;
  state.fire=t===fixedStep?p.ignition/100:state.fire+(equilibrium-state.fire)*Math.min(1,fixedStep*(state.effects.sprinkler?1.1:.70));
  transport(state,state.fire,p.ambient);
  updateAlarms(state);
  if(state.spraySince===null&&state.zones[profile.sprayZone].temperature-p.ambient>=profile.sprayRise&&p.sprinkler){
    state.spraySince=t;
    record(state,'spray-demand','喷淋热响应达到设定值，开始计时');
  }
  updateEquipment(state);
  updateEvacuation(state);
  state.temperature=state.zones[0].temperature;
  state.smoke=state.zones[0].smoke;
  state.flame=state.fire;
  state.heat=state.zones[0].risk;
  state.affected=state.zones.filter(zone=>zone.smoke>=4||zone.temperature-p.ambient>=12).length;
  if(state.effects.pump)state.waterUsed+=state.effects.pressure*fixedStep*.15;
  capture(state);
}

// Every frame is an exact solver timestamp used by charts, replay and 3D. Input changes replace the current snapshot.
export function capture(state){
  const frame={second:state.simulationTime,elapsed:state.elapsed,simulationTime:state.simulationTime,
    temperature:state.temperature,smoke:state.smoke,fire:state.fire,flame:state.flame,heat:state.heat,
    pressure:state.effects.pressure,fan:state.effects.fanLevel*100,alarms:state.alarmCount,
    affected:state.affected,evacuated:state.evacuated,progress:100*state.evacuated/state.people,
    zones:state.zones.map(zone=>({...zone})),effects:{...state.effects},faults:{...state.faults},parameters:{...state.parameters},
    triggered:state.triggered,milestones:{...state.milestones},activeAlarmCount:state.activeAlarmCount,
    exchanges:[...state.exchanges],waterUsed:state.waterUsed};
  if(state.frames.at(-1)?.second===frame.second)state.frames[state.frames.length-1]=frame;
  else state.frames.push(frame);
  if(state.samples.at(-1)?.second===frame.second)state.samples[state.samples.length-1]=frame;
  else if(state.tick%5===0)state.samples.push(frame);
  state.sample=frame;
  return frame;
}
