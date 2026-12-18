import { specialties } from './professional-config.js';
import { setTrainingFault, trainingFault, updateTrainingReading, snapshot, subscribe, formatTime, regionNames } from './safety-data.js';
import { moduleHeader } from './dashboard-pages.js';
import { panel, stateTag } from './dashboard-widgets.js';
import { mountProfessionalScene } from './pro-scene-runtime.js';
import { historyDays, historyRecords, historyZones, exportCsv } from './pro-history.js';
import { incidentMetrics, isIncidentActive, metricsAt } from './incident-state.js';
import './professional.css';

const faults={fire:'FA-01',water:'WT-05',electric:'ELC-02',exhaust:'EXH-02',garage:'PK-01',evacuation:'EV-01',video:'CAM-02',history:'HIS-01'};
const states=['normal','watch','alert'];
const statusText=['正常','预警','危险'];
const valueText=(value,suffix)=>Number.isInteger(value)?value+suffix:value.toFixed(2).replace(/0$/,'')+suffix;
const statusLinks=(key)=>`<nav class="pro-tabs" aria-label="专业平台">${Object.entries(specialties).map(([id,d])=>
  `<a href="#/pro/${id}"${key===id?' aria-current="page"':''}>${d.name}</a>`).join('')}</nav>`;

function liveMetrics(def,key,state){
  const shared=incidentMetrics(key,state.incident);
  if(shared)return shared;
  const values=[...(state.level===2?def.danger:state.level===1?def.warn:def.base)];
  const elapsed=state.elapsed;
  if(key==='evacuation'){
    const progress=Math.min(100,Math.round(elapsed/35*100));
    values[1]=progress;values[0]=Math.round(values[0]*(1-progress/100));values[2]=state.aux||state.level>0?1:2;
  }else if(key==='garage'){
    if(state.aux){const reduction=Math.min(.61,elapsed*.019);values[2]*=1-reduction;values[1]*=1-reduction*.41;}
  }else if(key==='water'){
    if(state.aux){values[0]+=.07;values[1]+=1.8;}values[0]+=Math.sin(elapsed*2)*.017;
  }else if(key==='exhaust'&&state.aux){
    values[0]=0;values[1]=0;values[2]=Math.max(values[2],Math.min(65,elapsed*2.5));
  }else if(key!=='fire'&&key!=='video'){
    values[0]+=Math.sin(elapsed*.85)*.72;
  }else if(key==='fire'){
    if(state.level>0){values[0]*=.65+Math.min(.35,elapsed*.033);values[1]-=Math.max(0,5-elapsed*.34);}
  }else if(key==='video'){
    values[0]=state.channelOffline?2:3;
  }
  return values.map(value=>Math.round(value*100)/100);
}

function graph(canvas,values,suffix){
  const {width,height}=canvas.getBoundingClientRect();if(width<20||height<20)return;
  const w=Math.round(width),h=Math.round(height),ratio=Math.min(window.devicePixelRatio||1,2);
  const pixelWidth=Math.round(w*ratio),pixelHeight=Math.round(h*ratio);
  if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){canvas.width=pixelWidth;canvas.height=pixelHeight;}
  const c=canvas.getContext('2d');c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
  const lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.15,.12);
  const min=Math.max(0,lo-pad),max=Math.max(min+.25,hi+pad),left=34,right=w-10,top=13,bottom=h-20;
  c.font='10px system-ui';c.textAlign='left';c.textBaseline='middle';
  for(let i=0;i<4;i++){const y=top+(bottom-top)*i/3;c.strokeStyle='#345168';c.lineWidth=1;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();
    c.fillStyle='#a3bdcf';c.fillText((max-(max-min)*i/3).toFixed(max<2?2:1),1,y);
  }
  const p=values.map((value,i)=>[left+(right-left)*i/Math.max(1,values.length-1),bottom-(bottom-top)*(value-min)/(max-min)]);
  c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle='#70daf9';c.lineWidth=2;c.stroke();
  c.lineTo(right,bottom);c.lineTo(left,bottom);c.closePath();const fill=c.createLinearGradient(0,top,0,bottom);
  fill.addColorStop(0,'#4dc8ef54');fill.addColorStop(1,'#4dc8ef00');c.fillStyle=fill;c.fill();
  c.fillStyle='#9fbace';c.fillText(suffix,left,h-6);c.textAlign='right';c.fillText('最新',right,h-6);
}

