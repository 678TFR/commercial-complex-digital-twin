
import { moduleHeader } from './dashboard-pages.js';
import { panel } from './dashboard-widgets.js';
import {
  scenarios,faultNames,stages,disclaimer,readIncident,subscribeIncident,isIncidentActive,chooseArea,
  configureIncident,setIncidentFault,startIncident,pauseIncident,resumeIncident,stepIncident,stopIncident,resetIncident,
} from './incident-state.js';
import { durationFor, fields, fixedStep, flagFields, sections, speeds } from './simulation-config.js';
import { incidentReportBody,exportReport } from './incident-report.js';
import { stateLabels } from './environment-state.js';
import { downloadJson, frameAt } from './simulation-recorder.js';
import { metrics } from './simulation-monitoring.js';
import { alternativeConfig, comparisonSummary, evaluateScenario } from './scenario-comparison.js';
import './incident.css';

const phaseNames={running:'模拟进行中',paused:'已暂停',completed:'演练已结束',stopped:'已停止'};
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const option=(value,label)=>'<option value="'+escape(value)+'">'+escape(label)+'</option>';
const options=items=>items.map(([value,label])=>option(value,label)).join('');
const button=(id,text)=>'<button type="button" id="'+id+'">'+text+'</button>';
const metricOptions=options(Object.entries(metrics).map(([key,d])=>[key,d.label]));
const storageKey='teaching-fire-settings-v2';
let experiment=null;

function fieldControl(id,def,compare=false){
  const {label,unit,min,max,value,step,description,live}=def;
  const flags={door:['关闭','开启'],connected:['断开','连通'],sprinkler:['关闭','启用']};
  const attr=(compare?'data-compare-param':'data-sim-param')+'="'+id+'"';
  const control=flagFields.has(id)?'<select '+attr+'>'+options(flags[id].map((name,i)=>[i,name]))+'</select>':
    '<input '+attr+' type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" required>';
  const preset=id==='occupants'?'餐饮 58、配电 24、车库 42':flags[id]?.[value]??value;
  return '<label><span>'+label+(unit?'（'+unit+'）':'')+'</span>'+control+
    '<small>'+description+' '+(unit?'范围 '+min+'–'+max+'。':'')+(compare?'':' 默认 '+preset+'。'+(live?' 可在运行中调整。':' 运行中锁定。'))+'</small></label>';
}
function faultControls(compare=false){
  return Object.entries(faultNames).map(([id,name])=>'<label><input type="checkbox" data-'+(compare?'compare':'incident')+
    '-fault="'+id+'"><span>'+name+'</span></label>').join('');
}
function comparisonMarkup(){
  const adjustable=Object.entries(fields).filter(([key,f])=>f.live||['sprayDelay','sensitivity','evacDelay'].includes(key));
  return '<p class="muted">将当前初始设置设为 A，然后为 B 调整设备、通风或疏散措施。两组共享场景、火源、温度、体积和人数。</p>'+
    '<div class="incident-actions">'+button('compare-base','设为方案 A')+button('compare-run','计算 A / B')+
    button('compare-save','保存对比配置')+button('compare-load','载入对比配置')+button('compare-export','导出对比结果')+'</div>'+
    '<p id="compare-label" role="status"></p><details><summary>编辑方案 B 措施</summary><div class="compare-settings">'+
    adjustable.map(([key,d])=>fieldControl(key,d,true)).join('')+
    '</div><div class="incident-faults compare-faults">'+faultControls(true)+'</div></details>'+
    '<label class="incident-control-label">对比指标 <select id="compare-metric">'+metricOptions+'</select></label>'+
    '<div id="compare-chart" class="incident-chart"></div><div id="compare-summary"></div>'+
    '<div class="incident-replay"><label for="compare-time">对比时刻</label><input id="compare-time" type="range" min="0" max="0" step=".2" value="0">'+
    '<output id="compare-stamp">0.0 秒</output>'+button('compare-a','查看 A 三维')+button('compare-b','查看 B 三维')+'</div>';
}

