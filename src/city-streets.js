import { random } from './building.js';
import { box, glow, lightQuad, mapSurface, paint, streetLightWash } from './urban-geometry.js';
import { addCityTree, batchedTiles, cityVegetation } from './city-districts.js';
import { bridgeApproaches, bridges, roadWidth, surfaceRoadSpans } from './city-layout.js';
import { cityRoad } from './scene-objects.js';

const asphalt=mapSurface(paint(0x30363b,.80),'asphalt',7.5,.58);
const paving=mapSurface(paint(0x4e5760),'pavers',3.1,.64);
const verge=mapSurface(paint(0x405746),'grass',4.4,.53);
const marking=paint(0x768083);
const centerLine=paint(0x8a805e);
const pole=paint(0x485054);
const light=glow(0xe9d4ba,1.06);
const signalRed=glow(0x9c5550,1.2);
const signalGreen=glow(0x4a987d,1.1);

export function drawCityStreets(city){
  const roads=[],walks=[],grass=[],white=[],yellow=[],posts=[],lamps=[],bark=[],crowns=[],routeSpecs=[],pools=[],signalsA=[],signalsB=[];
  function road(axis,c,a,b,intersections){
    const vertical=axis==='x',w=roadWidth(axis,c),main=w>=17;
    const coord=(t,o)=>vertical?[c+o,t]:[t,c+o];
    const row=(target,t,o,y,l,h,width)=>{
      const [x,z]=coord(t,o);target.push([x,y,z,vertical?width:l,h,vertical?l:width]);
    };
    row(walks,(a+b)/2,0,-.202,b-a,.076,w+6.4);
    row(roads,(a+b)/2,0,-.19,b-a,.079,w);
    const [x,z]=coord((a+b)/2,0),direction=vertical?'南北向':'东西向';
    const id='city-road-'+axis+'-'+c+'-'+a;
    const record=cityRoad(id,'滨水路网 · '+direction+' '+Math.abs(c)+'号线',x,z,w,direction);
    roads.at(-1).sceneObject=record;
    const edges=intersections.filter(x=>x>a&&x<b);
    const clear=(t,m)=>!edges.some(x=>Math.abs(x-t)<roadWidth(vertical?'z':'x',x)/2+m);
    const from=Math.max(a+5,-950),to=Math.min(b-5,910);
    if(main&&Math.abs(c)<1030&&to-from>90){
      const spec={id,name:record.name,axis:vertical?'z':'x',center:c,from,to,bias:.12+random(c*.349+a)*.41,
        lane:w*.24,signals:edges.filter(t=>roadWidth(vertical?'z':'x',t)>=17),supplemental:true};
      routeSpecs.push(spec);record.traffic=spec;
    }
    for(let t=a+8;t<b-7;t+=main?12:15){
      if(!clear(t,7))continue;
      row(yellow,t,0,-.137,main?5.6:3.6,.018,.15);
      if(main)for(const sign of [-1,1])row(white,t,sign*w*.239,-.136,4.6,.02,.14);
    }
    if(main&&Math.hypot(x,z)<720){
      const start=Math.max(a,-530),end=Math.min(b,510);
      const breaks=[start,...edges.filter(t=>t>start&&t<end),end];
      for(let i=1;i<breaks.length;i++){
        const from=breaks[i-1]+7,to=breaks[i]-7;
        if(to-from<9)continue;
        for(const side of [-1,1]){
          const [lx,lz]=coord((from+to)/2,side*w*.23);
          pools.push([lx,-.129,lz,w*.56,1,to-from,vertical?0:Math.PI/2]);
        }
      }
    }
    for(let t=a+15;t<b-10;t+=main?32:43){
      const [x,z]=coord(t,0);
      if(!clear(t,10)||Math.hypot(x,z)>970)continue;
      for(const sign of [-1,1]){
        row(posts,t,sign*(w/2+1.3),2.83,.21,5.95,.21);
        row(posts,t,sign*(w/2+.67),5.60,.24,.16,1.41);
        row(lamps,t,sign*(w/2+.09),5.5,.37,.17,.75);
        if(Math.hypot(x,z)<570){
          const [tx,tz]=coord(t+7,sign*(w/2+4.4));
          if(clear(t+7,7))addCityTree(bark,crowns,tx,tz,t+c*1.51+sign,true);
          if(main&&clear(t+6,10))row(grass,t+3,sign*(w/2+3.52),-.13,11,.07,1.65);
        }
      }
    }
    for(const at of edges){
      const [x,z]=coord(at,0);
      if(Math.hypot(x,z)>535||(!main&&roadWidth(vertical?'z':'x',at)<17))continue;
      const clearance=roadWidth(vertical?'z':'x',at)/2;
      for(const end of [-1,1])for(let offset=-w/2+1.1;offset<w/2-.7;offset+=1.45){
        row(white,at+end*(clearance+2.7),offset,-.137,3.4,.019,.71);
      }
      if(main&&clearance>=8.5){
        for(const sign of [-1,1]){
          row(posts,at+sign*(clearance+1),sign*(w*.5+1.42),1.9,.19,4.1,.19);
          row(posts,at+sign*(clearance+1),sign*(w*.5+1.42),3.62,.35,.66,.38);
          row(vertical?signalsA:signalsB,at+sign*(clearance+1.05),sign*(w*.5+1.40),3.66,.36,.20,.39);
          row(white,at+sign*(clearance+12),sign*w*.24,-.134,3.1,.021,.17);
          const [ax,az]=coord(at+sign*(clearance+10.4),sign*w*.24);
          white.push([ax,-.132,az,.19,.021,1.28,(vertical?0:Math.PI/2)+sign*.66]);
        }
      }
    }
  }
  for(const {axis,c,a,b,intersections} of surfaceRoadSpans())road(axis,c,a,b,intersections);
  // The public-space axis connects the project perimeter to the rim of the bay through three short crossings.
  for(const [a,b] of [[-271,-257.5],[-236.5,-183],[-169,-106.5]]){
    walks.push([0,-.145,(a+b)/2,6.4,.065,b-a]);
    for(const sign of [-1,1])grass.push([sign*4,-.148,(a+b)/2,1.35,.055,b-a]);
  }
  for(const z of [-247,-176,-94]){
    const width=roadWidth('z',z);
    for(let offset=-width/2+1.1;offset<width/2-1;offset+=1.48){
      white.push([0,z===-94?.091:-.134,z+offset,5.5,.022,.77]);
    }
  }
  // Short sloped approaches join the plated bridge decks to their north and south road surfaces.
  const volumes=[];
  for(const x of bridges)for(const [a,b,h0,h1] of bridgeApproaches){
    const run=b-a,change=h1-h0;
    const ramp=box(city,asphalt,x,(h0+h1)/2-.28,(a+b)/2,17,.55,Math.hypot(run,change));
    ramp.rotation.x=-Math.atan2(change,run);
    volumes.push({box:[x-8.6,a,x+8.6,b],min:-.65,max:1.9});
  }
  batchedTiles(city,[[paving,walks],[asphalt,roads],[verge,grass],[marking,white],[centerLine,yellow],
    [pole,posts],[light,lamps],[pole,bark],[streetLightWash,pools,lightQuad]],420);
  cityVegetation(city,crowns,420);
  const a=signalRed.clone(),b=signalGreen.clone();
  a.userData.signalPhase=b.userData.signalPhase=true;
  batchedTiles(city,[[a,signalsA],[b,signalsB]],420);
  city.userData.routeSpecs=routeSpecs;
  let lastPhase;
  city.userData.animateSignals=ms=>{
    const phase=Math.floor(ms/9000)%2;
    if(phase===lastPhase)return;
    a.color.copy((phase===0?signalGreen:signalRed).color);
    b.color.copy((phase===0?signalRed:signalGreen).color);
    lastPhase=phase;
  };
  return volumes;
}
