import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, batch, box, glow, mapSurface, paint, roadCurve, ribbon } from './urban-geometry.js';
import { cityObject, cityRoad, markSceneObject } from './scene-objects.js';
import { bankRows, columns, nearShore, farShore, roadWidth } from './city-layout.js';
import { addCityTree, cityBark, cityVegetation } from './city-districts.js';
import { drivingPaths, interchange, roadHeight, transportEdges, tunnelPortals } from './transport-plan.js';

const asphalt=mapSurface(paint(0x333a41,.82),'asphalt',7,.55);
const concrete=mapSurface(paint(0x68747a,.79),'concrete',5,.22,true);
const marks=paint(0xabb6b9),amber=paint(0xaaa08a);
const steel=paint(0x475362,.58),light=glow(0xffe8cd,1.13),ice=glow(0xc3d7e1,1.1);
const barrier=paint(0x88827b,.69),laneJoint=paint(0x22272b),paving=paint(0x4f5251);
const audioScreen=new T.MeshPhysicalMaterial({color:0x69828b,opacity:.31,transparent:true,roughness:.62,depthWrite:false,side:T.DoubleSide});
const bakedMap=(()=>{
  const w=32,h=64,bytes=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const transverse=Math.sin(Math.PI*(x+.5)/w)**.72,between=.74+.26*Math.cos(2*Math.PI*(y+.5)/h)**2;
    bytes.set([255,255,255,Math.round(255*transverse*between)],(y*w+x)*4);
  }
  const texture=new T.DataTexture(bytes,w,h);texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.needsUpdate=true;
  return texture;
})();
const deckWash=(color,opacity)=>new T.MeshBasicMaterial({color,opacity,map:bakedMap,transparent:true,depthWrite:false,
  blending:T.AdditiveBlending,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
const highwayWash=deckWash(0xcdbba0,.31),rampWash=deckWash(0xbd9871,.34);
const shadowWash=new T.MeshBasicMaterial({color:0x0b1116,opacity:.24,map:bakedMap,transparent:true,depthWrite:false,side:T.DoubleSide});
const pickOnly=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide});
const byId=new Map(transportEdges.map(edge=>[edge.id,edge]));
function streetSign(root,x,y,z,label,toward){
  const board=add(root,new T.PlaneGeometry(8,1.65),new T.MeshBasicMaterial({color:0x1c4b66,side:T.DoubleSide}),x,y,z);
  board.rotation.y=toward;
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=104;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#1d4358';ctx.fillRect(0,0,512,104);
  ctx.strokeStyle='#b2cfd5';ctx.lineWidth=3;ctx.strokeRect(5,5,502,94);
  ctx.fillStyle='#edf4ef';ctx.font='bold 37px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,256,53);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  board.material.map=texture;board.material.color.setHex(0xe3edee);
}

function profile(edge){
  const plan=roadCurve(edge.centerline);
  const at=t=>plan.getPointAt(T.MathUtils.clamp(t,0,1)).setY(roadHeight(edge,T.MathUtils.clamp(t,0,1)));
  function point(t,across=0,above=0){
    const p=at(t),heading=at(t+.001).sub(at(t-.001)).setY(0).normalize();
    return p.addScaledVector(new T.Vector3(-heading.z,0,heading.x),across).add(new T.Vector3(0,above,0));
  }
  return {at,point,length:plan.getLength()};
}

