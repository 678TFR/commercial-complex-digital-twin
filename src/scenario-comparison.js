import { createSimulation, stepSimulation } from './simulation-engine.js';
import { sealSimulation } from './simulation-recorder.js';
import { parameterPatch } from './simulation-config.js';

export function evaluateScenario(config,area){
  const run=createSimulation(config,config.faults,area);
  while(run.simulationTime<run.duration)stepSimulation(run);
  sealSimulation(run);
  return run;
}

// Both runs share source, volume, starting temperature and people. B can change measures and operation settings.
export function alternativeConfig(base,measures,faults){
  const {sprayDelay,sensitivity,evacDelay,...operationValues}=measures;
  return {...base,parameters:{...base.parameters,...parameterPatch(operationValues,true),...parameterPatch({sprayDelay,sensitivity,evacDelay})},
    faults:Object.fromEntries(Object.keys(base.faults).map(key=>[key,Boolean(faults[key])]))};
}

export function comparisonSummary(run){
  return {parameters:run.config.parameters,faults:run.config.faults,
    firstAlarm:run.triggered?.time??null,peakTemperature:Math.max(...run.frames.map(f=>f.temperature)),
    peakSmoke:Math.max(...run.frames.map(f=>f.smoke)),peakAffected:Math.max(...run.frames.map(f=>f.affected)),
    evacuated:Math.floor(run.evacuated),events:run.logs,samples:run.samples};
}
