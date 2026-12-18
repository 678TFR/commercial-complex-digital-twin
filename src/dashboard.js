import { advance, formatDate, formatTime, handleAlarm, snapshot, subscribe } from './safety-data.js';
import { homeCards, trendChart } from './dashboard-widgets.js';
import { alarmsPage, floorsPage, monitorPage, plansPage } from './dashboard-pages.js';
import { mountSimulator } from './simulator.js';
import { specialties } from './professional-config.js';
import { advanceIncident, isIncidentActive } from './incident-state.js';
import { mountEnvironmentUI } from './environment-ui.js';
import { environmentState, onEnvironmentChange, stateLabels } from './environment-state.js';
import { weatherLabel } from './weather-service.js';
import { trafficLevels } from './traffic-service.js';
import './style.css';
import './dashboard.css';

const shell = document.querySelector('#platform');
const home = document.querySelector('#dashboard-home');
const modulePage = document.querySelector('#module-page');
const scenePanel = document.querySelector('#scene-panel');
const homeScene = document.querySelector('#home-scene-slot');
const navLinks = [...document.querySelectorAll('[data-nav]')];
const alertCount = document.querySelector('#header-alarm');
const date = document.querySelector('#clock-date');
const clock = document.querySelector('#clock-time');
const fullscreen = document.querySelector('#fullscreen');
let data = snapshot();
let route;
let stopSimulator;
let stopProfessional;
let chartFrame = 0;
let sceneControls;
let sceneLoader;
let pendingSceneAction;
const settings=document.querySelector('#system-settings');
const escapeHTML=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const hour=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

function drawEnvironmentDeck({weather,traffic}){
  const {data:outside,source}=weather;
  const condition=weatherLabel(outside.code);
  document.querySelector('#header-weather').textContent='苏州 '+Math.round(outside.temperature)+'°C';
  document.querySelector('#header-weather').title=condition+' · '+stateLabels[source];
  const wx=document.querySelector('#weather-deck'), roads=document.querySelector('#traffic-deck');
  if(wx)wx.innerHTML=`<div class="weather-current"><strong>${Math.round(outside.temperature)}°</strong><span>${condition}<small>${stateLabels[source]}</small></span></div>
    <dl><div><dt>相对湿度</dt><dd>${outside.humidity}%</dd></div><div><dt>风 / 气象来向</dt><dd>${outside.wind} km/h · ${outside.direction}°</dd></div>
    <div><dt>能见度</dt><dd>${Number.isFinite(outside.visibility)?(outside.visibility/1000).toFixed(1)+' km':'—'}</dd></div></dl>
    <p>${source==='simulated'?'金鸡湖 · 教学预设':'Open-Meteo · '+hour.format(outside.receivedAt)+' 北京时间获取'}</p>`;
  if(roads){
    const clear=traffic.filter(road=>road.status===1).length;
    const groups=[...new Set(traffic.map(road=>road.source))];
    roads.innerHTML=`<div class="traffic-current"><span>重点路段畅通</span><strong>${clear}/${traffic.length}</strong></div>
      <ul>${traffic.map(road=>`<li><span>${escapeHTML(road.name)}</span><i class="signal ${['','normal','watch','alert'][road.status]}"></i>
      <strong>${trafficLevels[road.status]}</strong><small>${road.source==='simulated'?'模拟':road.source==='cached'?'缓存':'高德'}</small></li>`).join('')}</ul>
      <p>${groups.map(key=>stateLabels[key]).join(' · ')}</p>`;
  }
}

function ensureScene() {
  if (!sceneLoader) {
    sceneLoader = import('./main.js').then(module => module.getSceneControls()).then(controls => {
      sceneControls = controls;
      sceneControls?.setActive(route.page === 'home' || route.page === 'floors');
      sceneControls?.look(true);
      return sceneControls;
    }).catch(error => {
      console.error(error);
      document.querySelector('#status').textContent = '无法加载三维场景，请刷新页面重试。';
      sceneLoader = null;
    });
  }
  return sceneLoader;
}