function historyLayout(){
  const days=historyDays();
  return `<div class="history-filters">
    <label>起始日期 <input id="history-from" type="date" min="${days[0]}" max="${days[6]}" value="${days[0]}"></label>
    <label>结束日期 <input id="history-to" type="date" min="${days[0]}" max="${days[6]}" value="${days[6]}"></label>
    <label>监测专业 <select id="history-type"><option value="">全部专业</option>${Object.entries(specialties).filter(([key])=>key!=='history').map(([key,d])=>`<option value="${key}">${d.name}</option>`).join('')}</select></label>
    <label>建筑区域 <select id="history-zone"><option value="">全部建筑区域</option>${historyZones.map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
    <button id="history-query" type="button">查询</button><button id="history-reset" type="button">重置筛选</button>
    <button id="history-csv" type="button">导出 CSV</button><span id="history-note" role="status"></span>
  </div>`;
}
const metricsMarkup=def=>`<div class="module-stat-row pro-metrics">${def.units.map((label,i)=>
  `<div class="module-stat"><span>${label}</span><strong class="${['cyan','violet','normal'][i]}" data-pro-value="${i}">—</strong></div>`).join('')}
  <div class="module-stat"><span>演练状态</span><strong id="pro-level" class="normal">正常</strong></div></div>`;

