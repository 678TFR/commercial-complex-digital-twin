const datum=-.145;
const row=(id,name,type,width,lanes,points,profile,from,to,extra={})=>({id,name,type,width,lanes,
  centerline:points,profile,from,to,direction:'both',bridge:false,tunnel:false,source:'虚构规划 · OSM 路网形态参考',modified:true,traffic:'模拟',...extra});

export const tunnelX=348;
export const tunnelBounds=[52,362];
export const tunnelPortals=[[52,145],[235,362]];
export const interchange={x:-463,z:565,low:10.8,high:20.4,lanes:6,width:25.2,outerLane:9.55};
export const transportReservations=[[-501,-179,-456,345],[-465,-220,-420,390],
  [-437,257,-348,331],[-583,291,-475,334],[332,48,364,149],[332,230,364,364],
  [-665,365,-254,768],[-1338,547,1080,583],[-482,330,-444,1100],[332,515,396,579]];

const nsStation=z=>(1090-z)/1246;
const ewStation=x=>(x+1330)/2400;
const mainAxes={ns:{id:'west-south',forward:[0,-1],station:([,z])=>nsStation(z)},
  ew:{id:'south-cross-express',forward:[1,0],station:([x])=>ewStation(x)}};
const rotate=([x,z],quarter)=>[
  [x,z],[-z,x],[-x,-z],[z,-x],
][quarter];
const world=([x,z],quarter)=>{const [a,b]=rotate([x,z],quarter);return [interchange.x+a,interchange.z+b];};
const axisFor=([x])=>x?'ew':'ns';
const dot=([x,z],[a,b])=>x*a+z*b;
const {outerLane,low,high}=interchange;

// Four different loop radii and wider semidirect curves reuse the same endpoint
// construction, so the tangent and right-hand lane agree at the gore.
function ramp(quarter,directed){
  const radius=(directed?[155,170,147,163]:[58,71,64,77])[quarter];
  const cx=radius+outerLane,cz=directed?cx:-cx;
  const arc=directed?Math.PI/2:Math.PI*1.5;
  const points=[];
  const samples=directed?15:28;
  for(let i=0;i<samples;i++){
    const a=Math.PI+i/(samples-1)*arc;
    points.push(world([cx+radius*Math.cos(a),cz+radius*Math.sin(a)],quarter));
  }
  const entry=rotate([0,-1],quarter),exit=rotate([directed?1:-1,0],quarter);
  const inAxis=axisFor(entry),outAxis=axisFor(exit);
  const id=`south-${directed?'direct':'loop'}-${quarter+1}`;
  const h=axis=>axis==='ns'?low:high;
  const join=(axis,heading,point)=>({edge:mainAxes[axis].id,station:mainAxes[axis].station(point),direction:dot(heading,mainAxes[axis].forward)>0?1:-1});
  return row(id,`星湾南互通 · ${directed?'定向':'环形'}匝道 ${quarter+1}`,directed?'半定向匝道':'环形转向匝道',6.6,1,points,
    [[0,h(inAxis)],[.12,h(inAxis)],[.88,h(outAxis)],[1,h(outAxis)]],id+'-entry',id+'-exit',
    {bridge:true,direction:'forward',interchange:true,radius,
      junctions:[join(inAxis,entry,points[0]),join(outAxis,exit,points.at(-1))]});
}
// Keep one connector per quadrant. The southeast quadrant uses the wider
// directional connector, leaving its center open and avoiding woven decks.
const turningEdges=[0,2,3].map(quarter=>ramp(quarter,false)).concat(ramp(0,true));
const eastTurn=Array.from({length:16},(_,i)=>{
  const angle=Math.PI-Math.PI*.5*i/15;
  return [390+42*Math.cos(angle),523+42*Math.sin(angle)];
});