function routeFromHash() {
  const [path, query = ''] = (location.hash.slice(1) || '/').split('?');
  const [, page, category] = path.split('/');
  const params = new URLSearchParams(query);
  if (page === 'pro' && Object.hasOwn(specialties, category)) return { page, category, params };
  if (page === 'monitor' && category === 'fire') return { page:'pro', category:'fire', params };
  if (page === 'monitor' && ['equipment', 'fire', 'environment', 'crowd'].includes(category)) {
    return { page, category, params };
  }
  return { page: ['floors', 'alarms', 'plans', 'simulate'].includes(page) ? page : 'home', params };
}

function updateTime() {
  const now = new Date();
  date.textContent = formatDate(now);
  clock.textContent = formatTime(now);
  document.querySelector('#system-clock').dateTime = now.toISOString();
}

function charts() {
  if (chartFrame) return;
  chartFrame = requestAnimationFrame(() => {
    chartFrame = 0;
    const chart = document.querySelector(route.page === 'home' ? '#home-trend' : '#module-trend');
    if (chart) trendChart(chart, data, route.category === 'environment' ? 'temp' : route.category === 'crowd' ? 'people' : '');
  });
}

function drawHome() {
  const sections = homeCards(data);
  document.querySelector('#dashboard-left').innerHTML = sections.left;
  document.querySelector('#dashboard-right').innerHTML = sections.right;
  drawEnvironmentDeck(environmentState());
  const incident = data.incident;
  const banner = document.querySelector('#home-incident');
  banner.hidden = !isIncidentActive(incident);
  if (!banner.hidden) {
    banner.dataset.risk = incident.triggered ? 'alert' : 'watch';
    banner.textContent = (incident.triggered ? '模拟报警 · ' : '教学演练 · ') +
      incident.config.floor + ' ' + incident.area.label + ' · ' + incident.name;
  }
}

function drawModule() {
  if (route.page === 'monitor') modulePage.innerHTML = monitorPage(data, route.category, route.params);
  if (route.page === 'alarms') modulePage.innerHTML = alarmsPage(data, route.params);
  if (route.page === 'plans') modulePage.innerHTML = plansPage(route.params);
  if (route.page === 'floors') {
    modulePage.innerHTML = floorsPage();
    document.querySelector('#floor-scene-slot').append(scenePanel);
  }
  if (route.page === 'simulate') stopSimulator = mountSimulator(modulePage, route.params);
  if (route.page === 'pro') {
    const requested = route;
    modulePage.innerHTML = '<p class="empty-state" role="status">正在加载专业三维监测场景…</p>';
    import('./professional.js').then(({ mountProfessional }) => {
      if (route === requested) stopProfessional = mountProfessional(modulePage, requested.category, requested.params);
    }).catch(error => {
      console.error(error);
      if (route === requested) modulePage.innerHTML = '<p class="empty-state">专业场景加载失败，请刷新重试。</p>';
    });
  }
}

