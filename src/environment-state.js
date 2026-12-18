import { loadWeather, simulatedWeather } from './weather-service.js';
import { loadTrafficProxy, mapTraffic, roadRoutes, simulatedTraffic } from './traffic-service.js';

const weatherKey='facility-weather-v1',trafficKey='facility-traffic-v1';
export const stateLabels={online:'在线真实数据',cached:'最近一次缓存',simulated:'离线模拟'};
const stored=key=>{try{return JSON.parse(globalThis.localStorage.getItem(key));}catch{return null;}};
const save=(key,value)=>{try{globalThis.localStorage.setItem(key,JSON.stringify(value));}catch{/* in-memory state remains available */}};
const weatherCache=stored(weatherKey);
let transportCache=stored(trafficKey);
const trafficProxy=import.meta.env?.VITE_TRAFFIC_PROXY;
const listeners=new Set();
const state={weather:{source:weatherCache?.observedAt?'cached':'simulated',data:weatherCache?.observedAt?weatherCache:simulatedWeather,
  pending:false,error:''},manual:{rain:0,wind:12,direction:135,fog:.12,cloud:50},mode:'live',effects:true,roadColors:false,
  scenario:'normal',traffic:mapTraffic(transportCache,simulatedTraffic('normal'),'cached'),trafficPending:false,trafficError:''};
export const environmentState=()=>state;
export function onEnvironmentChange(listener){listeners.add(listener);return ()=>listeners.delete(listener);}
function notify(){for(const listener of listeners)listener(state);}
export function adjustEnvironment(patch){
  Object.assign(state,patch);
  if(Object.hasOwn(patch,'scenario'))state.traffic=mapTraffic(transportCache,simulatedTraffic(state.scenario),state.traffic.some(r=>r.source==='online')?'online':'cached');
  notify();
}
export async function refreshWeather(request=loadWeather){
  if(state.weather.pending)return;
  state.weather={...state.weather,pending:true,error:''};notify();
  try{
    const data=await request();
    const stale=Date.now()-data.observedAt>3*3600000;
    save(weatherKey,data);
    state.weather={source:stale?'cached':'online',data,pending:false,error:stale?'返回的天气时次超过 3 小时。':''};
  }catch{
    state.weather={...state.weather,source:state.weather.data.observedAt?'cached':'simulated',pending:false,error:'天气网络请求失败，正在使用备用数据。'};
  }
  notify();
}
export async function refreshTraffic(){
  if(state.trafficPending)return;
  if(!trafficProxy||!roadRoutes.some(r=>r.real)){
    state.traffic=simulatedTraffic(state.scenario);state.trafficCheckedAt=Date.now();notify();return;
  }
  state.trafficPending=true;state.trafficError='';notify();
  try{
    transportCache=await loadTrafficProxy(trafficProxy);save(trafficKey,transportCache);
    const source=Date.now()-transportCache.observedAt>10*60000?'cached':'online';
    state.traffic=mapTraffic(transportCache,simulatedTraffic(state.scenario),source);
  }catch{
    state.trafficError='交通代理不可用，正在使用缓存或模拟数据。';
    state.traffic=mapTraffic(transportCache,simulatedTraffic(state.scenario),'cached');
  }finally{state.trafficPending=false;state.trafficCheckedAt=Date.now();notify();}
}
export function effectiveWeather(){
  if(state.mode==='manual')return {...state.manual,source:'simulated'};
  const {data,source}=state.weather;
  return {rain:data.rain*3600/(data.interval||900),cloud:data.cloud,wind:data.wind,direction:data.direction,
    fog:data.visibility===null?0:Math.max(0,Math.min(1,1-data.visibility/9000)),source};
}
export function weatherWind({direction,wind}){
  const a=direction*Math.PI/180;return {x:-Math.sin(a)*wind/3.6,z:Math.cos(a)*wind/3.6};
}
export function incidentEnvironment(){
  const weather=effectiveWeather();
  const roads=simulatedTraffic(state.scenario);
  const route=roads.find(r=>r.id==='site-road-x-154');
  return {weather,weatherMode:state.mode,arrivalSeconds:Math.round(400/(route.speed/3.6)),trafficScenario:state.scenario};
}