function strip(root,shape,material,left,right,y0=0,y1=0,a=0,b=1,repeat=1){
  const n=Math.max(2,Math.ceil((b-a)*shape.length/4)),positions=[],uv=[],indices=[];
  for(let i=0;i<=n;i++){
    const t=T.MathUtils.lerp(a,b,i/n);
    positions.push(...shape.point(t,left,typeof y0==='function'?y0(t):y0).toArray(),
      ...shape.point(t,right,typeof y1==='function'?y1(t):y1).toArray());
    uv.push(0,i/n*repeat,1,i/n*repeat);
    if(i<n){const j=i*2;indices.push(j,j+2,j+1,j+1,j+2,j+3);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  return root?add(root,g,material):g;
}

function railSpans(edge,shape,side){
  const cuts=[];
  for(const ramp of transportEdges)for(const [i,join] of (ramp.junctions??[]).entries()){
    if(join.edge!==edge.id||join.direction!==side)continue;
    const influence=31/shape.length;
    const begin=join.station-join.direction*(i===0?.006:influence);
    const end=join.station+join.direction*(i===0?influence:.006);
    cuts.push([Math.max(0,Math.min(begin,end)),Math.min(1,Math.max(begin,end))]);
  }
  let cursor=0;const spans=[];
  for(const [begin,end] of cuts.sort((a,b)=>a[0]-b[0])){
    if(begin>cursor)spans.push([cursor,begin]);
    cursor=Math.max(cursor,end);
  }
  if(cursor<1)spans.push([cursor,1]);
  return spans;
}

function member(a,b,width,depth=width){
  const delta=b.clone().sub(a),mid=a.clone().lerp(b,.5);
  return [...mid.toArray(),width,delta.length(),depth,new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize())];
}

function collisionBands(volumes,shape,left,right,lower,upper,a=0,b=1){
  const n=Math.ceil((b-a)*shape.length/8);
  for(let i=0;i<n;i++){
    const t=a+(b-a)*i/n,u=a+(b-a)*(i+1)/n;
    const p=[shape.point(t,left),shape.point(u,left),shape.point(u,right),shape.point(t,right)];
    volumes.push({points:p.map(v=>[v.x,v.z]),min:Math.min(...p.map(v=>v.y))+lower,max:Math.max(...p.map(v=>v.y))+upper});
  }
}

function tunnel(root,edge,shape,volumes){
  const r=edge.width/2;
  const zStart=edge.centerline[0][1],zFinish=edge.centerline.at(-1)[1];
  const t=z=>(z-zStart)/(zFinish-zStart);
  const covered=edge.covered.map(t);
  strip(root,shape,concrete,-r,r,6.55,6.55,...covered);
  strip(root,shape,concrete,-r-1,r+1,-.25,-.25,...covered);
  // Chambers beyond the two open excavations carry the surface streets above.
  for(const side of [-1,1]){
    const rim=station=>Math.max(.40,.26-roadHeight(edge,station));
    strip(root,shape,concrete,side*r,side*r,0,rim,t(tunnelPortals[0][0]),t(tunnelPortals[1][1]));
    strip(root,shape,concrete,side*(r-.15),side*(r-1.25),.17,.17,t(tunnelPortals[0][0]),t(tunnelPortals[1][1]));
    strip(root,shape,ice,side*(r-.23),side*(r-.32),3.9,3.9,...covered);
    collisionBands(volumes,shape,side*r-.18,side*r+.18,0,8.6,t(tunnelPortals[0][0]),t(tunnelPortals[1][1]));
  }
  collisionBands(volumes,shape,-r,r,6.45,8.78,...covered);
  const luminaires=[],frame=[],louvers=[];
  for(let z=edge.covered[0]+4;z<edge.covered[1];z+=8){
    for(const offset of [-4.7,4.7])luminaires.push([...shape.point(t(z),offset,5.99).toArray(),.23,.15,2]);
  }
  for(const z of edge.covered){
    const s=t(z);
    const portal=shape.at(s);streetSign(root,portal.x,portal.y+7.3,z+(z<190?-.46:.46),'会展东路  E1  下穿通道',z<190?Math.PI:0);
    frame.push([...shape.point(s,0,6.57).toArray(),19,.73,.75]);
    for(const side of [-1,1])frame.push([...shape.point(s,side*(r+.24),3.22).toArray(),.71,6.78,.75]);
    const shaft=shape.point(s,sideOf(z,edge)*11.5,9.55);
    frame.push([...shaft.toArray(),3,3.6,4.5]);
    for(let i=0;i<5;i++)louvers.push([shaft.x,shaft.y-.64+i*.3,shaft.z+2.28,2.7,.092,.17]);
  }
  batch(root,concrete,frame);batch(root,steel,louvers);batch(root,light,luminaires);
  // Low-cost static spill on the road inside the covered bore.
  strip(root,shape,glow(0x474a48,.57),-.13,.13,.011,.011,...covered);
  for(const z of [163,190,218]){
    const fill=new T.PointLight(0xffe7cd,31,12,2);
    fill.position.copy(shape.point(t(z),0,4.7));root.add(fill);
  }
}

function sideOf(z,edge){return z===edge.covered[0]?1:-1;}

function viaduct(root,edge,shape,volumes){
  const r=edge.width/2,piers=[],crossheads=[],lanterns=[],posts=[],cables=[],seams=[],drains=[],arms=[];
  const depth=edge.lanes>=6?1.55:1.06;
  strip(root,shape,concrete,-r*.77,r*.77,-depth,-depth);
  for(const side of [-1,1]){
    const x=side*r;
    strip(root,shape,concrete,x,x,0,-.44);
    strip(root,shape,concrete,x,x*.77,-.44,-depth);
    for(const [a,b] of railSpans(edge,shape,side)){
      strip(root,shape,barrier,x,x,.91,.06,a,b);
      strip(root,shape,barrier,x-side*.29,x,.91,.91,a,b);
      strip(root,shape,steel,x-side*.27,x-side*.27,.90,.19,a,b);
    }
  }
  if(edge.lanes>=6){
    strip(root,shape,barrier,-.21,.21,.61,.61);
    for(const side of [-1,1])strip(root,shape,barrier,side*.21,side*.31,.61,.01);
  }
  if(edge.interchange){
    const deckHeight=.025;
    strip(root,shape,edge.junctions?rampWash:highwayWash,-r+.2,r-.2,deckHeight,deckHeight,0,1,shape.length/34);
    // Baked projection on the ground keeps the underside readable without a light for each pole.
    const pad=t=>-.13-shape.at(t).y;
    strip(root,shape,shadowWash,-r*.9,r*.9,pad,pad);
  }
  collisionBands(volumes,shape,-r,r,-depth,.02);
  for(let s=21;s<shape.length-14;s+=edge.cable?51:36){
    const t=s/shape.length,p=shape.at(t);
    if(p.y<3.5)continue;
    const wet=p.z<nearShore(p.x)&&p.z>farShore(p.x);
    if(wet&&edge.cable)continue;
    const base=wet?-3:-.22,height=p.y-base-depth;
    const candidates=edge.width>10?[-r*.64,r*.64,0]:[0];
    let supports=0;
    for(const off of candidates){
      const q=shape.point(t,off);
      const street=columns.some(x=>Math.abs(q.x-x)<roadWidth('x',x)/2+1.1)||
        bankRows.some(rows=>rows.some(z=>Math.abs(q.z-z)<roadWidth('z',z)/2+1.1));
      const underExpress=edge.id==='south-cross-express'&&Math.abs(q.x-interchange.x)<interchange.width/2+4;
      if((street&&!wet&&(edge.junctions||edge.id==='south-cross-express'||Math.abs(q.z-interchange.z)<280))||underExpress)continue;
      piers.push([q.x,base+height/2,q.z,1.62,height,1.66]);
      volumes.push({box:[q.x-.85,q.z-.85,q.x+.85,q.z+.85],min:base,max:p.y-1});
      supports++;
    }
    const tangent=shape.at(t+.001).sub(shape.at(t-.001));
    const yaw=Math.atan2(tangent.x,tangent.z);
    if(supports)crossheads.push([p.x,p.y-depth-.22,p.z,edge.width*.79,.64,2.25,yaw]);
    seams.push([p.x,p.y+.019,p.z,edge.width-.56,.02,.10,yaw]);
    for(const side of [-1,1])drains.push([...shape.point(t,side*(r-.59),.024).toArray(),.31,.018,.63,yaw]);
  }
  const lightInterval=edge.interchange?30:42;
  for(let s=13;s<shape.length-9;s+=lightInterval){
    const t=s/shape.length,p=shape.at(t),side=Math.floor(s/lightInterval)%2?1:-1;
    if(!railSpans(edge,shape,side).some(([a,b])=>t>=a&&t<=b))continue;
    const tangent=shape.at(t+.001).sub(shape.at(t-.001));
    const yaw=Math.atan2(tangent.x,tangent.z);
    const clear=p.y<3||edge.lanes<2?4.25:5.45;
    posts.push([...shape.point(t,side*(r-.31),clear*.50).toArray(),.16,clear,.16]);
    arms.push([...shape.point(t,side*(r-1.0),clear-.09).toArray(),1.48,.11,.12,yaw]);
    lanterns.push([...shape.point(t,side*(r-1.68),clear-.15).toArray(),.77,.14,.33,yaw]);
  }
  if(edge.id==='west-south'||edge.id==='south-cross-express'){
    const a=edge.id==='west-south'?.035:.077,b=edge.id==='west-south'?.14:.183;
    for(const side of [-1,1]){
      for(const h of [1.0,2.23])strip(root,shape,steel,side*r,side*(r-.18),h,h,a,b);
      strip(root,shape,audioScreen,side*r,side*r,1.02,2.21,a,b);
    }
  }
  if(edge.cable)for(const t of [.23,.72]){
    const p=shape.at(t),raised=p.y+29;
    for(const off of [-r-1.45,r+1.45]){
      const q=shape.point(t,off);piers.push([q.x,(raised-3)/2,q.z,1.6,raised+3,2.4]);
      volumes.push({box:[q.x-.84,q.z-1.22,q.x+.84,q.z+1.22],min:-3,max:raised});
      for(const sign of [-1,1])for(let i=1;i<=5;i++){
        const a=q.clone().setY(raised-i*2.2),b=shape.point(t+i*.034*sign,off*.87,.4);
        cables.push(member(a,b,.078));
      }
    }
    crossheads.push([p.x,raised-3,p.z,r*2+4,.98,1.47]);
  }
  batch(root,concrete,piers);batch(root,concrete,crossheads);batch(root,steel,posts);batch(root,steel,arms);
  batch(root,light,lanterns);batch(root,laneJoint,seams);batch(root,steel,drains);
  if(cables.length){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),steel,cables.length),transform=new T.Object3D();
    cables.forEach(([x,y,z,w,h,d,q],i)=>{
      transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.quaternion.copy(q);
      transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
    });root.add(mesh);
  }
}

