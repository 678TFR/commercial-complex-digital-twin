import { monitors as anchorMonitors, regions } from './twin-data.js';
import { specialties, specialistCatalog } from './professional-config.js';
import { acknowledgeIncident, incidentAlarms, incidentDetectors, incidentEffectsForDevices, isIncidentActive, readIncident, subscribeIncident } from './incident-state.js';

export const categoryNames = { fire: '消防设施', environment: '环境监测', crowd: '客流监测', equipment: '设备运维' };
export const stateNames = { normal: '正常', watch: '预警', alert: '危险' };
export const severity = { normal: 0, watch: 1, alert: 2 };
const nominalReadings = { 'SC-201': '待机正常', 'B2-201': '13 ppm', 'B3-201': '设备在线' };
export const regionNames = Object.fromEntries(regions.map(region => [region.id, region.name]));
export const facility = { use: '商业、会展与地下交通', towers: 2, underground: 3, regions: regions.length };
const timeZone = 'Asia/Shanghai';
const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFormat = new Intl.DateTimeFormat('zh-CN', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const types = {
  'TA-101': ['environment', '温度传感器'], 'TB-101': ['fire', '感烟探测器'], 'SC-201': ['fire', '感烟探测器'],
  'EX-301': ['environment', '温度传感器'], 'AT-101': ['crowd', '双向客流计数器'], 'PL-101': ['environment', '室外环境探头'],
  'B1-101': ['environment', '温度传感器'], 'B2-201': ['environment', '一氧化碳探头'],
  'B3-201': ['equipment', '排风控制器'], 'MT-101': ['crowd', '站台客流计数器'],
};
const additional = [
  ['HY-102', 'tower-a', 'surface', [-70, 44, 12], 'A 塔消火栓', 'fire', '消火栓压力监测', '0.43 MPa', 'A 塔西侧消防立管'],
  ['SP-105', 'tower-b', 'surface', [68, 47, 14], 'B 塔水流指示器', 'fire', '喷淋水流指示器', '阀位正常', 'B 塔设备区'],
  ['FD-202', 'shopping', 'surface', [-125, 9, 57], '购物中心防火门', 'fire', '防火门监控模块', '关闭到位', '西翼商业疏散口'],
  ['SP-301', 'exhibition', 'surface', [155, 10, 50], '会展喷淋压力', 'fire', '喷淋压力传感器', '0.56 MPa', '会展中心南侧'],
  ['EL-401', 'atrium', 'surface', [19, 10, 59], '中庭应急照明', 'fire', '应急照明控制器', '主电在线', '中庭主入口'],
  ['CR-202', 'shopping', 'surface', [-60, 8, 57], '购物中心客流', 'crowd', '双向客流计数器', '146 人', '西翼主通道'],
  ['CR-301', 'exhibition', 'surface', [95, 10, 63], '会展客流', 'crowd', '双向客流计数器', '118 人', '会展门厅'],
  ['SD-111', 'concourse', 'b1', [-67, 4.2, 47], '商业街烟感', 'fire', '感烟探测器', '待机正常', 'B1 商业主通道'],
  ['HY-221', 'parking', 'b2', [41, 4.3, 35], 'B2 消火栓', 'fire', '消火栓压力监测', '0.41 MPa', 'B2 东侧车道'],
  ['EL-311', 'parking', 'b3', [-48, 4.4, 64], 'B3 应急照明', 'fire', '应急照明控制器', '备用电源正常', 'B3 西侧疏散通道'],
  ['FD-501', 'metro', 'b1', [88, 4, 98], '地铁防火分隔', 'fire', '防火门监控模块', '关闭到位', 'B1 站台连接通道'],
  ['GW-100', 'plaza', 'surface', [35, 3, 95], '广场物联终端', 'equipment', '物联采集网关', '心跳正常', '广场东侧景观带'],
];
const catalog = [
  ...incidentDetectors,
  ...specialistCatalog,
  ...anchorMonitors.map(m => {
    const [family, type] = types[m.id];
    return { ...m, family, type, primary: true };
  }),
  ...additional.map(([id, region, view, anchor, name, family, type, reading, position]) =>
    ({ id, region, view, anchor, name, family, type, reading, position, primary: false })),
];

const eventTemplates = [
  { id: 'ALM-6174', device: 'TB-101', status: 'alert', title: 'B 塔烟感触发', reading: '烟感触发', kind: '火灾报警', minutes: 9, handling: 'open' },
  { id: 'ALM-6173', device: 'B3-201', status: 'alert', title: 'B3 排风设备离线', reading: '设备离线', kind: '设备异常', offline: true, minutes: 21, handling: 'open' },
  { id: 'ALM-6172', device: 'SC-201', status: 'watch', title: '购物中心烟感巡检待确认', reading: '巡检待确认', kind: '消防预警', minutes: 34, handling: 'open' },
  { id: 'ALM-6171', device: 'B2-201', status: 'watch', title: 'B2 一氧化碳读数偏高', reading: '28 ppm', kind: '环境预警', minutes: 51, handling: 'acknowledged' },
  { id: 'ALM-6170', device: 'EL-401', status: 'watch', title: '中庭应急照明巡检提醒', kind: '消防预警', minutes: 68, handling: 'resolved' },
  { id: 'ALM-6169', device: 'CR-202', status: 'watch', title: '购物中心客流预警已解除', kind: '客流预警', minutes: 79, handling: 'resolved' },
];

function dateKey(date) {
  const parts = dateFormat.formatToParts(date);
  return ['year', 'month', 'day'].map(part => parts.find(p => p.type === part).value).join('-');
}
const sessionStart = new Date();
const day = dateKey(sessionStart);
const dayStart = new Date(day + 'T00:00:00+08:00').getTime();
const sessionKey = 'twin-demo-events-v1-' + day;
let saved = {};
try { saved = JSON.parse(localStorage.getItem(sessionKey) || '{}') ?? {}; } catch { /* optional persistence */ }
const events = eventTemplates.map(template => {
  const configured = saved[template.id];
  const handling = ['open', 'acknowledged', 'resolved'].includes(configured) ? configured : template.handling;
  return { ...template, handling, time: Math.max(dayStart, sessionStart.getTime() - template.minutes * 60000) };
});
const listeners = new Set();
const training = new Map();
const trainingHistory = [];
let trainingSequence = 0;
let tick = 0;
const tempBaselines = [24.8, 25.3, 25.7, 23.6, 24.1, 18.9, 24.1, 23.4, 22.5];
const crowdBaselines = [32, 27, 146, 118, 86, 62, 54, 18, 32];
export const formatDate = date => dateKey(date).replaceAll('-', '.');
export const formatTime = date => timeFormat.format(date);
export const percent = value => value.toFixed(1) + '%';

export function snapshot() {
  const incident = readIncident().run;
  const areas = regions.map((region, i) => ({
    id: region.id, name: region.name,
    temperature: Number((tempBaselines[i] + Math.sin(tick * .27 + i * .9) * .43).toFixed(1)),
    people: Math.max(0, crowdBaselines[i] + Math.round(Math.sin(tick * .32 + i * .74) * 6)),
  }));
  const areaIndex = Object.fromEntries(areas.map(area => [area.id, area]));
  if (isIncidentActive(incident)) {
    const area = areaIndex[incident.area.region];
    if (incident.flame > 0 || incident.triggered) area.temperature = Math.round(incident.temperature * 10) / 10;
    if (Object.hasOwn(incident.milestones,'evacuate')) area.people = incident.people-Math.floor(incident.evacuated);
  }
  const allEvents = [...incidentAlarms(), ...training.values(), ...trainingHistory, ...events].sort((a,b)=>b.time-a.time);
  const active = allEvents.filter(event => event.handling !== 'resolved');
  const liveDeviceEvents = new Map();
  for (const event of active) {
    const previous = liveDeviceEvents.get(event.device);
    if (!previous || severity[event.status] > severity[previous.status]) liveDeviceEvents.set(event.device, event);
    if (event.relatedOffline) {
      liveDeviceEvents.set(event.relatedOffline, {status:'alert',offline:true,reading:'模拟通道离线'});
    }
  }
  for (const [id,status,offline,reading] of incidentEffectsForDevices(incident)) {
    liveDeviceEvents.set(id,{status,offline,reading});
  }
  const devices = catalog.map(device => {
    const alarm = liveDeviceEvents.get(device.id);
    const area = areaIndex[device.region];
    let value = nominalReadings[device.id] ?? device.reading;
    if (device.type === '温度传感器' || device.type === '室外环境探头') value = area.temperature.toFixed(1) + ' °C';
    if (device.family === 'crowd') value = area.people + ' 人';
    return { ...device, status: alarm?.status ?? 'normal', online: !alarm?.offline, reading: alarm?.reading ?? value };
  });
  const deviceIndex = Object.fromEntries(devices.map(device => [device.id, device]));
  const alarms = allEvents.map(event => ({ ...event, family: deviceIndex[event.device].family, region: event.explicitRegion??deviceIndex[event.device].region }));
  const activeAlarms = alarms.filter(event => event.handling !== 'resolved');
  const normal = devices.filter(d => d.status === 'normal').length;
  const offline = devices.filter(d => !d.online).length;
  const fireDevices = devices.filter(d => d.family === 'fire');
  const alertCount = activeAlarms.filter(a => a.status === 'alert').length;
  const watchCount = activeAlarms.length - alertCount;
  const onlineRate = (devices.length - offline) * 100 / devices.length;
  const safety = Math.max(0, 100 - alertCount * 1.55 - watchCount * .65 - offline * 1.10);
  const averageTemperature = areas.reduce((sum, area) => sum + area.temperature, 0) / areas.length;
  const people = areas.reduce((sum, area) => sum + area.people, 0);
  const trend = Array.from({ length: 16 }, (_, i) => {
    const lag = 15 - i;
    return {
      temp: averageTemperature + (Math.sin(i * .39 + tick * .06) * .23 + Math.cos(i * .92) * .13) * lag / 5.2,
      people: Math.round(people - lag * (11 + Math.sin(i * .87 + tick * .06) * 3.6)),
    };
  });
  return {
    areas, devices, deviceIndex, alarms, activeAlarms, normal, offline, onlineRate,
    safety, averageTemperature, people, trend, alerts: alertCount, watches: watchCount,
    fireDevices, fireAlarms: activeAlarms.filter(event => event.family === 'fire'),
    fireReady: fireDevices.filter(d => d.online && d.status === 'normal').length,
    closed: alarms.length - activeAlarms.length, incident,
  };
}

export const sceneDevices = catalog;
export function subscribe(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
function notify() {
  const value = snapshot();
  for (const callback of listeners) callback(value);
}
let lastIncident = '';
subscribeIncident(({run}) => {
  const signature = run ? JSON.stringify([run.id,run.status,Math.floor(run.elapsed),Object.keys(run.milestones),
    run.faults,run.effects,run.activeAlarmCount,run.acknowledged]) : '';
  if (signature !== lastIncident) {
    lastIncident=signature;
    notify();
  }
});
export function advance() { tick++; notify(); }
export function handleAlarm(id, action) {
  if (id.startsWith('INC-')) { if (action === 'acknowledged') acknowledgeIncident(id); return; }
  const event = events.find(item => item.id === id);
  const simulated = [...training.entries()].find(([, item]) => item.id === id);
  if (simulated && action === 'resolved') { resolveTraining(simulated[0]); notify(); return; }
  if (simulated && action === 'acknowledged') { simulated[1].handling = action; notify(); return; }
  if (!event || event.handling === 'resolved' || !['acknowledged', 'resolved'].includes(action)) return;
  event.handling = action;
  saved = { ...saved, [id]: action };
  try { localStorage.setItem(sessionKey, JSON.stringify(saved)); } catch { /* optional persistence */ }
  notify();
}

export function setTrainingFault(key, deviceId, status, reading) {
  const definition = specialties[key];
  const device = catalog.find(item => item.id === deviceId);
  if (!definition || !device || !['normal', 'watch', 'alert'].includes(status)) return;
  const previous = training.get(key);
  if (status === 'normal') resolveTraining(key);
  else training.set(key, {
    id: previous?.id ?? ('DEMO-' + key.toUpperCase() + '-' + (++trainingSequence)), specialty: key, device: deviceId, status, reading,
    title: '教学演练 · ' + device.name, kind: key === 'fire' ? '火灾报警' : '教学模拟',
    time: previous?.time ?? Date.now(), handling: 'open',
    relatedOffline: key === 'video' && status === 'alert' ? 'CAM-03' : undefined,
  });
  notify();
}
function resolveTraining(key) {
  const event = training.get(key);
  if (!event) return;
  trainingHistory.unshift({ ...event, handling:'resolved' });
  training.delete(key);
}
export function trainingFault(key) { return training.get(key); }
export function updateTrainingReading(key, reading) {
  const event = training.get(key);
  if (event && event.reading !== reading) {
    event.reading = reading;
    notify();
  }
}
