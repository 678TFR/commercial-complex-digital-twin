const reference={latitude:'31.3125',longitude:'120.675',timezone:'Asia/Shanghai'};
const fields=['temperature_2m','relative_humidity_2m','weather_code','wind_speed_10m','wind_direction_10m','precipitation','cloud_cover'];
export const weatherUrl='https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({...reference,current:fields.join(','),hourly:'visibility',forecast_days:'1',timeformat:'unixtime'});
export const simulatedWeather={temperature:22,humidity:76,code:2,wind:12,direction:135,rain:0,cloud:40,visibility:16000,interval:900};
export function weatherLabel(code){
  if(code===0)return '晴';if(code===1||code===2)return '少云 / 多云';if(code===3)return '阴';
  if(code===45||code===48)return '雾';if(code>=95)return '雷雨';
  if(code>=71&&code<=77||code===85||code===86)return '降雪';
  if(code>=51)return '降雨';return '天气未知';
}
export function parseWeather(payload,receivedAt=Date.now()){
  const c=payload?.current;
  if(!Number.isFinite(c?.time)||fields.some(key=>!Number.isFinite(c[key])))throw new Error('天气响应缺少当前读数');
  const samples=payload.hourly?.time??[];
  const index=samples.reduce((nearest,t,i)=>nearest<0||Math.abs(t-c.time)<Math.abs(samples[nearest]-c.time)?i:nearest,-1);
  const visibility=payload.hourly?.visibility?.[index];
  return {temperature:c.temperature_2m,humidity:c.relative_humidity_2m,code:c.weather_code,wind:c.wind_speed_10m,
    direction:c.wind_direction_10m,rain:c.precipitation,cloud:c.cloud_cover,visibility:Number.isFinite(visibility)?visibility:null,
    visibilityTime:Number.isFinite(visibility)?samples[index]*1000:null,interval:c.interval??900,observedAt:c.time*1000,receivedAt};
}
export async function loadWeather(fetcher=fetch){
  const response=await fetcher(weatherUrl,{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('天气接口 HTTP '+response.status);
  return parseWeather(await response.json());
}