export function mountProfessional(container,key,params){
  const def=specialties[key];const prior=trainingFault(key);let data=snapshot();
  const legacyAlarm=data.alarms.find(item=>item.id===params.get('alarm'));
  const linkedDevice=params.get('device');
  const linkedZone=params.get('zone');
  const state={level:prior?states.indexOf(prior.status):0,elapsed:0,running:['video','water','exhaust'].includes(key),
    aux:key==='video'||(key==='garage'&&prior?.status==='alert'),selected:prior?.device||def.devices[0][0],
    channelOffline:Boolean(prior?.relatedOffline)};
  if(legacyAlarm&&def.devices.some(([id])=>id===legacyAlarm.device))state.selected=legacyAlarm.device;
  if(key==='video'&&legacyAlarm?.family==='fire'&&!prior){
    state.selected='CAM-02';state.level=states.indexOf(legacyAlarm.status);
  }
  if(def.devices.some(([id])=>id===linkedDevice))state.selected=linkedDevice;
  container.innerHTML=moduleHeader(def.name,'教学模拟 · '+def.scene,
    '<a class="action-link" href="#/alarms">报警事件 ›</a>')+statusLinks(key)+
    '<a class="pro-incident-link action-link" id="pro-incident-link" href="#/simulate" hidden></a>'+
    (key==='history'?historyLayout():'')+metricsMarkup(def)+
    `<div class="pro-workspace"><div class="module-stack">
      <section class="data-panel pro-visual"><header class="panel-heading"><h2>${def.scene}</h2><button type="button" id="pro-camera-reset">复位视角</button></header>
      <div class="pro-view" id="pro-view"></div>
      <div class="pro-controls">
        <div class="pro-severity" role="group" aria-label="教学风险级别">${statusText.map((label,i)=>`<button type="button" data-pro-state="${i}" class="${states[i]}" aria-pressed="false">${label}</button>`).join('')}</div>
        <button type="button" id="pro-fault">${def.fault}</button><button type="button" id="pro-action" aria-pressed="false">${def.action}</button>
        ${key==='history'?'':'<button type="button" id="pro-play"></button>'}
        ${key==='fire'?'<a class="action-link" id="pro-video-link" href="#/pro/video?alarm=ALM-6174">联动视频 ›</a>':''}
      </div></section>
      ${key==='history'?panel('报警热力图与时间轴','<div id="history-heatmap" class="history-heat"></div><div id="history-timeline" class="history-timeline"></div>','','module-panel'):''}
      ${panel('报警记录','<div id="pro-alarms"></div>','<span class="panel-caption">演练与关联事件</span>','module-panel')}
      ${key==='history'?panel('查询明细','<div id="history-records"></div>','','module-panel'):''}
    </div><div class="module-stack">
      ${panel(key==='video'?'摄像头与画面切换':'设备信息',
        `<div class="pro-device-list">${def.devices.map(([id,name])=>`<button type="button" data-pro-device="${id}" aria-pressed="false"><span>${name}</span><code>${id}</code></button>`).join('')}</div><div class="pro-device-detail" id="pro-device-detail"></div>`,'','module-panel')}
      ${panel(key==='history'?'七日报警趋势':'监测趋势',
        `<label class="pro-series-label">监测指标 <select id="pro-series">${(key==='history'?['报警数量','危险数量','平均在线率']:def.units)
          .map((item,i)=>`<option value="${i}">${item}</option>`).join('')}</select></label><canvas class="pro-chart" id="pro-chart" role="img" aria-label="专业监测指标趋势"></canvas>`,'','module-panel')}
      ${key==='history'?panel('分专业报警柱状图','<div id="history-bars" class="history-bars"></div>','','module-panel'):''}
    </div></div>`;

  const find=selector=>container.querySelector(selector);
  const view=find('#pro-view'),canvas=find('#pro-chart');
  let scene,interval,disposed=false,lastPublish=0,recordSignature='';
  let series=Number(find('#pro-series').value);
  const baseSeries=Array.from({length:20},(_,i)=>def.base.map((v,j)=>Math.max(0,v*(1+Math.sin(i*.42+j)*.023))));
  const metrics=[...container.querySelectorAll('[data-pro-value]')];
  const keyDates=historyDays();
  let rows=key==='history'?historyRecords(data.alarms):[];
  let focusedDay;
  let filter={from:keyDates[0],to:keyDates[6],type:'',zone:''};
  function select(id){
    if(key==='history'&&id.startsWith('day-')){focusDay(Number(id.slice(4)));return;}
    if(!def.devices.some(device=>device[0]===id))return;
    state.selected=id;updateDevice();
  }
  try {scene=mountProfessionalScene(view,key,state,select,rows);}
  catch(error){console.error(error);view.textContent='三维渲染不可用，监测和数据控件仍可使用。';}

  function updateDevice(){
    for(const b of container.querySelectorAll('[data-pro-device]'))b.setAttribute('aria-pressed',String(b.dataset.proDevice===state.selected));
    const [id,name,type,region]=def.devices.find(item=>item[0]===state.selected)||def.devices[0];
    const d=data.deviceIndex[id];
    const active=key==='video'?' · 已选画面':'';
    const source=data.deviceIndex[linkedDevice];
    const sourceQuery=new URLSearchParams({device:linkedDevice??id});
    if(linkedZone)sourceQuery.set('zone',linkedZone);
    const selectedQuery=new URLSearchParams({device:id});
    if(linkedZone&&linkedDevice===id)selectedQuery.set('zone',linkedZone);
    find('#pro-device-detail').innerHTML=`<div><strong>${name}</strong> ${stateTag(d?.status||'normal')}</div><p>${id} · ${type}${active}</p>
      <p>${regionNames[region]} · ${d?.reading||'待机正常'}</p><a class="action-link" href="#/?${selectedQuery}">在综合体内定位 ›</a>
      ${source&&source.id!==id?`<p>${source.id} · ${source.name} · ${source.reading}</p><a class="action-link" href="#/?${sourceQuery}">返回来源设备 ›</a>`:''}`;
  }
  function updateRecords(){
    const list=data.alarms.filter(item=>item.specialty===key||
      (key==='fire'&&item.family==='fire'&&!item.specialty)||def.devices.some(d=>d[0]===item.device));
    const linked=data.alarms.find(event=>event.id===legacyAlarm?.id);
    const events=linked&&!list.some(a=>a.id===linked.id)?[linked,...list]:list;
    const signature=events.map(event=>event.id+':'+event.handling+':'+event.status).join('|');
    if(signature===recordSignature&&find('#pro-alarms').hasChildNodes())return;
    recordSignature=signature;
    find('#pro-alarms').innerHTML=events.length?`<div class="table-wrap"><table><thead><tr><th>事件</th><th>风险</th><th>时间</th><th>状态</th><th>处置</th></tr></thead><tbody>
      ${events.map(event=>`<tr${params.get('alarm')===event.id?' class="selected-row"':''}><td><a href="#/?device=${event.device}">${event.title}</a><small>${event.id}</small></td>
        <td>${stateTag(event.status)}</td><td>${formatTime(new Date(event.time))}</td><td>${event.handling==='resolved'?'已关闭':event.handling==='acknowledged'?'已确认':'待处置'}</td>
        <td>${event.handling==='resolved'?'—':event.handling==='open'? `<button data-id="${event.id}" data-alarm-action="acknowledged" type="button">确认</button>`:
          event.incident?'<a href="#/simulate">指挥台 ›</a>':`<button data-id="${event.id}" data-alarm-action="resolved" type="button">关闭</button>`}</td></tr>`).join('')}
      </tbody></table></div>`:'<p class="muted">当前专业暂无报警。可启动教学故障演示生成记录。</p>';
  }
  function level(value,id=faults[key]){
    if(state.incident)return;
    state.level=value;state.elapsed=0;state.running=key!=='history';
    if(key==='garage')state.aux=value===2;
    if(key==='video')state.channelOffline=value===2;
    lastPublish=0;
    if(value>0)select(id);
    const values=liveMetrics(def,key,state);
    setTrainingFault(key,id,states[value],key==='history'?'异常历史样本':valueText(values[0],def.suffix[0]));
    updateControl();
    if(key==='history')renderHistory();
    else renderLive();
  }
  function updateControl(){
    const badge=find('#pro-level');badge.className=states[state.level];badge.textContent=statusText[state.level];
    for(const b of container.querySelectorAll('[data-pro-state]'))b.setAttribute('aria-pressed',String(Number(b.dataset.proState)===state.level));
    const action=find('#pro-action');
    if(key==='fire') {
      action.removeAttribute('aria-pressed');
      find('#pro-video-link').href='#/pro/video?alarm='+(state.incident?.triggered?state.incident.id:trainingFault('fire')?.id||'ALM-6174');
    }else action.setAttribute('aria-pressed',String(state.aux));
    const play=find('#pro-play');if(play)play.textContent=state.running?'暂停演示':'运行演示';
    for(const button of container.querySelectorAll('[data-pro-state],#pro-fault,#pro-action,#pro-play')){
      button.disabled=Boolean(state.incident);
    }
  }
  function renderLive(){
    const values=liveMetrics(def,key,state);
    metrics.forEach((node,i)=>{node.textContent=valueText(values[i],def.suffix[i]);});
    const item=state.incident;
    const snapshots=item?[...item.samples.filter(frame=>frame!==item.sample),item.sample].slice(-55):null;
    graph(canvas,snapshots?snapshots.map(frame=>metricsAt(key,frame,item)[series]):baseSeries.map(v=>v[series]),def.units[series]+def.suffix[series]);
  }
  function applyFilter(){
    const from=find('#history-from').value,to=find('#history-to').value;
    if(from<keyDates[0]||to>keyDates[6]||from>to||!from||!to){
      find('#history-note').textContent='请选择近 7 日内有效的起止日期。';return;
    }
    filter={from,to,type:find('#history-type').value,zone:find('#history-zone').value};focusedDay=undefined;renderHistory();
  }
  function renderHistory(){
    const raw=historyRecords(data.alarms);
    rows=raw.filter(r=>r.date>=filter.from&&r.date<=filter.to&&(!filter.type||r.type===filter.type)&&(!filter.zone||r.zone===filter.zone));
    const alarms=rows.filter(r=>r.state!=='正常');
    const severe=rows.filter(r=>r.state==='危险');
    const average=rows.length?Math.round(rows.reduce((sum,r)=>sum+r.value,0)/rows.length*10)/10:null;
    metrics[0].textContent=alarms.length+' 起'; metrics[1].textContent=severe.length+' 起';metrics[2].textContent=average===null?'—':average+' %';
    const daily=keyDates.map(date=>{
      const day=rows.filter(r=>r.date===date);
      return [day.filter(r=>r.state!=='正常').length,day.filter(r=>r.state==='危险').length,day.length?day.reduce((sum,r)=>sum+r.value,0)/day.length:0];
    });
    graph(canvas,daily.map(v=>v[series]),['报警数量（起）','危险数量（起）','平均在线率（%）'][series]);
    scene?.history?.(rows,state.aux,focusedDay);
    find('#history-note').textContent=rows.length+' 条记录';
    find('#history-heatmap').innerHTML='<span></span>'+keyDates.map(date=>'<strong>'+date.slice(5)+'</strong>').join('')+
      historyZones.map(([zone,name])=>'<strong>'+name+'</strong>'+keyDates.map(date=>{
        const n=alarms.filter(row=>row.zone===zone&&row.date===date).length;
        return `<button data-history-day="${date}" type="button" title="${regionNames[zone]} · ${date} · ${n} 起" style="--heat:${Math.min(.95,.10+n*.093)}">${n}</button>`;
      }).join('')).join('');
    find('#history-timeline').innerHTML=keyDates.map((date,i)=>`<button data-history-day="${date}" type="button" aria-pressed="${focusedDay===i}">${date.slice(5)} <b>${daily[i][0]}</b></button>`).join('');
    const counts=Object.entries(specialties).filter(([name])=>name!=='history').map(([type,def])=>[def.name,alarms.filter(row=>row.type===type).length]);
    const max=Math.max(1,...counts.map(row=>row[1]));
    find('#history-bars').innerHTML=counts.map(([name,n])=>`<div><span>${name}</span><div style="--measure:${n/max*100}%"><i></i></div><b>${n}</b></div>`).join('');
    const displayed=rows.filter(row=>focusedDay===undefined||row.day===focusedDay).reverse();
    displayed.sort((a,b)=>Number(Boolean(b.incident))-Number(Boolean(a.incident)));
    find('#history-records').innerHTML=displayed.length?`<p class="muted">显示 ${Math.min(12,displayed.length)} 条 · 事故记录优先 · CSV 包含整个筛选结果</p>
      <div class="table-wrap"><table><thead><tr><th>日期</th><th>区域</th><th>风险</th><th>在线率</th><th>来源</th></tr></thead><tbody>
      ${displayed.slice(0,12).map(row=>`<tr><td>${row.date} ${row.time}</td><td>${row.name}</td><td>${row.state}</td><td>${row.value}%</td><td>${row.incident?`<a href="#/simulate?report=${row.incident}">${row.source}</a>`:row.source}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">筛选范围内暂无记录。</p>';
  }
  let hadOwnFault=Boolean(prior);
  function syncIncident(){
    const item=data.incident;
    const linked=isIncidentActive(item)&&incidentMetrics(key,item)?item:null;
    const previous=state.incident;
    state.incident=linked;
    const banner=find('#pro-incident-link');
    banner.hidden=!linked;
    if(linked){
      state.level=linked.triggered?2:linked.flame?1:0;
      state.elapsed=linked.elapsed;
      state.running=linked.status==='running';
      if(!previous&&key==='video'){state.channelOffline=false;state.aux=true;}
      if(key==='video'&&linked.triggered&&state.lastLinkedAlarm!==linked.id){
        state.selected='CAM-02';state.lastLinkedAlarm=linked.id;
      }
      banner.textContent='统一事故联动 · '+linked.config.floor+' '+linked.area.label+' · '+linked.id+' ›';
    }else if(previous){
      state.level=states.indexOf(trainingFault(key)?.status??'normal');
      state.elapsed=0;state.aux=key==='video';state.channelOffline=false;
      state.running=['video','water','exhaust'].includes(key);
    }
    if(linked||previous){updateControl();renderLive();}
  }
  const unsubscribe=subscribe(next=>{
    const updatedEvents=next.alarms.length!==data.alarms.length;
    data=next;if(disposed)return;
    const hasFault=Boolean(trainingFault(key));
    if(hadOwnFault&&!hasFault&&state.level){state.level=0;state.elapsed=0;state.aux=key==='video';state.channelOffline=false;updateControl();if(key==='history')renderHistory();else renderLive();}
    hadOwnFault=hasFault;syncIncident();updateDevice();updateRecords();
    if(key==='history'&&updatedEvents)renderHistory();
  });
  function focusDay(i){focusedDay=focusedDay===i?undefined:i;renderHistory();}
  function onClick(event){
    const target=event.target.closest('button');if(!target)return;
    if(target.dataset.proDevice)select(target.dataset.proDevice);
    if(target.dataset.proState!==undefined)level(Number(target.dataset.proState));
    if(target.id==='pro-fault')level(2);
    if(target.id==='pro-camera-reset')scene?.reset();
    if(target.id==='pro-play'){state.running=!state.running;updateControl();}
    if(target.id==='pro-action'){
      if(key==='fire')level(2,'FA-03');else{state.aux=!state.aux;updateControl();if(key==='history')renderHistory();}
    }
    if(target.id==='history-query')applyFilter();
    if(target.id==='history-reset'){
      find('#history-from').value=keyDates[0];find('#history-to').value=keyDates[6];find('#history-type').value='';find('#history-zone').value='';applyFilter();
    }
    if(target.id==='history-csv'){exportCsv(rows);find('#history-note').textContent='已生成 '+rows.length+' 条 CSV 记录';}
    if(target.dataset.historyDay)focusDay(keyDates.indexOf(target.dataset.historyDay));
  }
  function seriesChange(){series=Number(find('#pro-series').value);if(key==='history')renderHistory();else renderLive();}
  container.addEventListener('click',onClick);
  find('#pro-series').addEventListener('change',seriesChange);
  const observer=new ResizeObserver(()=>{if(disposed)return;if(key==='history')renderHistory();else renderLive();});
  observer.observe(canvas);
  syncIncident();updateControl();updateDevice();updateRecords();
  if(key==='history')renderHistory();else{
    renderLive();interval=setInterval(()=>{
      if(document.hidden||!state.running)return;
      const values=liveMetrics(def,key,state);
      baseSeries.push(values);baseSeries.shift();renderLive();
      if(!state.incident&&state.level&&state.elapsed-lastPublish>=1.6){lastPublish=state.elapsed;updateTrainingReading(key,valueText(values[0],def.suffix[0]));}
    },650);
  }
  return ()=>{disposed=true;clearInterval(interval);unsubscribe();observer.disconnect();container.removeEventListener('click',onClick);scene?.dispose();};
}
