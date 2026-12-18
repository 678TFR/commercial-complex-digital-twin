import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import {
  startIncident, resetIncident, configureIncident, advanceIncident, readIncident, setIncidentFault, incidentMetrics,
  pauseIncident, resumeIncident, stepIncident, stopIncident, stages, incidentAlarms, chooseArea,
} from '../src/incident-state.js';
import { snapshot, handleAlarm } from '../src/safety-data.js';
import { historyRecords, csvText } from '../src/pro-history.js';
import { reportDocument, exportReport } from '../src/incident-report.js';
import { pagesBase } from '../vite.config.js';
import { alternativeConfig, evaluateScenario } from '../src/scenario-comparison.js';
import { defaultParameters, fixedStep } from '../src/simulation-config.js';
import { frameAt } from '../src/simulation-recorder.js';

function stepUntil(time) {
  while (readIncident().run.elapsed + 1e-7 < time && readIncident().run.status === 'running') advanceIncident(.20);
}
function start(type, floor) {
  resetIncident();
  configureIncident({type,floor,parameters:defaultParameters({dining:58,electrical:24,vehicle:42}[type]),speed:1});
  for(const key of Object.keys(readIncident().draft.faults))setIncidentFault(key,false);
  assert(startIncident());
  return readIncident().run;
}

test('all three spaces compute and record stages from their own sensing and interlocks', () => {
  for (const [type,floor,region] of [['dining','1F','shopping'],['electrical','B1','concourse'],['vehicle','B3','parking']]) {
    const mission=start(type,floor);
    stepUntil(17);
    assert(mission.flame>.1 && mission.smoke>0);
    assert.equal(mission.area.region,region);
    assert.equal(snapshot().activeAlarms.filter(alarm=>alarm.id===mission.id).length,1);
    assert.equal(snapshot().deviceIndex[mission.area.device].status,'alert');
    stepUntil(30);
    assert(mission.effects.pump&&mission.effects.fan&&mission.effects.sprinkler);
    assert.equal(incidentMetrics('water')[0],Number(mission.effects.pressure.toFixed(2)));
    assert(mission.evacuated>0);
    stepUntil(75);
    assert.deepEqual(Object.keys(mission.milestones).sort(),stages.map(([key])=>key).sort());
    assert.equal(mission.summary.duration,75);
    assert.equal(mission.summary.floor,floor);
    assert.equal(incidentAlarms().find(alarm=>alarm.id===mission.id).handling,'resolved');
    assert(historyRecords(snapshot().alarms).some(row=>row.source.includes(mission.id)));
    assert(reportDocument(mission.summary).includes(mission.area.label));
  }
});

test('pause, faults, forced stop and reset preserve shared effects and report', () => {
  const mission=start('dining','2F');
  setIncidentFault('detector',true);
  stepUntil(16);
  assert.equal(mission.triggered,null);
  assert(snapshot().deviceIndex[mission.area.device].online===false);
  stepUntil(24);
  assert.equal(mission.triggered.id,'FA-04');
  assert.equal(mission.effects.pressure,.612);
  const t=mission.elapsed;
  assert(pauseIncident());
  const frozen=mission.sample;
  advanceIncident(1);
  assert.equal(mission.elapsed,t);
  assert.equal(mission.sample,frozen);
  assert(stepIncident());
  assert.equal(mission.elapsed,t+fixedStep);
  setIncidentFault('pressure',true);
  assert.equal(incidentMetrics('water')[0],.21);
  assert.equal(mission.effects.sprinkler,true);
  setIncidentFault('pump',true);
  setIncidentFault('fan',true);
  setIncidentFault('exit',true);
  assert.equal(mission.effects.pump,false);
  assert.equal(mission.effects.sprinkler,false);
  assert.equal(mission.effects.fan,false);
  assert.equal(incidentMetrics('evacuation')[2],1);
  assert.equal(snapshot().deviceIndex['WT-02'].online,false);
  handleAlarm(mission.id,'acknowledged');
  assert.equal(incidentAlarms().find(item=>item.id===mission.id).handling,'acknowledged');
  assert(resumeIncident());
  stepUntil(31);
  assert(stopIncident());
  assert.equal(mission.summary.result,'stopped');
  assert(mission.summary.timeline.some(event=>event.key==='fault'));
  assert(mission.summary.evacuations.remaining>0);
  resetIncident();
  assert.equal(readIncident().run,null);
  assert(readIncident().archive.some(item=>item.id===mission.id));
  assert.equal(readIncident().draft.parameters.ignition,25);
});

