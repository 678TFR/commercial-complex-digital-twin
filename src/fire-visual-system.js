import { T, group } from './pro-scene-kit.js';

export function mountFireVisual(scene,origin) {
  const root=group(scene,...origin), tongues=[];
  const palette=[0xff4230,0xff7b3e,0xffb962,0xffe0aa];
  for(let i=0;i<21;i++){
    const color=palette[i%4], shell=new T.ConeGeometry(.43+(i%5)*.06,1.78+(i%4)*.88,8);
    shell.translate(0,.86,0);
    const tongue=new T.Mesh(shell,new T.MeshBasicMaterial({color,transparent:true,opacity:.74,depthWrite:false,blending:T.AdditiveBlending}));
    root.add(tongue);tongues.push(tongue);
  }
  const light=new T.PointLight(0xff642e,0,16,2);
  light.position.y=2.15;root.add(light);
  return (time,strength)=>{
    root.visible=strength>.01;
    light.intensity=72*strength*(.85+Math.sin(time*13)*.14);
    tongues.forEach((item,i)=>{
      item.visible=i<Math.ceil(tongues.length*Math.min(1,strength));
      if(!item.visible)return;
      const spin=i*2.399;
      const flicker=.68+.32*Math.sin(time*(7+i%6)+spin);
      item.position.set(Math.cos(spin)*(.26+i%3*.26),.02+(i%6)*.075,Math.sin(spin)*(.28+i%4*.17));
      item.rotation.set(Math.sin(time*4+spin)*.22,spin,Math.cos(time*5+spin)*.23);
      item.scale.set(.66+strength*.42,Math.max(.06,strength*flicker),.66+strength*.38);
      item.material.opacity=.30+flicker*.46;
      item.material.color.setHex(palette[Math.min(3,(i%3)+Number(strength>.85))]);
    });
  };
}
