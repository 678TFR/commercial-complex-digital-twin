import { categoryNames, formatTime, percent, regionNames } from './safety-data.js';
import { alarmURL, number, panel, stateTag, trendBody } from './dashboard-widgets.js';

const handlingNames = { open: '待处置', acknowledged: '已确认', resolved: '已关闭' };
const categories = [
  ['equipment', '设备监测'], ['fire', '消防监测'], ['environment', '环境温度'], ['crowd', '客流统计'],
];
const alertActions = alarm => alarm.handling === 'resolved' ? '' : `<div class="module-actions">
  ${alarm.handling === 'open' ? `<button type="button" data-alarm-action="acknowledged" data-id="${alarm.id}">确认报警</button>` : ''}
  <button type="button" data-alarm-action="resolved" data-id="${alarm.id}">关闭演示报警</button></div>`;

export const plans = [
  { id:'fire', name:'火灾报警联动预案', category:'消防事件', description:'用于演练报警复核、态势确认和应急响应协同。',
    steps:['接收报警并定位到设备与楼层','安排现场复核，记录反馈','按演练流程分派响应任务','复盘并关闭演练事件'] },
  { id:'offline', name:'监测设备离线预案', category:'设备异常', description:'用于演练故障确认、备用监测和恢复记录。',
    steps:['确认离线设备及影响区域','核对备用监测状态','分派故障排查和恢复任务','验证回传并记录结束时间'] },
  { id:'crowd', name:'客流高峰疏导预案', category:'客流预警', description:'用于演练高峰确认、入口分流和状态恢复。',
    steps:['确认客流聚集区域','核对出入口和现场态势','分派引导及分流任务','观察客流回落并复盘'] },
];

export function moduleHeader(title, detail, right = '') {
  return `<header class="module-header"><div><a href="#/">首页总览 <span> / </span></a><h2>${title}</h2><p>${detail}</p></div>${right}</header>`;
}
const moduleStat = (label, value, color = 'cyan') => `<div class="module-stat"><span>${label}</span><strong class="${color}">${value}</strong></div>`;

function eventTable(alarms, showActions) {
  if (!alarms.length) return '<p class="empty-state">暂无符合条件的报警。</p>';
  return `<div class="table-wrap"><table><thead><tr><th>报警 / 时间</th><th>关联区域</th><th>级别</th><th>处置状态</th><th>操作</th></tr></thead><tbody>
    ${alarms.map(alarm => `<tr><td><a href="${alarmURL(alarm)}">${alarm.title}</a><small>${alarm.id} · ${formatTime(new Date(alarm.time))}</small></td>
      <td>${regionNames[alarm.region]}</td><td>${stateTag(alarm.status)}</td><td>${handlingNames[alarm.handling]}</td>
      <td>${showActions ? '<a href="' + alarmURL(alarm) + '">进入监测 ›</a>' : '<a href="#/?device=' + alarm.device + '">三维定位 ›</a>'}</td></tr>`).join('')}
    </tbody></table></div>`;
}

function deviceTable(devices, current) {
  if (!devices.length) return '<p class="empty-state">暂无符合条件的设备。</p>';
  return `<div class="table-wrap"><table><thead><tr><th>设备</th><th>区域</th><th>状态</th><th>读数</th><th>位置</th></tr></thead><tbody>
    ${devices.map(device => `<tr${current === device.id ? ' class="selected-row"' : ''}><td><strong>${device.name}</strong><small>${device.id} · ${device.type}</small></td>
      <td>${regionNames[device.region]}</td><td>${stateTag(device.status)}${device.online ? '' : '<small>离线</small>'}</td>
      <td class="table-reading">${device.reading}</td><td><a href="#/?device=${device.id}">三维定位 ›</a></td></tr>`).join('')}
    </tbody></table></div>`;
}

function alarmDetail(alarm, device) {
  return panel('关联报警', `<div class="event-focus">
    <div>${stateTag(alarm.status)} <span class="muted">${handlingNames[alarm.handling]} · ${alarm.id}</span></div>
    <h3>${alarm.title}</h3><p>${regionNames[device.region]} · ${device.position}</p>
    <p>${device.name} · ${device.reading}</p>
    <p class="muted">${formatTime(new Date(alarm.time))} · 模拟数据</p>
    <a class="action-link" href="#/?device=${device.id}">在三维模型中定位 ›</a>
    ${alertActions(alarm)}
  </div>`, '', 'module-panel');
}

