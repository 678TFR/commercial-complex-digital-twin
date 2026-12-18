import { capture } from './simulation-engine.js';
import { milestone } from './simulation-systems.js';
import { fixedStep } from './simulation-config.js';

export function recordOperations(run){
  run.operations.push({second:run.simulationTime,parameters:{...run.parameters},faults:{...run.faults}});
}
export function sealSimulation(run,message){
  milestone(run,'finish',message);
  capture(run);
  if(run.samples.at(-1)?.second!==run.simulationTime)run.samples.push(run.sample);
}
export function frameAt(run,time){
  if(!run)return null;
  const index=Math.max(0,Math.min(run.frames.length-1,Math.round(time/fixedStep)));
  const frame=run.frames[index];
  return {...frame,people:run.people,config:run.config,status:'replay',profile:run.profile};
}
export function downloadJson(data,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
export function makeReport(run,result,limitations){
  const {config,area,startedAt,triggered,logs,people,effects,samples}=run;
  return {id:run.id,type:run.name,area:area.label,floor:config.floor,
    externalEnvironment:run.externalEnvironment??null,
    initialParameters:{...config.parameters},initialFaults:{...config.faults},operations:run.operations,
    startedAt:new Date(startedAt).toISOString(),duration:run.simulationTime,result,
    device:triggered?.id??null,trigger:triggered?.label??'未触发',
    evacuations:{total:people,evacuated:Math.floor(run.evacuated),remaining:people-Math.floor(run.evacuated),route:effects.route},
    linkage:logs.filter(item=>['response','linkage-adjust','route'].includes(item.key)),timeline:[...logs],
    samples,limitations};
}