function showRoute() {
  stopSimulator?.();
  stopSimulator = null;
  stopProfessional?.();
  stopProfessional = null;
  const old = route;
  route = routeFromHash();
  if (old?.page === 'floors') homeScene.append(scenePanel);
  const onHome = route.page === 'home';
  home.hidden = !onHome;
  modulePage.hidden = onHome;
  shell.dataset.page = route.page;
  const activeLink=route.page==='pro'?'pro-'+route.category:
    route.page==='monitor'&&route.category==='equipment'?'equipment':route.page;
  for (const link of navLinks) {
    if (link.dataset.nav === activeLink) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const showsScene = onHome || route.page === 'floors';
  sceneControls?.setActive(showsScene);
  if (showsScene) ensureScene();
  if (onHome) {
    drawHome();
    if(pendingSceneAction){const action=pendingSceneAction;pendingSceneAction=null;openSceneAction(action);}
    const monitor = route.params.get('device');
    const region = route.params.get('region');
    const requested = route;
    if (monitor || region) ensureScene().then(() => requestAnimationFrame(() => {
      if (route !== requested) return;
      if (data.deviceIndex[monitor]) sceneControls?.locate(monitor,requested.params.get('zone'));
      else if (data.areas.some(area => area.id === region)) sceneControls?.select(region);
    }));
  } else {
    drawModule();
    modulePage.scrollTop = 0;
  }
  charts();
}

function openSceneAction(action){
  if(action==='settings'){settings.showModal();return;}
  if(route.page!=='home'){pendingSceneAction=action;location.hash='#/';return;}
  const requested=route;
  ensureScene().then(controls=>{
    if(requested!==route||!controls)return;
    if(action==='device'){controls.enterCore();document.querySelector('#monitor-select').focus();}
    if(action==='panorama')controls.flyFromOverview();
    if(action==='weather'||action==='traffic'){
      const opener=document.querySelector('#environment-toggle');
      if(opener.getAttribute('aria-expanded')==='false')opener.click();
      document.querySelector(action==='weather'?'#weather-refresh':'#traffic-refresh').focus();
    }
  });
}
document.addEventListener('click',event=>{
  const target=event.target.closest('button[data-home-action]');
  if(target)openSceneAction(target.dataset.homeAction);
});

subscribe(next => {
  const eventChanged = next.alarms.length !== data.alarms.length ||
    next.alarms.some((alarm, i) => alarm.id !== data.alarms[i]?.id || alarm.handling !== data.alarms[i]?.handling);
  data = next;
  alertCount.textContent = String(data.activeAlarms.length).padStart(2, '0');
  if (route.page === 'home' && (!home.contains(document.activeElement) || scenePanel.contains(document.activeElement))) drawHome();
  if (route.page === 'monitor' && (eventChanged || !modulePage.contains(document.activeElement))) drawModule();
  if (route.page === 'alarms' && eventChanged) drawModule();
  charts();
});

modulePage.addEventListener('click', event => {
  const action = event.target.closest('button[data-alarm-action]');
  if (action) handleAlarm(action.dataset.id, action.dataset.alarmAction);
  const floor = event.target.closest('button[data-floor-jump]');
  if (floor) {
    const requested = route;
    ensureScene().then(controls => {
      if (route === requested) controls?.display(floor.dataset.floorJump);
    });
    for (const button of modulePage.querySelectorAll('[data-floor-jump]')) {
      button.setAttribute('aria-pressed', String(button === floor));
    }
  }
});
function fullscreenLabel() {
  const label = document.fullscreenElement ? '退出全屏' :
    shell.classList.contains('is-display-mode') ? '退出大屏' : '全屏';
  fullscreen.title = label;
  fullscreen.setAttribute('aria-label', label);
  fullscreen.querySelector('span').textContent = label;
}
fullscreen.addEventListener('click', async () => {
  if (shell.classList.contains('is-display-mode')) {
    shell.classList.remove('is-display-mode');
    fullscreenLabel();
    return;
  }
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await shell.requestFullscreen();
  } catch {
    shell.classList.add('is-display-mode');
    fullscreenLabel();
  }
});
document.addEventListener('fullscreenchange', fullscreenLabel);
window.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !shell.classList.contains('is-display-mode')) return;
  shell.classList.remove('is-display-mode');
  fullscreenLabel();
});
window.addEventListener('hashchange', showRoute);
new ResizeObserver(charts).observe(shell);
alertCount.textContent = String(data.activeAlarms.length).padStart(2, '0');
updateTime();
showRoute();
mountEnvironmentUI();
onEnvironmentChange(drawEnvironmentDeck);
drawEnvironmentDeck(environmentState());
window.setInterval(updateTime, 1000);
window.setInterval(() => { if (!document.hidden) advance(); }, 8000);
let incidentClock = performance.now();
window.setInterval(() => {
  const now=performance.now();
  advanceIncident((now-incidentClock)/1000);
  incidentClock=now;
},145);