export function monitorPage(data, kind, params) {
  const family = categories.find(([name]) => name === kind);
  if (!family) return '';
  const filter = params.get('filter') === 'abnormal';
  const alarm = data.alarms.find(event => event.id === params.get('alarm') && event.family === kind);
  const relevant = data.devices.filter(device => kind === 'equipment' ? (!filter ||
    (device.family === 'equipment' && device.status !== 'normal')) : device.family === kind);
  const active = data.activeAlarms.filter(event => event.family === kind);
  const listTitle = kind === 'equipment' ? '设备台账' : categoryNames[kind] + '设备';
  const stats = `<div class="module-stat-row">
    ${moduleStat(kind === 'equipment' ? '设备总数' : '本类接入设备', (kind === 'equipment' ? data.devices : relevant).length)}
    ${moduleStat(kind === 'equipment' ? '设备在线率' : '在线设备', kind === 'equipment' ? percent(data.onlineRate) : relevant.filter(d=>d.online).length, 'normal')}
    ${moduleStat('本类在处置报警', active.length, 'watch')}
    ${kind === 'fire' ? moduleStat('正常消防设施', data.fireReady, 'normal') : kind === 'environment' ?
      moduleStat('区域平均温度', data.averageTemperature.toFixed(1) + ' °C') :
      kind === 'crowd' ? moduleStat('当前在场', number(data.people) + ' 人', 'violet') :
      moduleStat('离线设备', data.offline, 'alert')}</div>`;
  const areas = kind === 'environment' || kind === 'crowd'
    ? panel(kind === 'environment' ? '区域环境温度' : '分区域客流', `<div class="area-table">
      ${data.areas.map(area => `<a href="#/?region=${area.id}"><span>${area.name}</span><b>${kind === 'environment' ? area.temperature.toFixed(1) + ' °C' : number(area.people) + ' 人'}</b><span>›</span></a>`).join('')}
      </div>`, '', 'module-panel') : '';
  return moduleHeader(family[1], '模拟设备、区域指标和报警与首页使用同一份数据。') +
    `<nav class="module-tabs" aria-label="监测分类">${categories.map(([id,label])=>`<a href="#/monitor/${id}"${id===kind?' aria-current="page"':''}>${label}</a>`).join('')}</nav>` + stats +
    `<div class="module-columns"><div class="module-stack">
      ${panel(listTitle + (filter ? ' · 仅异常' : ''), deviceTable(relevant,alarm?.device),
        filter ? '<a class="panel-link" href="#/monitor/equipment">查看全部 ›</a>' : '', 'module-panel')}
      ${panel('当前报警', eventTable(active, false),'','module-panel')}
    </div><div class="module-stack">
      ${alarm ? alarmDetail(alarm,data.deviceIndex[alarm.device]) : ''}
      ${areas}
      ${panel('实时监测趋势', trendBody(data, 'module-trend'), '<span class="panel-caption">近 75 分钟 · 模拟</span>', 'module-panel module-trend')}
    </div></div>`;
}

export function alarmsPage(data, params) {
  const candidate = params.get('state');
  const filter = ['active', 'resolved'].includes(candidate) ? candidate : 'all';
  const area=data.areas.find(item=>item.id===params.get('region'));
  const regional=area?data.alarms.filter(event=>event.region===area.id):data.alarms;
  const active=regional.filter(event=>event.handling!=='resolved');
  const events = regional.filter(event => filter === 'all' ||
    (filter === 'active' ? event.handling !== 'resolved' : event.handling === 'resolved'));
  return moduleHeader('报警事件','按事件查看设备、位置、风险级别与处置记录。') +
    `<div class="module-stat-row">${moduleStat('今日统计', regional.length)}
    ${moduleStat('在处置', active.length, 'watch')}${moduleStat('危险', active.filter(a=>a.status==='alert').length, 'alert')}${moduleStat('已关闭',regional.length-active.length,'normal')}</div>
    <nav class="module-tabs" aria-label="报警筛选">${[['all','全部'],['active','在处置'],['resolved','已关闭']]
    .map(([id,label])=>`<a href="#/alarms?state=${id}${area?'&region='+area.id:''}"${id===filter?' aria-current="page"':''}>${label}</a>`).join('')}${area?'<a href="#/alarms">全部区域</a>':''}</nav>` +
    panel(area?area.name+'报警记录':'报警记录', eventTable(events,true), '<span class="panel-caption">模拟记录</span>', 'module-panel');
}

export function floorsPage() {
  return moduleHeader('楼层分布','在真实三维模型中切换地上、剖透和各地下楼层。') +
    `<div class="floor-page-grid"><div class="module-stack">
    ${panel('楼层视图', `<div class="floor-page-buttons">
      ${[['surface','地上','双塔、裙楼及会展中心'],['section','剖透','半透明地面及三层地下空间'],['b1','B1','地下商业街及地铁站台'],['b2','B2','第一层地下停车场'],['b3','B3','第二层地下停车场']]
      .map(([id,label,description])=>`<button data-floor-jump="${id}" type="button"><b>${label}</b><span>${description}</span><i>›</i></button>`).join('')}
    </div>`, '', 'module-panel')}
    ${panel('选择建筑区域', `<div class="area-table">
      ${Object.entries(regionNames).map(([id,name])=>`<a href="#/?region=${id}"><span>${name}</span><b>三维定位</b><span>›</span></a>`).join('')}
    </div>`, '', 'module-panel')}
    </div><div class="scene-slot" id="floor-scene-slot"></div></div>`;
}

export function plansPage(params) {
  const plan = plans.find(item=>item.id===params.get('plan')) ?? plans[0];
  return moduleHeader('应急预案', '查看模拟场景对应的处置流程，并进入独立演练工作台。',
    '<a class="action-link" href="#/simulate">进入事故模拟 ›</a>') +
    `<div class="module-columns plan-grid"><div class="module-stack">
      ${panel('预案列表', `<div class="floor-page-buttons">${plans.map(item => `<a href="#/plans?plan=${item.id}"${item.id===plan.id?' aria-current="page"':''}><b>${item.category}</b><span>${item.name}</span><i>›</i></a>`).join('')}</div>`, '', 'module-panel')}
      </div><div class="module-stack">${panel(plan.name,
        `<p class="module-description">${plan.description}</p><ol class="process-steps">${plan.steps.map(step=>`<li>${step}</li>`).join('')}</ol>
        <a class="action-link" href="#/simulate?scenario=${plan.id}">运行对应演练 ›</a>`, '', 'module-panel')}</div></div>`;
}
