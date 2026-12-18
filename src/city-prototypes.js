const rectangle=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
const chamfer=[[-.39,-.5],[.39,-.5],[.5,-.36],[.5,.36],[.39,.5],[-.39,.5],[-.5,.36],[-.5,-.36]];
const rounded=Array.from({length:16},(_,i)=>{
  const a=(i+.5)*Math.PI/8;
  return [.5*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.44,.5*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.44];
});
const oval=Array.from({length:16},(_,i)=>[.5*Math.cos(i*Math.PI/8),.5*Math.sin(i*Math.PI/8)]);
export const footprints={
  rectangle,chamfer,rounded,oval,
  wedge:[[-.5,-.45],[.22,-.5],[.5,-.16],[.37,.5],[-.3,.41],[-.5,.19]],
  corner:[[-.5,-.5],[.5,-.5],[.5,.03],[.03,.03],[.03,.5],[-.5,.5]],
  bow:[[-.48,-.5],[.26,-.5],[.5,-.26],[.48,.2],[.30,.43],[0,.5],[-.32,.43],[-.5,.22]],
  cross:[[-.25,-.5],[.25,-.5],[.25,-.26],[.5,-.26],[.5,.26],[.25,.26],[.25,.5],[-.25,.5],[-.25,.26],[-.5,.26],[-.5,-.26],[-.25,-.26]],
};

// Each tier describes a footprint, relative centre, occupied height range and cap profile.
const section=(shape,x,z,w,d,base,top,taper=1,skin=null)=>({shape,x,z,w,d,base,top,taper,skin});
const prototype=(name,facade,trim,sections)=>({name,facade,trim,sections});
const podium=(top=.16)=>section('chamfer',0,0,1,1,0,top,1,'shop');
export const cityPrototypes={
  curtain:prototype('竖向幕墙写字楼','office','fins',[podium(),section('rectangle',-.04,0,.78,.83,.16,1)]),
  twin:prototype('双塔商务楼','office','crown',[podium(.19),section('chamfer',-.258,0,.46,.74,.19,1),section('rectangle',.249,.08,.47,.78,.19,.83)]),
  terraces:prototype('退台办公楼','office','bands',[section('rectangle',0,0,1,1,0,.38),section('chamfer',-.085,-.085,.79,.78,.38,.72),section('rectangle',-.16,-.14,.53,.63,.72,1)]),
  podium:prototype('高层商业裙楼','office','frame',[podium(.24),section('rectangle',.06,-.04,.64,.66,.24,1)]),
  radius:prototype('圆角玻璃大厦','office','bands',[podium(.1),section('rounded',0,0,.89,.93,.1,1,.95)]),
  wedge:prototype('斜切平面写字楼','office','edge',[podium(.12),section('wedge',0,0,.95,.91,.12,1,.77)]),
  compound:prototype('双翼高层住宅','home','bands',[section('cross',0,0,1,.97,0,.87),section('rectangle',0,0,.50,.60,.87,1)]),
  balcony:prototype('阳台住宅塔楼','home','balcony',[section('rectangle',0,0,.91,.89,0,.91),section('rectangle',-.07,-.06,.57,.59,.91,1)]),
  neighborhood:prototype('错列住宅社区','home','balcony',[section('rectangle',-.255,.14,.44,.69,0,.76),section('rectangle',.25,-.13,.45,.70,0,1)]),
  hotel:prototype('高端城市酒店','hotel','crown',[podium(.19),section('chamfer',0,-.09,.79,.80,.19,.94),section('oval',0,-.10,.66,.63,.94,1)]),
  retailRow:prototype('沿街商业骑楼','shop','frame',[section('rectangle',0,.035,1,.89,0,.56),section('corner',.04,-.07,.86,.78,.56,1)]),
  mall:prototype('城市购物中心','shop','bands',[section('rounded',0,0,1,1,0,.78),section('rectangle',.06,0,.72,.68,.78,1)]),
  culture:prototype('城市文化中心','stone','frame',[section('corner',0,0,.98,1,0,.82),section('chamfer',.23,-.275,.49,.43,.82,1)]),
  theater:prototype('表演艺术馆','stone','edge',[section('bow',0,0,1,.99,0,.42,1,'shop'),section('bow',0,.005,.99,.98,.42,1,.63)]),
  gallery:prototype('现代艺术展览馆','stone','fins',[section('rectangle',-.23,0,.53,.94,0,.84),section('rectangle',.25,-.11,.48,.71,0,1),section('rectangle',.06,.27,.42,.43,0,.57,1,'shop')]),
  waterfront:prototype('滨水休闲商业','shop','frame',[section('bow',0,0,1,.98,0,.62),section('rounded',-.16,-.09,.61,.68,.62,1)]),
  civic:prototype('城市公共服务中心','stone','fins',[section('cross',0,0,.97,1,0,.75),section('rectangle',0,0,.51,.59,.75,1)]),
  beacon:prototype('流线地标商务塔','office','edge',[podium(.12),section('oval',0,0,.95,.96,.12,.64),section('oval',.034,-.03,.92,.92,.64,1,.68)]),
};

const types={
  office:['curtain','twin','wedge','beacon','radius'],
  business:['terraces','podium','radius','twin','curtain'],
  residential:['balcony','compound','neighborhood'],
  hotel:['hotel'],
  street:['retailRow','waterfront'],
  retail:['mall','retailRow','waterfront'],
  civic:['civic','culture','gallery','theater'],
};
export function prototypeFor(type,sample,height){
  const pool=height<26&&type==='residential'?['neighborhood']:types[type];
  return pool[Math.floor(sample*pool.length)];
}

export function sectionPlacement(spec,part){
  const {x,z,w,d,h}=spec;
  return {x:x+w*part.x,z:z+d*part.z,w:w*part.w,d:d*part.d,y:-.15+h*part.base,h:h*(part.top-part.base)};
}
