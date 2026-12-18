import { categoryNames, facility, formatTime, percent, regionNames, stateNames } from './safety-data.js';

export const alarmURL = alarm => (alarm.specialty ? '#/pro/' + alarm.specialty : '#/monitor/' + alarm.family) + '?alarm=' + encodeURIComponent(alarm.id);
export const number = value => new Intl.NumberFormat('zh-CN').format(value);
export const stateTag = status => `<span class="status-chip ${status}"><i></i>${stateNames[status]}</span>`;
export function panel(title, body, right = '', extra = '') {
  return `<section class="data-panel ${extra}"><header class="panel-heading"><h2>${title}</h2>${right}</header><div class="panel-body">${body}</div></section>`;
}
export const follow = (label, href) => `<a class="panel-link" href="${href}">${label}<span aria-hidden="true"> ›</span></a>`;

const theme = { cyan: '#59c9ec', violet: '#aa9bff', green: '#79dbb4' };

export function trendChart(canvas, data, single = '') {
  const { width, height } = canvas.getBoundingClientRect();
  if (width < 20 || height < 30) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(width), h = Math.round(height);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const left = 35, right = w - (single ? 13 : 32), top = 14, bottom = h - 23;
  const curve = (samples, color, min, max, fill) => {
    const points = samples.map((sample, i) => [left + (right - left) * i / (samples.length - 1),
      bottom - (bottom - top) * (sample - min) / (max - min)]);
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke();
    if (fill) {
      ctx.lineTo(right, bottom);
      ctx.lineTo(left, bottom);
      const area = ctx.createLinearGradient(0, top, 0, bottom);
      area.addColorStop(0, '#32b9e13b');
      area.addColorStop(1, '#32b9e100');
      ctx.fillStyle = area;
      ctx.fill();
    }
    const [x, y] = points.at(-1);
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  };
  const temperatures = data.trend.map(point => point.temp);
  const people = data.trend.map(point => point.people);
  const low = Math.floor(Math.min(...temperatures)) - .35, high = Math.ceil(Math.max(...temperatures)) + .45;
  const lowPeople = Math.max(0, Math.floor(Math.min(...people) / 50) * 50 - 20);
  const highPeople = Math.ceil(Math.max(...people) / 50) * 50 + 30;
  ctx.font = '10px system-ui';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    const fraction = i / 3, y = top + (bottom - top) * fraction;
    ctx.beginPath();
    ctx.strokeStyle = '#6f96ad31';
    ctx.lineWidth = 1;
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.fillStyle = '#91a7bc';
    const audience = Math.round(highPeople - (highPeople - lowPeople) * fraction);
    ctx.fillText(single === 'people' ? audience : (high - (high - low) * fraction).toFixed(1) + '°', 1, y);
    if (!single) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#aca3df';
      ctx.fillText(audience, w - 1, y);
      ctx.textAlign = 'left';
    }
  }
  if (single !== 'people') curve(temperatures, theme.cyan, low, high, true);
  if (single !== 'temp') curve(people, theme.violet, lowPeople, highPeople, single === 'people');
  ctx.fillStyle = '#91a7bc';
  ctx.fillText('−75 分钟', left, h - 7);
  ctx.fillText('−40', left + (right - left) * .49, h - 7);
  ctx.textAlign = 'right';
  ctx.fillText('当前', right, h - 7);
}

export function trendBody(data, name = 'home-trend') {
  return `<div class="trend-legend"><span><i></i>温度 <strong>${data.averageTemperature.toFixed(1)}°</strong></span>
    <span><i></i>客流 <strong>${number(data.people)} 人</strong></span></div>
    <canvas id="${name}" class="trend-canvas" role="img" aria-label="最近 75 分钟的平均温度和实时客流模拟曲线"></canvas>`;
}

const metric = (label, value, desc = '') => `<div class="metric"><span>${label}</span><strong>${value}</strong>${desc ? `<small>${desc}</small>` : ''}</div>`;
export function homeCards(data) {
  const alarm = data.activeAlarms[0];
  const left = [
    panel('综合体建筑概况',
      `<div class="facility-title">商业与展示中心</div><div class="metric-grid">
        ${metric('建筑区域', String(facility.regions).padStart(2,'0'), '地上 / 地下')}
        ${metric('地上塔楼', '0' + facility.towers, 'A 塔 / B 塔')}
        ${metric('地下楼层', 'B1–B3', '商业 / 停车 / 地铁')}
        ${metric('监测设备', String(data.devices.length).padStart(2,'0'), '设备台账')}
      </div>`, follow('楼层分布', '#/floors'), 'facility-panel'),
    panel('实时安全态势',
      `<div class="safety-overview"><div class="safety-dial" style="--score:${data.safety}%"><div><strong>${data.safety.toFixed(1)}</strong><span>安全指数</span></div></div>
        <div class="safety-summary"><strong class="${data.alerts ? 'watch' : 'normal'}">${data.alerts ? '重点关注' : '运行平稳'}</strong>
        <p>设备在线 <b>${percent(data.onlineRate)}</b></p><p>消防设施正常 <b>${data.fireReady}/${data.fireDevices.length}</b></p><p>待处置报警 <b>${data.activeAlarms.length} 起</b></p></div></div>`,
      follow('消防监测', '#/monitor/fire'), 'safety-panel'),
    panel('今日报警统计',
      `<div class="mini-stat-grid"><div class="alert"><strong>${data.alerts}</strong><span>危险</span></div>
        <div class="watch"><strong>${data.watches}</strong><span>预警</span></div><div class="normal"><strong>${data.closed}</strong><span>已关闭</span></div></div>
        <div class="inline-bottom"><span>今日共 <b>${data.alarms.length}</b> 起</span><span>在处置 <b>${data.activeAlarms.length}</b> 起</span></div>`,
      follow('查看事件', '#/alarms'), 'alarms-panel'),
  ].join('');
  const right = [
    panel('环境天气','<div id="weather-deck" class="environment-deck"></div>',
      '<button class="deck-link" type="button" data-home-action="weather">天气详情 ›</button>','weather-deck-panel'),
    panel('交通态势','<div id="traffic-deck" class="environment-deck"></div>',
      '<button class="deck-link" type="button" data-home-action="traffic">重点路段 ›</button>','traffic-deck-panel'),
    panel('设备运行',
      `<div class="device-head"><strong>${data.devices.length}</strong><span>台接入</span><span class="online-caption"><i></i>${data.devices.length - data.offline} 台在线</span></div>
      <div class="mini-stat-grid"><div class="normal"><strong>${data.normal}</strong><span>正常</span></div>
      <div class="watch"><strong>${data.devices.filter(d=>d.status === 'watch').length}</strong><span>预警</span></div>
      <div class="alert"><strong>${data.devices.filter(d=>d.status === 'alert').length}</strong><span>危险</span></div></div>
      ${alarm ? `<a class="latest-alarm" href="${alarmURL(alarm)}"><i class="signal ${alarm.status}"></i><span>${alarm.title}</span><time>${formatTime(new Date(alarm.time)).slice(0,5)}</time><b>›</b></a>` : ''}`,
      follow('设备清单', '#/monitor/equipment'), 'device-panel'),
    panel('关键指标趋势', trendBody(data), follow('区域测温', '#/monitor/environment'), 'trend-panel'),
  ].join('');
  return { left, right };
}