function interchangeLandscape(city){
  const root=new T.Group(),bark=[],crowns=[],beds=[],parking=[],markings=[];
  const {x,z}=interchange;
  root.name='星湾南互通公园';city.add(root);
  markSceneObject(root,cityObject('south-junction-park',root.name,'交通节点绿地',[x,0,z],{'空间构成':'四座匝道花园、慢行绿道和桥下停车'}));
  const grass=mapSurface(paint(0x3e5944,.95),'grass',5,.5),darkGrass=mapSurface(paint(0x344b3a,.96),'grass',6,.42);
  const treeClear=(px,pz)=>!bankRows[1].some(t=>Math.abs(pz-t)<roadWidth('z',t)*.5+3)&&
    !columns.some(t=>Math.abs(px-t)<roadWidth('x',t)*.5+3)&&Math.abs(px-x)>21&&Math.abs(pz-z)>21;
  const curves=transportEdges.filter(edge=>edge.interchange&&edge.junctions).map(edge=>profile(edge));
  const lowRamps=curves.flatMap(shape=>Array.from({length:53},(_,i)=>shape.at(i/52))).filter(p=>p.y<13);
  const clearRamp=(px,pz)=>!lowRamps.some(p=>(p.x-px)**2+(p.z-pz)**2<8.8**2);
  for(const [id,[dx,dz,r]] of [[62,-62,38],[-72,-72,43],[-64,64,40],[75,75,44]].entries()){
    const cx=x+dx,cz=z+dz;
    const lawn=new T.CircleGeometry(r*1.20,45).rotateX(-Math.PI/2);
    add(root,lawn,grass,cx,-.156,cz).scale.set(1.18,1,.92);
    const foot=Array.from({length:17},(_,i)=>{
      const a=i*Math.PI*2/16;return [cx+Math.cos(a)*r*.77,cz+Math.sin(a)*r*.66];
    });
    ribbon(root,roadCurve(foot),2.3,-.111,paving,0,58);
    for(let i=0;i<75;i++){
      const a=i*2.39996+id*.3,d=r*(.13+.83*Math.sqrt(i/75));
      const px=cx+Math.cos(a)*d,pz=cz+Math.sin(a)*d*.88;
      if(!treeClear(px,pz)||!clearRamp(px,pz))continue;
      addCityTree(bark,crowns,px,pz,i*18.7+id*109.1);
      if(i%7===0)beds.push([px,-.075,pz,3.3,.27,2.1,i*.96]);
    }
    for(let i=0;i<18;i++){
      const a=i*2.39,d=r*(1.0+(i%5)*.07),px=cx+Math.cos(a)*d,pz=cz+Math.sin(a)*d*.9;
      if(treeClear(px,pz)&&clearRamp(px,pz))beds.push([px,-.042,pz,4+(i%4),.16,2.2+.3*(i%3),a]);
    }
  }
  for(const sign of [-1,1]){
    parking.push([x-24,-.14,z+sign*173,16,.12,28]);
    for(let i=-4;i<=4;i++)markings.push([x-24+1.54*i,-.065,z+sign*173,.054,.015,5.0]);
  }
  batch(root,cityBark,bark);cityVegetation(root,crowns,268);batch(root,darkGrass,beds);
  batch(root,asphalt,parking);batch(root,marks,markings);
}

