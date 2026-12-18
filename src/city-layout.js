import reference from './jinji-profile.json' with { type:'json' };
import { prototypeFor } from './city-prototypes.js';
import { transportReservations, tunnelX } from './transport-plan.js';

export const citySeed=20261207;
export const cityExtent=[-2500,-2310,2500,2080];
export const columns=[-2500,-2210,-1930,-1670,-1450,-1270,-1070,-865,-720,-583,-463,-348,-268,-196,-112,-37,37,112,196,268,348,485,606,748,895,1070,1250,1450,1670,1930,2210,2500];
export const nearBank=-272, farBank=-603;
export const bankRows=[[-2310,-2030,-1760,-1545,-1395,-1245,-1095,-945,-795,-705,-660,-625,farBank],
  [nearBank,-247,-176,-94,154,226,321,430,540,681,826,971,1120,1320,1570,1820,2080]];
export const siteRoads={x:[-196,196],z:[-94,154]};
export const bridges=[-583,748];
export const cbdBoundary=[[-760,-1060],[520,-1090],[756,-846],[688,-185],[415,-101],[-624,-102],[-805,-316]];
export const zoneHeight={cbd:[120,294],edge:[60,149],housing:[30,80],neighborhood:[15,45],retail:[8,30],waterfront:[8,40]};
function inPolygon(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[j],[c,d]=polygon[i];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
// Leave the far shore low and preserve the view corridor behind the central arch.
export const inCbd=(x,z)=>inPolygon(x,z,cbdBoundary)&&z<-110&&!(z<-575&&z>-705);
const lobe=(x,center,radius)=>Math.max(0,1-((x-center)/radius)**2)**2;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function referenceField(name,x,z){
  const {grid}=reference;
  const sample=(i,j)=>reference[name][j*grid+i];
  // Rotation, offset and anisotropic scale reassign reference densities to the fictional districts.
  const u=clamp(2.2-z/515+x/2190,0,grid-1),v=clamp(2.35+x/552+z/1810,0,grid-1);
  const a=Math.floor(u),b=Math.floor(v),a2=Math.min(a+1,grid-1),b2=Math.min(b+1,grid-1);
  const m=(p,q,t)=>p+(q-p)*t;
  return m(m(sample(a,b),sample(a2,b),u-a),m(sample(a,b2),sample(a2,b2),u-a),v-b);
}
const shoreFactor=(x,z)=>.82+referenceField('waterEdges',x,z)*.31;
// The bridge abutments stay on the original grid. Three independent park peninsulas reshape the water elsewhere.
export const nearShore=x=>nearBank-shoreFactor(x,nearBank)*(39*lobe(x,-307,188)+31*lobe(x,294,166)+15*lobe(x,1040,188));
export const farShore=x=>farBank+shoreFactor(x,farBank)*(32*lobe(x,-310,205)+32*lobe(x,314,218)+13*lobe(x,1120,230));
export const wheelSite={x:655,z:farShore(655)-22,radius:25,height:33};
export const civicSites=[
  {id:'lake-theatre',type:'theatre',x:307,z:-211,w:61,d:39},
  {id:'bay-garden',type:'park',x:410,z:-206,w:94,d:54},
  {id:'south-square',type:'square',x:149,z:193,w:55,d:40},
  {id:'west-garden',type:'park',x:-305,z:272,w:55,d:62},
  {id:'south-green',type:'park',x:-3,z:277,w:50,d:61},
  {id:'east-passage',type:'square',x:235,z:189,w:41,d:38},
  {id:'central-park',type:'park',x:55,z:369,w:106,d:72},
  {id:'art-museum',type:'museum',x:-413,z:-210,w:71,d:42},
  {id:'shore-terrace',type:'terrace',x:301,z:nearShore(301)-2,w:47,d:14},
];
export const bridgeDeck=[farBank-14,nearBank+14];
export const bridgeApproaches=[[bridgeDeck[0]-21,bridgeDeck[0],-.147,2],[bridgeDeck[1],bridgeDeck[1]+18,2,-.147]];
const arterialWidth=clamp(Math.round(reference.arterialLanes*2*3.35),17,22);
export function roadWidth(axis,value){
  if(siteRoads[axis].includes(value))return 22;
  if(axis==='x'&&bridges.includes(value))return 17;
  if((axis==='x'?[-1930,-1070,-720,-348,348,1070,1930]:[-1760,-1395,-1095,-795,-660,-247,226,430,681,971,1570]).includes(value))return arterialWidth;
  return referenceField('roadDensity',axis==='x'?value:300,axis==='z'?value:-310)>.66?11.5:10;
}

function splitRoad(axis,c,[low,high]){
  const gap=axis==='x'&&c===tunnelX&&low>=nearBank?[10,403]:
    axis==='x'&&siteRoads.x.includes(c)&&low>=nearBank?[-247,480]:
    axis==='x'&&Math.abs(c)<196&&low>=nearBank?[-94,154]:
    axis==='z'&&siteRoads.z.includes(c)?[-720,720]:null;
  return gap?[[low,Math.min(high,gap[0])],[Math.max(low,gap[1]),high]].filter(([a,b])=>b-a>1):[[low,high]];
}

export function surfaceRoadSpans(){
  const spans=[];
  for(const rows of bankRows){
    const through=rows.filter(z=>z!==nearBank&&z!==farBank);
    for(const x of columns){
      const ends=bridges.includes(x)?[rows[0]===nearBank?bridgeApproaches[1][1]:rows[0],rows.at(-1)===farBank?bridgeApproaches[0][0]:rows.at(-1)]:
        [rows[0]+(rows[0]===nearBank?5:0),rows.at(-1)-(rows.at(-1)===farBank?5:0)];
      for(const [a,b] of splitRoad('x',x,ends))spans.push({axis:'x',c:x,a,b,intersections:through});
    }
    for(const z of through){
      const intersections=columns.filter(x=>Math.abs(x)>=196||z<=-94||z>=154);
      for(const [a,b] of splitRoad('z',z,[columns[0],columns.at(-1)]))spans.push({axis:'z',c:z,a,b,intersections});
    }
  }
  return spans;
}

function seeded(seed){
  return (row,col,salt)=>{
    let n=seed^Math.imul(row+45,0x9e3779b1)^Math.imul(col+73,0x85ebca6b)^Math.imul(salt+1,0x27d4eb2d);
    n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  };
}
const round=n=>Math.round(n*100)/100;
const reserved=(x,z,w,d)=>
  (Math.abs(x-wheelSite.x)<40+w/2&&Math.abs(z-wheelSite.z)<31+d/2)||
  (Math.abs(x+552)<20+w/2&&Math.abs(z+892)<17+d/2)||
  civicSites.some(site=>Math.abs(x-site.x)<(site.w+w)/2+3&&Math.abs(z-site.z)<(site.d+d)/2+3)||
  transportReservations.some(([a,b,c,e])=>x+w/2>a&&x-w/2<c&&z+d/2>b&&z-d/2<e);

export function generateCityLayout(seed=citySeed){
  const sample=seeded(seed),lots=[],buildings=[];
  for(const [bank,rows] of bankRows.entries())for(let r=0;r<rows.length-1;r++)for(let c=0;c<columns.length-1;c++){
    const x0=columns[c],x1=columns[c+1],z0=rows[r],z1=rows[r+1];
    if(x0>=-196&&x1<=196&&z0>=-94&&z1<=154)continue;
    const x=(x0+x1)/2,z=(z0+z1)/2,row=bank*20+r;
    const walk=referenceField('walkDensity',x,z);
    const built=referenceField('buildingDensity',x,z);
    const green=referenceField('greenDensity',x,z);
    const pad=3.7+walk*1.7;
    const bounds=[x0+roadWidth('x',x0)/2+pad,z0+roadWidth('z',z0)/2+pad,
      x1-roadWidth('x',x1)/2-pad,z1-roadWidth('z',z1)/2-pad].map(round);
    const width=bounds[2]-bounds[0],depth=bounds[3]-bounds[1];
    if(width<5||depth<5)continue;
    const distance=Math.hypot(x,z*.91);
    const tier=distance<555?'district':distance<1725?'skyline':'horizon';
    const waterfront=r===0&&bank===1||bank===0&&z0>=-625;
    const civic=bank===1&&Math.abs(x)<38&&z1<=-94&&z0>=-272;
    const eastHub=lobe(x,455,490)*lobe(z,-790,330);
    const westHub=lobe(x,-448,260)*lobe(z,-182,156);
    const nearHub=lobe(x,-270,420)*lobe(z,280,340)+.76*lobe(x,325,370)*lobe(z,290,330);
    const shoreHub=.53*lobe(z,-760,320)*Math.max(lobe(x,-820,920),lobe(x,1030,990));
    const hub=Math.max(eastHub,westHub,nearHub,shoreHub);
    const cbd=inCbd(x,z)&&!waterfront;
    const district=civic?'civic':waterfront?'waterfront':cbd?'cbd':hub>.29?'edge':
      z>215&&Math.abs(x)>160&&Math.abs(x)<680?'housing':Math.abs(x)<480&&z>nearBank&&z<430?'mixed':'neighborhood';
    const park=waterfront||civic||sample(row,c,0)<(cbd?.09:.17)+green*.17-built*.055-hub*.06||[-268,196].includes(x0)&&z0===154;
    lots.push({bounds,tier,park,civic,district,seed:row*100+c});
    if(park)continue;
    const count=tier!=='horizon'&&width>83-built*20&&depth>48?2:1;
    for(let j=0;j<count;j++){
      const cellWidth=width/count, px=bounds[0]+(j+.5)*cellWidth+(sample(row,c,4+j)-.5)*cellWidth*.12;
      const pz=bounds[1]+depth*(.38+sample(row,c,7+j)*.23);
      const band=clamp(sample(row,c,18+j)+(cbd?.29:district==='edge'?.12:district==='housing'?(sample(row,c,18+j)-.49)*-.30:0),0,.999);
      const type=band>.78-hub*.17?'office':band>.64-hub*.14?'business':band>.55-hub*.12?'hotel':band>.30?'residential':band>.19?'retail':band>.13?'civic':'street';
      const low=['retail','civic','street'].includes(type);
      const w=Math.min(cellWidth*.83, type==='street'?cellWidth*.68:23+sample(row,c,j+27)*39);
      const d=Math.min(depth*.76,(type==='street'?13:19)+sample(row,c,j+42)*28);
      if(reserved(px,pz,w,d)||w<10||d<9)continue;
      const coreTower=Math.abs(px)<206&&pz>-247&&pz<-94;
      const rise=sample(row,c,j+54);
      const sightline=pz>154&&pz<455&&Math.abs(px+.34*(pz-75))<86;
      const zone=waterfront?'waterfront':low?'retail':cbd?'cbd':district==='edge'?'edge':district==='housing'?'housing':'neighborhood';
      const [bottom,top]=zoneHeight[zone];
      const peak=Math.max(lobe(px,-447,306)*lobe(pz,-818,245),lobe(px,276,331)*lobe(pz,-850,226),.64*lobe(px,-445,246)*lobe(pz,-190,100));
      const grade=zone==='cbd'?clamp(rise*.24+peak*.85+.08,0,1):clamp(rise*.61+hub*.24+built*.12,0,1);
      const height=coreTower?8+rise*21:sightline?8+rise*18:bottom+(top-bottom)*grade;
      const distanceToPlaza=Math.hypot(px,(pz-70)*1.15);
      const h=distanceToPlaza<395&&pz>154?Math.min(height,42+rise*31+Math.max(0,distanceToPlaza-215)*.20):height;
      buildings.push({x:round(px),z:round(pz),w:round(w),d:round(d),h:round(h),tier,type,zone,
        prototype:prototypeFor(type,sample(row,c,67+j),h),variant:Math.floor(sample(row,c,j+75)*4),id:row*1000+c*10+j});
    }
  }
  // Allow a compact secondary cluster while reserving 80% of towers above 180 m for the main CBD.
  const primaryCount=buildings.filter(building=>building.zone==='cbd'&&building.h>=180).length;
  const satellite=buildings.filter(b=>b.x>-1860&&b.x<-1010&&b.z<-1170&&b.z>-1940&&['office','business','hotel'].includes(b.type))
    .sort((a,b)=>Math.hypot(a.x+1450,a.z+1560)-Math.hypot(b.x+1450,b.z+1560));
  satellite.slice(0,Math.round(primaryCount/4)).forEach((building,i)=>{
    building.h=round(182+21*(1-i/Math.max(1,primaryCount/4)));building.zone='satellite';
    building.prototype=prototypeFor(building.type,sample(building.id,7,92),building.h);
  });
  return {seed,extent:cityExtent,source:{attribution:reference.attribution,license:reference.license,method:'Resampled density, corridors and shore profile'},lots,buildings};
}