test('source, ventilation, sprinkler and partition settings produce different state trajectories', () => {
  const mission=start('dining','1F');
  const base=mission.config,area=mission.area;
  const normal=evaluateScenario(base,area);
  const peak=(run,read)=>Math.max(...run.frames.map(read));
  const stronger=evaluateScenario({...base,parameters:{...base.parameters,ignition:80}},area);
  assert(normal.frames[1].fire<stronger.frames[1].fire);
  assert(peak(normal,f=>f.temperature)<peak(stronger,f=>f.temperature));
  const fault=alternativeConfig(base,{ignition:80,occupants:150},{...base.faults,fan:true});
  assert.equal(fault.parameters.ignition,base.parameters.ignition);
  assert.equal(fault.parameters.occupants,base.parameters.occupants);
  const withoutFan=evaluateScenario(fault,area);
  assert.deepEqual(normal.frames[0].zones,withoutFan.frames[0].zones);
  assert(peak(normal,f=>f.zones[1].smoke)<peak(withoutFan,f=>f.zones[1].smoke));
  assert(peak(normal,f=>f.affected)<peak(withoutFan,f=>f.affected));
  assert(frameAt(normal,25).effects.fan&&!frameAt(withoutFan,25).effects.fan);
  const separated=evaluateScenario(alternativeConfig(base,{connected:0},base.faults),area);
  assert(separated.frames.every(f=>f.zones[1].smoke===0&&f.exchanges.every(x=>x===0)));
  const dry=evaluateScenario(alternativeConfig(base,{sprinkler:0},base.faults),area);
  assert(dry.frames.every(f=>!f.effects.sprinkler));
  assert(peak(dry,f=>f.fire)>peak(normal,f=>f.fire));
  assert(normal.frames.some(f=>f.effects.sprinkler&&f.fire>0));
  assert.deepEqual(evaluateScenario(base,area).frames,normal.frames);
  assert.deepEqual(evaluateScenario(base,area).logs,normal.logs);
  assert.equal(normal.frames.at(-1).second,75);
  stopIncident();
});

test('live edits preserve the solver state and scheduler cadence does not change the outcome', () => {
  let run=start('vehicle','B2');
  stepUntil(25);
  assert(run.effects.fan&&run.effects.sprinkler);
  const old=run.sample;
  configureIncident({speed:5,parameters:{sprinkler:0,fanLevel:0,ignition:80,ambient:10}});
  assert.equal(run.sample.second,old.second);
  assert.equal(run.fire,old.fire);
  assert(!run.effects.fan&&!run.effects.sprinkler);
  assert.equal(run.operations.length,1);
  assert.equal(run.parameters.ignition,run.config.parameters.ignition);
  advanceIncident(.04);
  assert.equal(run.elapsed,25.2);
  assert(run.fire>old.fire);
  assert(incidentMetrics('garage')&&incidentMetrics('exhaust')&&incidentMetrics('video'));
  resetIncident();
  assert.equal(readIncident().draft.parameters.sprinkler,1);
  assert.equal(readIncident().draft.parameters.fanLevel,75);
  run=start('dining','1F');
  const reference=evaluateScenario(run.config,chooseArea(run.config));
  configureIncident({speed:5});
  for(let i=0;run.status==='running';i++)advanceIncident([.021,.13,.19,.071][i%4]);
  assert.deepEqual(run.frames,reference.frames);
});

test('GitHub Pages computes root and repository subpath, local build stays relative', () => {
  assert.equal(pagesBase({}), './');
  assert.equal(pagesBase({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sample/safety-demo'}), '/safety-demo/');
  assert.equal(pagesBase({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sample/sample.github.io'}), '/');
  assert.equal(pagesBase({PAGES_BASE_PATH:'/training/'}), '/training/');
});

test('HTML and JSON downloads contain the same report and history CSV carries its ID', async () => {
  const mission=start('vehicle','B2');
  stepUntil(30);
  stopIncident();
  const downloaded=[];
  globalThis.document={createElement:()=>({click(){downloaded.push([this.download,resolveObjectURL(this.href)]);}})};
  try {
    exportReport(mission.summary,'html');
    exportReport(mission.summary,'json');
  } finally {
    delete globalThis.document;
  }
  const [[htmlName,html],[jsonName,json]]=downloaded;
  assert(htmlName.startsWith(mission.id)&&htmlName.endsWith('.html'));
  assert(jsonName.startsWith(mission.id)&&jsonName.endsWith('.json'));
  assert((await html.text()).includes(mission.id));
  assert.deepEqual(JSON.parse(await json.text()),mission.summary);
  const rows=historyRecords(snapshot().alarms).filter(row=>row.incident===mission.id);
  assert.equal(rows.length,1);
  assert(csvText(rows).includes(mission.id));
});