export function buildInfrastructure(city){
  const volumes=[],shapes=new Map();
  for(const edge of transportEdges){
    const shape=profile(edge),root=new T.Group(),r=edge.width/2;
    shapes.set(edge.id,shape);city.add(root);root.name=edge.name;
    const p=shape.at(.5),record=cityRoad(edge.id,edge.name,p.x,p.z,edge.width,'分层路网');
    record.category=edge.type;
    record.position=p.toArray();
    record.traffic={id:edge.id,name:edge.name,bias:edge.interchange?.44:edge.tunnel?.37:.25};
    Object.assign(record.properties,{'车道数量':`${edge.lanes} 条`,'展示长度':`${Math.round(shape.length)} m`,
      '数据来源':edge.source,'交通状态':edge.traffic,'道路高程范围':`${Math.min(...edge.profile.map(item=>item[1]))} 至 ${Math.max(...edge.profile.map(item=>item[1]))} m`});
    markSceneObject(root,record);
    if(edge.sharedSurface){strip(root,shape,pickOnly,-r,r,.044,.044);continue;}
    const surface=edge.junctions&&edge.interchange ? .012 : 0;
    strip(root,shape,asphalt,-r,r,surface,surface).receiveShadow=true;
    if(edge.lanes>1)for(const off of [-.32,.32])strip(root,shape,amber,off-.061,off+.061,.032,.032);
    for(const off of [-r+.42,r-.42])strip(root,shape,marks,off-.071,off+.071,.030,.030);
    const dashes=[];
    const dividers=edge.lanes>=6?[-7.85,-4.35,4.35,7.85]:[-r*.52,r*.52];
    if(edge.lanes>2)for(let s=6;s<shape.length-5;s+=12)for(const off of dividers)
      dashes.push(strip(null,shape,marks,off-.085,off+.085,.031,.031,s/shape.length,(s+4)/shape.length));
    if(dashes.length){add(root,mergeGeometries(dashes),marks);dashes.forEach(geometry=>geometry.dispose());}
    if(edge.tunnel)tunnel(root,edge,shape,volumes);else if(edge.bridge)viaduct(root,edge,shape,volumes);
    const signText={
      'west-express':'西环高架  W1  跨湖方向','west-node-on':'西环立交  R1  上行',
      'west-south':'星湾南互通  W1  南北快速路','south-cross-express':'星湾南互通  S2  东西快速路',
    }[edge.id];
    if(signText){
      const t=edge.id==='west-south'?.30:edge.id==='south-cross-express'?.41:.34,q=shape.at(t);
      const heading=shape.at(t+.002).sub(shape.at(t-.002));
      const yaw=Math.atan2(heading.x,heading.z);
      const pole=shape.point(t,-edge.width/2+.28,2.55);
      batch(root,steel,[[...pole.toArray(),.18,5.1,.18],[q.x,q.y+5.16,q.z,edge.width,.17,.21,yaw]]);
      streetSign(root,q.x,q.y+4.67,q.z,signText,yaw);
    }
  }
  interchangeLandscape(city);
  const routes=drivingPaths.map(path=>{
    const segments=path.edges.map((id,i)=>{
      const shape=shapes.get(id),edge=byId.get(id);
      const [a,b]=path.spans?.[i]??(path.backward?.[i]?[1,0]:[0,1]);
      return {shape,edge,a,b,length:Math.abs(b-a)*shape.length};
    });
    const length=segments.reduce((sum,part)=>sum+part.length,0);
    const bias=path.turning||path.id==='south-cross-main'?.44:.25;
    return {id:path.id,name:path.id,from:0,to:length,lane:path.lanes[0],lanes:path.lanes,axis:'z',center:0,bias,
      supplemental:true,network:true,express:path.express,turning:path.turning,oneway:!path.reverse,signals:[],pointAt(distance,lane,side){
        let sum=0;
        for(const [index,segment] of segments.entries()){
          const {shape,edge,a,b,length}=segment;
          if(distance>sum+length&&index<segments.length-1){sum+=length;continue;}
          const t=T.MathUtils.clamp((distance-sum)/length,0,1),u=T.MathUtils.lerp(a,b,t),sign=Math.sign(b-a)*side;
          // Blend the ramp lane to the same offset used by the through lane.
          const merge=edge.id.endsWith('-on')?t:1-t;
          const offset=edge.mergeSide?T.MathUtils.lerp(.18,1,T.MathUtils.smoothstep(merge,.67,1)):1;
          const p=shape.point(u,edge.interchange&&edge.junctions?0:lane*sign*offset);
          const delta=shape.at(u+.0005).sub(shape.at(u-.0005)).multiplyScalar(sign);
          return {p,yaw:Math.atan2(delta.x,delta.z),pitch:Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),
            edgeId:edge.id,edgeStation:u,edgeLength:shape.length,edgeSide:sign,turning:Boolean(edge.junctions),
            merge:Boolean(edge.junctions)&&(u<.09||u>.91)};
        }
      }};
  });
  city.userData.routeSpecs.push(...routes);
  return volumes;
}
