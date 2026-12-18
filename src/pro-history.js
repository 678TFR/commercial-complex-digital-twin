import { T,box,colors as C,group,label,room } from './pro-scene-kit.js';
import { specialties } from './professional-config.js';
import { formatDate, formatTime, regionNames } from './safety-data.js';

const proTypes=Object.keys(specialties).filter(key=>key!=='history');
export const historyZones=Object.entries(regionNames);
const zones=historyZones;
const colors=[0x66c9ef,0x8c9ef1,0xd4a271,0x6bcbaa];
const levels=['正常','预警','危险'];
export function historyDays(){
  return Array.from({length:7},(_,i)=>formatDate(new Date(Date.now()-(6-i)*86400000)).replaceAll('.','-'));
}
function hash(value){ const n=Math.sin(value*91.7+71.39)*43857.43; return n-Math.floor(n); }
export function historyRecords(events=[]){
  const days=historyDays();
  const entries=[];
  for(const [i,date] of days.entries())for(const [j,[zone,name]] of zones.entries())for(const [k,type] of proTypes.entries()) {
    const seed=Number(date.replaceAll('-',''))%10000+j*83+k*188;
    const count=Math.floor(hash(seed)*4)+(hash(seed-2)>.9?1:0);
    for(let a=0;a<count;a++){
      const severity=hash(seed+a*41.5+16);
      entries.push({date,day:i,zone,name,type,state:severity>.87?'危险':severity>.37?'预警':'正常',
        time:String(8+Math.floor(hash(seed+a*61)*13)).padStart(2,'0')+':'+String(Math.floor(hash(seed+a*79)*60)).padStart(2,'0'),
        value:Math.round((71+hash(seed+a*13)*28)*10)/10, source:'七日模拟样本'});
    }
  }
  for(const event of events){
    const time=new Date(event.time);
    const date=formatDate(time).replaceAll('.','-');
    const day=days.indexOf(date);
    if(day<0)continue;
    const fallback={fire:'fire',environment:'garage',equipment:'electric',crowd:'evacuation'};
    entries.push({date,day,zone:event.region,name:regionNames[event.region],type:event.historyType||event.specialty||fallback[event.family]||'electric',
      state:event.status==='alert'?'危险':'预警',time:formatTime(time).slice(0,5),
      value:event.offline?97.9:100,incident:event.incident?event.id:null,
      source:event.incident?'消防事故模拟 · '+event.id:event.specialty?'教学演练 · '+event.id:'综合体模拟台账 · '+event.id});
  }
  return entries.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
}
export function csvText(rows){
  const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
  return '\uFEFF'+[['日期','时间','区域','专业','风险','设备在线率（%）','来源'],...rows.map(row=>[row.date,row.time,row.name,specialties[row.type].name,row.state,row.value,row.source])]
    .map(row=>row.map(quote).join(',')).join('\r\n');
}
export function exportCsv(rows){
  const url=URL.createObjectURL(new Blob([csvText(rows)],{type:'text/csv;charset=utf-8'}));
  const download=document.createElement('a');
  download.href=url;download.download='专业监测近7日.csv';download.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function buildHistoryScene(scene,initial){
  room(scene,40,32,1);
  const bars=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color:0xffffff,roughness:.56}),zones.length*14);
  bars.userData.historySeries=true;
  bars.frustumCulled=false;scene.add(bars);
  const m=new T.Matrix4();const scale=new T.Vector3(),pos=new T.Vector3();const q=new T.Quaternion();
  const dates=historyDays();
  dates.forEach((date,i)=>label(scene,date.slice(5),-14+i*4.6,.45,14.8,3));
  zones.forEach(([,name],i)=>label(scene,name,-17.5,.43,12-i*3.1,3.4));
  const selected=new T.Group();scene.add(selected);
  box(selected,0,.06,0,3,.09,3.4,C.teal,true);
  const segments=[];
  for(let i=0;i<zones.length*7;i++)segments.push({x:i%7,z:Math.floor(i/7)});
  function repaint(rows,split,chosen){
    segments.forEach(({x,z},i)=>{
      const values=rows.filter(row=>row.day===x&&row.zone===zones[z][0]&&row.state!=='正常');
      const warned=values.filter(row=>row.state==='预警').length*.51;
      const dangerous=values.filter(row=>row.state==='危险').length*.51;
      for(const [index,height] of [warned,Math.max(0,dangerous)].entries()){
        scale.set(split?1.13:2.65,Math.max(0,height),1.88);
        pos.set(-14+x*4.6+(split?(index? .65:-.65):0),height/2+(index&&!split?warned:0),12-z*3.1);
        m.compose(pos,q,scale);bars.setMatrixAt(i*2+index,m);
        bars.setColorAt(i*2+index,new T.Color(index?0xef8791:colors[z%colors.length]));
      }
    });
    bars.instanceMatrix.needsUpdate=true;if(bars.instanceColor)bars.instanceColor.needsUpdate=true;
    selected.visible=Number.isInteger(chosen);
    if(selected.visible)selected.position.set(-14+chosen*4.6,0,14.4);
  }
  repaint(initial||[],false,null);
  return {target:[0,1,0],distance:52,history:repaint};
}
