import { adjustEnvironment, environmentState, refreshTraffic, refreshWeather, onEnvironmentChange, stateLabels } from './environment-state.js';
import { trafficLevels } from './traffic-service.js';
import { weatherLabel } from './weather-service.js';

const time=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const stamp=value=>value?time.format(value)+' 北京时间':'—';
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const controls=[['rain','降雨强度',0,25,.1,'mm/h'],['wind','风速',0,90,1,'km/h'],['direction','风向（来向）',0,359,1,'°'],['fog','雾效',0,1,.05,''],['cloud','云量',0,100,1,'%']];
function metric(label,value){return `<div><dt>${label}</dt><dd>${value}</dd></div>`;}
function windName(degrees){return ['北','东北','东','东南','南','西南','西','西北'][Math.round((degrees%360)/45)%8];}

export function mountEnvironmentUI(){
  const host=document.querySelector('#environment-panel');
  const opener=document.querySelector('#environment-toggle');
  host.innerHTML=`<header><h2 id="environment-title">城市环境态势</h2><button id="environment-close" type="button" aria-label="关闭城市环境">×</button></header>
    <section><div class="env-section-heading"><h3>金鸡湖参考天气</h3><button id="weather-refresh" type="button">刷新天气</button></div>
      <div id="weather-summary"></div><p id="weather-error" role="status" hidden></p>
      <label>天气场景 <select id="weather-mode"><option value="live">实时天气联动</option><option value="manual">手动天气模拟</option></select></label>
      <label><input id="weather-effects" type="checkbox" checked> 启用三维天气效果</label>
      <div id="weather-manual" hidden>${controls.map(([key,name,min,max,step])=>`<label>${name}<input type="range" data-env-param="${key}" min="${min}" max="${max}" step="${step}"><output data-env-output="${key}"></output></label>`).join('')}</div>
    </section>
    <section><div class="env-section-heading"><h3>周边道路态势</h3><button id="traffic-refresh" type="button">刷新交通</button></div>
      <label>模拟方案 <select id="traffic-scenario"><option value="normal">平峰</option><option value="rush">高峰</option><option value="diversion">临时分流</option></select></label>
      <label><input id="traffic-colors" type="checkbox"> 道路拥堵色</label>
      <div id="traffic-summary"></div><p class="env-note">车辆为三维动画。未配置真实映射的路段采用模拟状态。</p>
    </section>`;
  const find=id=>host.querySelector('#'+id);
  function render(s){
    const {data,source,error,pending}=s.weather;
    find('weather-refresh').disabled=pending;
    find('weather-refresh').textContent=pending?'刷新中…':'刷新天气';
    find('weather-mode').value=s.mode;
    find('weather-effects').checked=s.effects;
    find('weather-manual').hidden=s.mode!=='manual';
    find('weather-error').hidden=!error;
    find('weather-error').textContent=error;
    const rainTime=data.interval?Math.round(data.interval/60):15;
    find('weather-summary').innerHTML=`<p><b class="env-${source}">${stateLabels[source]}</b> <span>${weatherLabel(data.code)}</span></p>
      <dl>${metric('气温',data.temperature+' °C')}${metric('湿度',data.humidity+' %')}${metric('风速',data.wind+' km/h')}
      ${metric('风向',windName(data.direction)+'风 '+data.direction+'°')}${metric('降水',data.rain+' mm / '+rainTime+' 分钟')}
      ${metric('能见度',data.visibility==null?'—':(data.visibility/1000).toFixed(1)+' km')}</dl>
      <p class="env-note">${source==='simulated'?'来源 教学预设':`来源 <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> · 模型时次 ${stamp(data.observedAt)}<br>获取 ${stamp(data.receivedAt)}${data.visibilityTime?' · 能见度为 '+stamp(data.visibilityTime)+' 小时数据':''}`}</p>`;
    for(const [key,,,,,unit] of controls){
      const input=host.querySelector('[data-env-param="'+key+'"]');
      if(document.activeElement!==input)input.value=s.manual[key];
      host.querySelector('[data-env-output="'+key+'"]').textContent=s.manual[key]+(unit?' '+unit:'');
    }
    find('traffic-scenario').value=s.scenario;find('traffic-colors').checked=s.roadColors;
    find('traffic-refresh').disabled=s.trafficPending;
    const groups=Object.keys(stateLabels).flatMap(mode=>{
      const rows=s.traffic.filter(row=>row.source===mode);
      return rows.length?[`<b class="env-${mode}">${stateLabels[mode]}</b> 畅通 ${rows.filter(r=>r.status===1).length} / ${rows.length} 条`]:[];
    });
    find('traffic-summary').innerHTML=`<p>${groups.join(' · ')}</p><ul>${s.traffic.map(row=>`<li><span>${escape(row.name)}${row.realRoad?' · '+escape(row.realRoad):''}</span><b data-traffic-status="${row.status}">${trafficLevels[row.status]} · ${row.source==='simulated'?'模拟':row.source==='cached'?'高德缓存':'高德'}</b>
      ${row.updatedAt?`<small>${stamp(row.updatedAt)}</small>`:''}${row.incidents?.length?`<small>${row.incidents.map(escape).join(' · ')}</small>`:''}</li>`).join('')}</ul>${s.trafficCheckedAt?`<small>面板刷新 ${stamp(s.trafficCheckedAt)}</small>`:''}${s.trafficError?`<p class="env-error">${escape(s.trafficError)}</p>`:''}`;
  }
  opener.addEventListener('click',()=>{host.hidden=!host.hidden;opener.setAttribute('aria-expanded',String(!host.hidden));});
  find('environment-close').addEventListener('click',()=>{host.hidden=true;opener.setAttribute('aria-expanded','false');opener.focus();});
  find('weather-refresh').addEventListener('click',()=>refreshWeather());
  find('traffic-refresh').addEventListener('click',()=>refreshTraffic());
  find('weather-mode').addEventListener('change',event=>adjustEnvironment({mode:event.target.value}));
  find('weather-effects').addEventListener('change',event=>adjustEnvironment({effects:event.target.checked}));
  find('traffic-colors').addEventListener('change',event=>adjustEnvironment({roadColors:event.target.checked}));
  find('traffic-scenario').addEventListener('change',event=>adjustEnvironment({scenario:event.target.value}));
  find('weather-manual').addEventListener('input',event=>{
    const field=event.target.dataset.envParam;
    if(field)adjustEnvironment({manual:{...environmentState().manual,[field]:Number(event.target.value)}});
  });
  onEnvironmentChange(render);render(environmentState());
  const update=()=>{if(!document.hidden){refreshWeather();refreshTraffic();}};
  update();window.setInterval(update,10*60000);
  window.addEventListener('online',update);
}