export function mountSimulator(container,params) {
  const alias={fire:'dining',offline:'electrical',crowd:'dining'};
  const chosen=params.get('scenario');
  if(chosen&&!isIncidentActive(readIncident().run))configureIncident({type:alias[chosen]??chosen,floor:params.get('floor'),area:params.get('area')});
  const parameterGroups=Object.entries(sections).map(([name,entries],i)=>'<details '+(i===0?'open':'')+
    '><summary>'+name+'</summary><div class="incident-inputs">'+Object.entries(entries).map(([key,d])=>fieldControl(key,d)).join('')+'</div></details>').join('');
  const links=[['fire','火灾报警'],['water','消防给水'],['electric','电气火灾'],['exhaust','防排烟'],
    ['garage','地下停车场'],['video','视频监控'],['evacuation','人员疏散'],['history','历史分析']];
  container.innerHTML=moduleHeader('消防事故模拟与应急指挥平台','参数驱动仿真 · 分区烟温 · 设备联动 · 措施对比',
    '<a class="action-link" href="#/plans">应急预案 ›</a>')+'<p class="incident-disclaimer">'+disclaimer+'</p>'+
    '<div class="incident-grid"><div class="module-stack">'+
    panel('事故配置','<div class="incident-inputs">'+
      '<label>事故类型<select id="sim-type">'+options(Object.entries(scenarios).map(([id,s])=>[id,s.name]))+'</select></label>'+
      '<label>起火楼层<select id="sim-floor"></select></label><label>起火区域<select id="sim-area"></select></label>'+
      '<label>模拟速度<select id="sim-speed">'+options(speeds.map(speed=>[speed,speed+'×']))+'</select></label></div>'+
      '<div class="incident-actions">'+['开始','暂停','继续','单步推进','停止','重置'].map((name,i)=>button(
        ['sim-start','sim-pause','sim-resume','sim-step','sim-stop','sim-reset'][i],name)).join('')+'</div>'+
      '<div class="incident-actions">'+button('sim-save','保存参数')+button('sim-load','载入参数')+'</div><small id="sim-settings-status" role="status"></small>'+
      '<div class="incident-param-groups">'+parameterGroups+'</div>','','module-panel')+
    panel('设备故障与出口状态','<p class="muted">可在演练中切换。</p><div class="incident-faults">'+faultControls()+'</div>','','module-panel')+
    panel('专业联动','<div class="incident-links">'+links.map(([id,name])=>'<a href="#/pro/'+id+'">'+name+' ›</a>').join('')+'</div>','','module-panel')+
    '</div><div class="module-stack">'+
    panel('事故动态三维场景','<div class="incident-view" id="sim-view"></div><div class="incident-view-key"><span>火焰与热区</span><span>喷淋与气流</span><span>疏散路线</span></div><p id="sim-visual-status"></p>',
      '<div class="incident-cameras">'+button('sim-camera','全景')+button('sim-top','俯视')+button('sim-focus','聚焦火源')+'</div>','incident-visual')+
    panel('事故发展时间轴','<div class="incident-progress"><b id="sim-state">待开始</b><time id="sim-time"></time></div>'+
      '<progress id="sim-progress" value="0" aria-label="事故模拟时间"></progress>'+
      '<ol class="incident-stages">'+stages.map(([id,name])=>'<li data-stage="'+id+'"><span>'+name+'</span><time>—</time></li>').join('')+'</ol>'+
      '<div class="incident-replay"><label for="sim-replay-time">历史时刻</label><input id="sim-replay-time" type="range" min="0" max="0" step=".2" value="0">'+
      '<output id="sim-replay-label">—</output>'+button('sim-play-replay','播放回放')+button('sim-live','返回当前画面')+'</div>','','module-panel')+
    panel('实时监测曲线','<label class="incident-control-label">监测指标 <select id="sim-metric">'+metricOptions+'</select></label>'+
      '<div id="sim-chart" class="incident-chart"></div>','','module-panel')+
    '</div><div class="module-stack">'+
    panel('指挥态势','<div id="sim-kpis" class="incident-kpis"></div><div id="sim-systems" class="incident-systems"></div><p id="sim-external" class="muted"></p>','','module-panel')+
    panel('分区实时监测','<div id="sim-zones"></div>','','module-panel')+
    panel('模拟事件日志','<ol id="sim-logs" class="incident-log"></ol>','','module-panel')+
    '</div></div>'+
    panel('方案 A / B 对比实验',comparisonMarkup(),'','module-panel incident-report')+
    panel('事故总结报告','<div class="incident-report-controls"><label>选择报告 <select id="sim-report-select"></select></label>'+
      button('sim-report-play','查看报告回放')+button('sim-report-html','导出 HTML')+button('sim-report-json','导出 JSON')+
      '<span id="sim-export-status" role="status"></span></div><div id="sim-report"></div>','','module-panel incident-report');
  const $=selector=>container.querySelector(selector);
  const all=selector=>[...container.querySelectorAll(selector)];
  const checkpoints=all('[data-stage]');
  const paramInputs=all('[data-sim-param]');
  let scene=null,chart=null,compareChart=null,sceneFactory=null,disposed=false,sceneKey='';
  let selection=params.get('report')??'',archiveKey=null,logKey='',shownReport='',locationKey='';
  let replay=null,previewPlan=null,comparisonMoment=0,replayTimer=0,editingDraft=false;
  let latest=readIncident(),visible=null,lastSummary=null;
  const setValue=(element,value)=>{if(element.value!==String(value))element.value=String(value);};
  const set=(key,value)=>setValue($('#sim-'+key),value);
  const toggle=(key,disabled)=>{$('#'+key).disabled=Boolean(disabled);};
  function repaintScene(config){
    const key=config.type+'/'+config.floor+'/'+config.area;
    if(!sceneFactory||sceneKey===key)return;
    scene?.dispose();sceneKey=key;$('#sim-view').textContent='';
    try{scene=sceneFactory($('#sim-view'),config,()=>visible);}
    catch(error){console.error(error);$('#sim-view').textContent='三维场景不可用，仍可操作模拟数据和报告。';}
  }
  function reportFor(archive,run){
    const ids=archive.map(item=>item.id).join(',');
    if(ids!==archiveKey){
      const initial=archiveKey===null;
      archiveKey=ids;
      if(!archive.some(item=>item.id===selection)||(!initial&&run?.summary))selection=run?.summary?.id??archive[0]?.id??'';
      $('#sim-report-select').innerHTML=options([['','选择报告'],...archive.map(item=>[item.id,item.id+' · '+item.name])]);
      set('report-select',selection);
    }
    const item=archive.find(candidate=>candidate.id===selection);
    const report=item?.summary;
    if((report?.id??'')!==shownReport||!$('#sim-report').hasChildNodes()){
      shownReport=report?.id??'';
      $('#sim-report').innerHTML=report?incidentReportBody(report):'<p class="muted">演练结束或停止后生成报告。</p>';
    }
    toggle('sim-report-html',!report);toggle('sim-report-json',!report);
    toggle('sim-report-play',!report||isIncidentActive(run));
    return item;
  }
  function drawComparison(force=false){
    const base=experiment?.base;
    const a=experiment?.a,b=experiment?.b;
    const enabled=Boolean(a&&b),active=isIncidentActive(latest.run);
    for(const key of ['compare-run','compare-save'])toggle(key,!base);
    toggle('compare-export',!enabled);
    for(const key of ['compare-a','compare-b','compare-time'])toggle(key,!enabled||active);
    if(enabled){
      const cue=previewPlan?comparisonMoment:null;
      $('#compare-time').max=String(a.duration);
      setValue($('#compare-time'),comparisonMoment);
      $('#compare-stamp').textContent=comparisonMoment.toFixed(1)+' 秒';
      compareChart?.update({run:a,reference:b,metric:metrics[$('#compare-metric').value],cursor:cue});
    }else compareChart?.update({run:null,metric:metrics[$('#compare-metric').value]});
    if(lastSummary===experiment&&!force)return;
    lastSummary=experiment;
    const rows=[a,b].filter(Boolean).map((item,i)=>{
      const result=comparisonSummary(item);
      const pump=item.logs.find(event=>event.message==='消防泵 · 启动')?.second;
      const fan=item.logs.find(event=>event.message==='排烟风机 · 启动')?.second;
      const format=t=>t==null?'未触发':t.toFixed(1)+' 秒';
      return '<tr><th>'+['A','B'][i]+'</th><td>'+result.peakTemperature.toFixed(1)+'</td><td>'+result.peakSmoke.toFixed(1)+
        '</td><td>'+format(result.firstAlarm)+'</td><td>'+result.peakAffected+'</td><td>'+format(pump)+'</td><td>'+
        format(fan)+'</td><td>'+result.evacuated+'</td></tr>';
    });
    $('#compare-summary').innerHTML=rows.length?'<div class="table-wrap"><table><thead><tr><th>方案</th><th>峰值温度 °C</th><th>峰值烟雾</th>'+
      '<th>首个报警</th><th>最多受影响分区</th><th>泵启动</th><th>排烟启动</th><th>撤离人数</th></tr></thead><tbody>'+
      rows.join('')+'</tbody></table></div>':'';
  }
  function draw(state){
    latest=state;
    const {draft,run,archive}=state, active=isIncidentActive(run);
    const outside=run?.externalEnvironment;
    $('#sim-external').textContent=outside?`室外演示 · ${outside.weatherMode==='manual'?'手动天气模拟':stateLabels[outside.weather.source]} · 风 ${outside.weather.wind} km/h · 来向 ${outside.weather.direction}° · 雨 ${outside.weather.rain.toFixed(1)} mm/h。应急车辆按模拟道路速度行驶 400 米，教学估计 ${outside.arrivalSeconds} 秒。天气仅影响室外烟雾展示。`:'';
    const config=active?run.config:draft,p=active?run.parameters:draft.parameters;
    const location=config.type+'/'+config.floor;
    if(locationKey!==location){
      locationKey=location;
      $('#sim-floor').innerHTML=options(Object.keys(scenarios[config.type].levels).map(f=>[f,f]));
      $('#sim-area').innerHTML=options(scenarios[config.type].levels[config.floor].map(a=>[a.id,a.label]));
    }
    for(const key of ['type','floor','area']){toggle('sim-'+key,active);set(key,config[key]);}
    for(const input of paramInputs){
      const key=input.dataset.simParam;
      input.disabled=active&&!fields[key].live;
      if(document.activeElement!==input)setValue(input,p[key]);
    }
    set('speed',active?run.speed:draft.speed);
    all('[data-incident-fault]').forEach(input=>{input.checked=Boolean((active?run.faults:draft.faults)[input.dataset.incidentFault]);});
    toggle('sim-start',active);toggle('sim-pause',run?.status!=='running');
    toggle('sim-resume',run?.status!=='paused');toggle('sim-step',run?.status!=='paused');toggle('sim-stop',!active);
    toggle('sim-load',active);
    reportFor(archive,run);
    const plan=previewPlan?experiment?.[previewPlan]:null;
    const replayRun=replay?.run??null;
    const displayed=plan??replayRun??(editingDraft&&!active?null:run);
    const moment=plan?comparisonMoment:replayRun?replay.second:displayed?.simulationTime??0;
    visible=displayed?frameAt(displayed,moment):null;
    const e=visible?.effects, f=visible?.faults;
    const total=displayed?.duration??durationFor(p);
    $('#sim-state').textContent=plan?'方案 '+previewPlan.toUpperCase()+' 回看':replayRun?'事故回看':phaseNames[displayed?.status]??'待开始';
    $('#sim-time').textContent=moment.toFixed(1)+' / '+total+' 秒';
    const progress=$('#sim-progress');progress.max=total;progress.value=moment;
    const seek=$('#sim-replay-time');
    seek.max=String((replayRun??displayed)?.simulationTime??0);
    setValue(seek,replayRun?replay.second:Number(seek.max));
    seek.disabled=active||Boolean(plan)||!displayed;
    $('#sim-replay-label').textContent=replayRun?replay.second.toFixed(1)+' 秒':seek.disabled?'—':'选择时刻';
    toggle('sim-live',!plan&&!replayRun);
    toggle('sim-play-replay',active||Boolean(plan)||!displayed||displayed.simulationTime===0);
    $('#sim-play-replay').textContent=replayTimer?'暂停回放':'播放回放';
    const milestones=visible?.milestones??{};
    const current=Object.keys(milestones).at(-1);
    for(const node of checkpoints){
      const key=node.dataset.stage,has=Object.hasOwn(milestones,key);
      node.classList.toggle('done',has);node.classList.toggle('current',key===current);
      node.querySelector('time').textContent=has?'+'+milestones[key]+'s':'—';
    }
    const values=[
      ['局部温度',(visible?.temperature??p.ambient).toFixed(1)+' °C'],['烟雾指数',(visible?.smoke??0).toFixed(1)],
      ['火源强度',((visible?.fire??0)*100).toFixed(1)],['喷淋压力',(e?.pressure??0).toFixed(2)+' MPa'],
      ['当前 / 累计报警',(visible?.activeAlarmCount??0)+' / '+(visible?.alarms??0)],['受影响分区',(visible?.affected??0)+' / 3'],
      ['已撤离',Math.floor(visible?.evacuated??0)+' / '+(visible?.people??p.occupants)+' 人'],['排烟水平',(visible?.fan??0).toFixed(0)+' %'],
    ];
    $('#sim-kpis').innerHTML=values.map(([name,value])=>'<div><span>'+name+'</span><strong>'+value+'</strong></div>').join('');
    const systems=[
      ['探测器',f?.detector?'主点离线 / '+(visible.triggered?'已有报警':'备用点待命'):visible?.triggered?'有报警':'待机',f?.detector],
      ['消防泵',f?.pump?'故障':e?.pump?'运行':'待机',f?.pump],
      ['喷淋',visible?.parameters.sprinkler===0?'关闭':e?.sprinkler?(e.pressure<.3?'低压喷水':'喷水'):'待机',f?.pressure],
      ['排烟',f?.fan?'故障':e?.fan?'运行 / 阀门开启':'待机',f?.fan],
      ['疏散',e?.route??'等待开始',f?.exit],
    ];
    $('#sim-systems').innerHTML=systems.map(([name,value,warn])=>'<div><span>'+name+'</span><b class="'+
      (warn?'watch':'normal')+'">'+value+'</b></div>').join('');
    $('#sim-zones').innerHTML=visible?'<div class="table-wrap"><table><thead><tr><th>分区</th><th>°C</th><th>烟雾指数</th></tr></thead><tbody>'+
      visible.zones.map(z=>'<tr><td>'+z.label+'</td><td>'+z.temperature.toFixed(1)+'</td><td>'+z.smoke.toFixed(1)+'</td></tr>').join('')+
      '</tbody></table></div><p class="muted">分区交换率（指数·m³/s） '+visible.exchanges.map(x=>x.toFixed(0)).join(' / ')+'</p>':
      '<p class="muted">开始后显示三个分区的温度、烟雾与交换率。</p>';
    const logs=(displayed?.logs??[]).filter(item=>item.second<=moment);
    const key=(displayed?.id??previewPlan??'')+'/'+logs.length+'/'+(logs.at(-1)?.message??'');
    if(logKey!==key||!$('#sim-logs').hasChildNodes()){
      logKey=key;$('#sim-logs').innerHTML=logs.length?logs.slice().reverse().map(item=>'<li><time>+'+item.second+
        's</time><span>'+escape(item.message)+'</span></li>').join(''):'<li>启动后记录计算事件。</li>';
    }
    const sceneConfig=displayed?.config??config;
    $('#sim-visual-status').textContent=sceneConfig.floor+' · '+chooseArea(sceneConfig).label+' · '+moment.toFixed(1)+' 模拟秒';
    repaintScene(sceneConfig);
    chart?.update({run:displayed,metric:metrics[$('#sim-metric').value],cursor:plan||replayRun?moment:null});
    drawComparison();
  }
  function compareInputs(config){
    all('[data-compare-param]').forEach(input=>setValue(input,config.parameters[input.dataset.compareParam]));
    all('[data-compare-fault]').forEach(input=>{input.checked=Boolean(config.faults[input.dataset.compareFault]);});
  }
  function comparisonDraft(){
    const measures=Object.fromEntries(all('[data-compare-param]').map(input=>[input.dataset.compareParam,Number(input.value)]));
    const faults=Object.fromEntries(all('[data-compare-fault]').map(input=>[input.dataset.compareFault,input.checked]));
    return alternativeConfig(experiment.base,measures,faults);
  }
  function change(event){
    const input=event.target,{id,value,dataset,checked}=input;
    if(dataset.incidentFault)setIncidentFault(dataset.incidentFault,checked);
    if(dataset.simParam){
      if(!input.checkValidity()){input.reportValidity();return;}
      editDraft();
      configureIncident({parameters:{[dataset.simParam]:Number(value)}});
      setValue(input,(isIncidentActive(latest.run)?latest.run.parameters:latest.draft.parameters)[dataset.simParam]);
    }
    if(['sim-type','sim-floor','sim-area'].includes(id)){editDraft();configureIncident({[id.slice(4)]:value});}
    if(id==='sim-speed')configureIncident({speed:Number(value)});
    if(id==='sim-report-select'){selection=value;$('#sim-export-status').textContent='';draw(readIncident());}
    if(id==='sim-metric'||id==='compare-metric')draw(readIncident());
  }
  function seek(event){
    const input=event.target;
    if(input.type==='number'&&input.dataset.simParam&&input.checkValidity()){
      editDraft();
      configureIncident({parameters:{[input.dataset.simParam]:Number(input.value)}});
    }
    if(event.target.id==='sim-replay-time'){
      const item=replay?.run??latest.run;
      if(item&&!isIncidentActive(latest.run)){haltReplay();replay={run:item,second:Number(event.target.value)};previewPlan=null;draw(latest);}
    }
    if(event.target.id==='compare-time'){
      comparisonMoment=Number(event.target.value);draw(latest);
    }
  }
  function haltReplay(){clearInterval(replayTimer);replayTimer=0;}
  function editDraft(){
    if(isIncidentActive(latest.run))return;
    haltReplay();editingDraft=true;replay=null;previewPlan=null;
  }
  function toggleReplay(){
    if(replayTimer){haltReplay();draw(latest);return;}
    const item=replay?.run??latest.run;
    if(!item||!item.simulationTime||isIncidentActive(item))return;
    if(!replay||replay.second>=item.simulationTime)replay={run:item,second:0};
    let tick=Math.round(replay.second/fixedStep);
    replayTimer=setInterval(()=>{
      const frame=item.frames[++tick];
      if(!frame){haltReplay();draw(latest);return;}
      replay.second=frame.second;
      if(replay.second>=item.simulationTime)haltReplay();
      draw(latest);
    },fixedStep*1000);
    draw(latest);
  }
  function saveSettings(){
    try{localStorage.setItem(storageKey,JSON.stringify(latest.draft));$('#sim-settings-status').textContent='初始参数已保存在当前浏览器。';}
    catch{$('#sim-settings-status').textContent='浏览器未允许保存。';}
  }
  function loadSettings(){
    try{
      const value=JSON.parse(localStorage.getItem(storageKey));
      if(!value)throw new Error('missing');
      editDraft();configureIncident(value);
      for(const [key,on] of Object.entries(value.faults??{}))setIncidentFault(key,on);
      $('#sim-settings-status').textContent='已载入初始参数。';
    }catch{$('#sim-settings-status').textContent='当前浏览器没有可用的参数配置。';}
  }
  function click(event){
    const id=event.target.closest('button')?.id;
    if(id==='sim-start'||id==='compare-base'||id==='sim-save'){
      const invalid=paramInputs.find(input=>!input.checkValidity());
      if(invalid){invalid.closest('details').open=true;invalid.reportValidity();return;}
      const parameters=Object.fromEntries(paramInputs.map(input=>[input.dataset.simParam,Number(input.value)]));
      if(!isIncidentActive(latest.run))configureIncident({parameters});
    }
    if(id==='sim-start'){haltReplay();editingDraft=false;previewPlan=null;replay=null;startIncident();}
    if(id==='sim-pause')pauseIncident();
    if(id==='sim-resume')resumeIncident();
    if(id==='sim-step')stepIncident();
    if(id==='sim-stop')stopIncident();
    if(id==='sim-reset'){haltReplay();editingDraft=false;previewPlan=null;replay=null;$('#sim-export-status').textContent='';resetIncident();}
    if(id==='sim-live'){haltReplay();previewPlan=null;replay=null;draw(latest);}
    if(id==='sim-play-replay')toggleReplay();
    if(id==='sim-save')saveSettings();
    if(id==='sim-load')loadSettings();
    if(['sim-camera','sim-top','sim-focus'].includes(id))scene?.reset({'sim-camera':'overview','sim-top':'top','sim-focus':'fire'}[id]);
    if(id==='sim-report-play'){
      const item=reportFor(latest.archive,latest.run);
      if(item&&!isIncidentActive(latest.run)){haltReplay();replay={run:item,second:0};previewPlan=null;draw(latest);
        $('#sim-view').scrollIntoView({block:'center'});}
    }
    if(id==='sim-report-html'||id==='sim-report-json'){
      const report=reportFor(latest.archive,latest.run)?.summary;
      if(report){exportReport(report,id.slice('sim-report-'.length));$('#sim-export-status').textContent='已生成 '+report.id+' 报告';}
    }
    if(id==='compare-base'){
      const base=structuredClone(latest.draft);
      experiment={base};previewPlan=null;comparisonMoment=0;compareInputs(base);
      $('#compare-label').textContent='基线 A · '+base.floor+' '+chooseArea(base).label+' · 已载入 B 编辑器';
      draw(latest);
    }
    if(id==='compare-run'&&experiment?.base){
      const invalid=all('[data-compare-param]').find(input=>!input.checkValidity());
      if(invalid){invalid.closest('details').open=true;invalid.reportValidity();return;}
      const base=experiment.base, bConfig=comparisonDraft(), area=chooseArea(base);
      experiment={base,bConfig,a:evaluateScenario(base,area),b:evaluateScenario(bConfig,area)};
      comparisonMoment=Math.min(experiment.a.duration,25);
      $('#compare-label').textContent='已完成两组计算。对比时刻同时应用于 A 和 B。';
      draw(latest);
    }
    if(id==='compare-save'&&experiment?.base){
      try{localStorage.setItem(storageKey+'-comparison',JSON.stringify({base:experiment.base,b:comparisonDraft()}));
        $('#compare-label').textContent='已保存 A / B 参数。';}
      catch{$('#compare-label').textContent='浏览器未允许保存对比配置。';}
    }
    if(id==='compare-load'){
      try{
        const saved=JSON.parse(localStorage.getItem(storageKey+'-comparison'));
        if(!saved?.base||!chooseArea(saved.base))throw new Error('missing');
        experiment={base:saved.base};previewPlan=null;comparisonMoment=0;compareInputs(saved.b);
        $('#compare-label').textContent='已载入 A / B 参数，可重新计算。';draw(latest);
      }catch{$('#compare-label').textContent='当前浏览器没有可用的对比配置。';}
    }
    if(id==='compare-export'&&experiment?.a){
      downloadJson({scenario:experiment.base.type,floor:experiment.base.floor,area:experiment.base.area,limitations:disclaimer,
        A:comparisonSummary(experiment.a),B:comparisonSummary(experiment.b)},'消防教学仿真-A-B对比.json');
    }
    if(['compare-a','compare-b'].includes(id)&&experiment?.a&&!isIncidentActive(latest.run)){
      haltReplay();previewPlan=id.at(-1);replay=null;draw(latest);$('#sim-view').scrollIntoView({block:'center'});
    }
  }
  if(experiment?.base){
    compareInputs(experiment.bConfig??experiment.base);
    $('#compare-label').textContent='基线 A · '+experiment.base.floor+' '+chooseArea(experiment.base).label;
  }
  container.addEventListener('change',change);container.addEventListener('click',click);container.addEventListener('input',seek);
  const unsubscribe=subscribeIncident(draw);draw(latest);
  import('./incident-scene.js').then(({mountIncidentScene})=>{
    if(disposed)return;sceneFactory=mountIncidentScene;draw(latest);
  }).catch(error=>{if(!disposed)$('#sim-view').textContent='无法加载三维事故场景。';console.error(error);});
  import('./incident-chart.js').then(({mountIncidentChart})=>{
    if(disposed)return;chart=mountIncidentChart($('#sim-chart'));compareChart=mountIncidentChart($('#compare-chart'));draw(latest);
  }).catch(error=>{if(!disposed)$('#sim-chart').textContent='无法加载监测曲线。';console.error(error);});
  return ()=>{disposed=true;haltReplay();container.removeEventListener('change',change);container.removeEventListener('click',click);
    container.removeEventListener('input',seek);unsubscribe();scene?.dispose();chart?.dispose();compareChart?.dispose();};
}
