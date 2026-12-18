export const roadRoutes=[
  {id:'site-road-x--94',name:'后场商务大道',axis:'x',center:-94,from:-690,to:690,bias:.12,real:null},
  {id:'site-road-x-154',name:'广场前大道',axis:'x',center:154,from:-690,to:690,bias:.58,real:null},
  {id:'site-road-z--196',name:'西翼环路',axis:'z',center:-196,from:-237,to:465,bias:.37,real:null},
  {id:'site-road-z-196',name:'会展东路',axis:'z',center:196,from:-237,to:465,bias:.24,real:null},
];
export const trafficLevels={0:'未知',1:'畅通',2:'缓行',3:'拥堵'};
export function simulatedRoad(route,scenario){
    const load=route.bias+({normal:.1,rush:.40,diversion:.29}[scenario]??.1)+(scenario==='diversion'&&route.center===-196?.37:0);
    const status=load>=.76?3:load>=.49?2:1;
    return {id:route.id,name:route.name,source:'simulated',status,speed:[0,34,21,10][status],transport:'场景动画'};
}
export function simulatedTraffic(scenario){
  return roadRoutes.map(route=>simulatedRoad(route,scenario));
}
// A mapping requires a matched provider segment and direction, not just a similar road name.
export function mapTraffic(payload,base,source='online',routes=roadRoutes){
  const updatedAt=Number(payload?.observedAt);
  if(payload?.provider!=='amap'||!Array.isArray(payload.segments)||!Number.isFinite(updatedAt)||updatedAt<=0)return base;
  return base.map(row=>{
    const link=routes.find(route=>route.id===row.id)?.real;
    if(!link)return row;
    const match=payload.segments.find(s=>s.id===link.segmentId&&s.name===link.name&&s.direction===link.direction);
    if(!match||![1,2,3].includes(match.status)||!Number.isFinite(match.speed)||match.speed<0)return row;
    return {...row,source,status:match.status,speed:match.speed,updatedAt,realRoad:link.name,
      incidents:Array.isArray(match.incidents)?match.incidents.filter(i=>typeof i==='string'&&i.trim()).slice(0,5):[]};
  });
}
export async function loadTrafficProxy(url,fetcher=fetch){
  const response=await fetcher(url,{signal:AbortSignal.timeout(9500),credentials:'omit'});
  if(!response.ok)throw new Error('交通代理 HTTP '+response.status);
  const data=await response.json();
  if(!mapTraffic(data,simulatedTraffic('normal')).some(row=>row.source==='online'))throw new Error('代理未返回已核验映射的可用路段');
  return data;
}