export const transportEdges=[
  row('west-south','西环南北快速路','高架快速路',25.2,6,[[-463,1090],[-463,-156]],
    [[0,datum],[nsStation(1010),datum],[nsStation(795),low],[nsStation(225),low],[nsStation(-156),12.8]],'west-south-ground','west-split',{bridge:true,interchange:true}),
  row('south-cross-express','南湾东西快速路','高架快速路',25.2,6,[[-1330,565],[1070,565]],
    [[0,datum],[ewStation(-1200),datum],[ewStation(-690),high],[ewStation(-217),high],[ewStation(325),datum],[1,datum]],
    'south-express-west','south-express-east',{bridge:true,interchange:true}),
  ...turningEdges,
  row('west-express','西环高架商务段','高架快速路',25.2,6,[[-463,-156],[-463,-247],[-463,-386]],[[0,12.8],[1,12.8]],'west-split','west-lake-south',{bridge:true}),
  row('west-lake-link','星湾跨湖斜拉桥','跨湖桥梁',25.2,6,[[-463,-386],[-463,-550],[-463,-652]],[[0,12.8],[1,12.8]],'west-lake-south','west-lake-north',{bridge:true,cable:true}),
  row('west-north','西环高架北接线','高架快速路',25.2,6,[[-463,-652],[-463,-859],[-463,-1130]],[[0,12.8],[.29,12.8],[.79,datum],[1,datum]],'west-lake-north','west-north-ground',{bridge:true}),
  row('west-node-on','西环立交 · 东侧上行匝道','高架匝道',7.1,1,[[-348,321],[-392,321],[-427,283],[-432,131],[-440,8],[-454,-94],[-463,-131],[-463,-156]],[[0,datum],[.22,datum],[.73,12.8],[1,12.8]],'west-east-feeder','west-split',{bridge:true,direction:'forward',mergeSide:1}),
  row('west-node-off','西环立交 · 西侧下行匝道','高架匝道',7.1,1,[[-463,-156],[-463,-132],[-473,-102],[-489,8],[-490,194],[-493,283],[-531,321],[-583,321]],[[0,12.8],[.24,12.8],[.83,datum],[1,datum]],'west-split','west-west-feeder',{bridge:true,direction:'forward',mergeSide:-1}),
  row('east-tunnel','会展东路下穿通道','下穿隧道',17.2,4,[[348,10],[348,52],[348,145],[348,235],[348,362],[348,403]],
    [[0,datum],[42/393,datum],[135/393,-8.7],[225/393,-8.7],[352/393,datum],[1,datum]],'east-south-approach','east-north-approach',{tunnel:true,covered:[145,235],pedestrian:true}),
  row('east-feeder','会展东路辅道','连接辅道',17,4,[[348,403],[348,523]],[[0,datum],[1,datum]],'east-north-approach','south-feed-entry',{sharedSurface:true}),
  row('east-feed-turn','会展东路 · 南湾快速路入口','地面转向连接',7.1,1,eastTurn,[[0,datum],[1,datum]],'south-feed-entry','south-feed-express',
    {junctions:[{edge:'east-feeder',station:1,direction:1},{edge:'south-cross-express',station:ewStation(390),direction:1}],direction:'forward'}),
];

export const drivingPaths=[
  {id:'west-ring-main',edges:['west-south','west-express','west-lake-link','west-north'],reverse:true,lanes:[2.6,6.1,9.55],express:true},
  {id:'south-cross-main',edges:['south-cross-express'],reverse:true,lanes:[2.6,6.1,9.55],express:true},
  {id:'west-ring-on',edges:['west-node-on','west-express','west-lake-link','west-north'],reverse:false,lanes:[2.65]},
  {id:'west-ring-off',edges:['west-north','west-lake-link','west-express','west-node-off'],backward:[true,true,true,false],reverse:false,lanes:[2.65]},
  {id:'east-underpass',edges:['east-tunnel'],reverse:true,lanes:[2.50,5.90]},
  ...turningEdges.map(edge=>{
    const [entry,exit]=edge.junctions;
    const start=entry.station-entry.direction*(entry.edge==='west-south'?.072:.044);
    const end=exit.station+exit.direction*(exit.edge==='west-south'?.104:.061);
    return {id:edge.id+'-traffic',edges:[entry.edge,edge.id,exit.edge],
      spans:[[start,entry.station],[0,1],[exit.station,end]],reverse:false,lanes:[outerLane],express:true,turning:true};
  }),
  {id:'underpass-express',edges:['east-tunnel','east-feeder','east-feed-turn','south-cross-express'],
    spans:[[0,1],[0,1],[0,1],[ewStation(390),ewStation(1060)]],reverse:false,lanes:[2.6],express:true,turning:true},
];

export function roadHeight(edge,t){
  const i=edge.profile.findIndex(([station])=>station>=t);
  if(i<1)return edge.profile[i===0?0:edge.profile.length-1][1];
  const [a,h]=edge.profile[i-1],[b,k]=edge.profile[i];
  const u=(t-a)/(b-a);
  return h+(k-h)*u*u*(3-2*u);
}
export const tunnelEdge=transportEdges.find(edge=>edge.tunnel);
export const tunnelHeight=z=>roadHeight(tunnelEdge,(z-10)/393);
export const transportGroundOpenings=tunnelPortals.map(([a,b])=>[tunnelX-8.65,a,tunnelX+8.65,b]);
