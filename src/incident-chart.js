
import { init, use } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, AriaComponent, MarkLineComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

use([LineChart,GridComponent,TooltipComponent,LegendComponent,AriaComponent,MarkLineComponent,CanvasRenderer]);

export function mountIncidentChart(host) {
  const chart=init(host,null,{renderer:'canvas',devicePixelRatio:Math.min(window.devicePixelRatio||1,1.25)});
  chart.setOption({
    animation:false,aria:{enabled:true},
    color:['#ffad77','#76ccee','#79e0ae'],
    textStyle:{color:'#b1cbdc',fontSize:11},
    legend:{textStyle:{color:'#c4d8e6'},top:3,itemWidth:15,itemHeight:7},
    grid:{left:54,right:28,top:43,bottom:36},
    tooltip:{trigger:'axis',backgroundColor:'#122538',borderColor:'#426a82',textStyle:{color:'#e1f1fb'}},
    xAxis:{type:'value',min:0,name:'秒',nameLocation:'end',nameTextStyle:{color:'#a7c3d7'},axisLabel:{color:'#9bb4c8'},splitLine:{show:false}},
    yAxis:{type:'value',axisLabel:{color:'#a4bbcc'},splitLine:{lineStyle:{color:'#253f53'}}},
  });
  const resize=new ResizeObserver(()=>chart.resize());resize.observe(host);
  let previous=null,last=null,previousMetric=null,previousCursor=null;
  return {update({run,metric,reference=null,cursor=null}){
    const end=run?.sample??null;
    if(previous===run&&end===last&&previousMetric===metric&&previousCursor===cursor)return;
    previous=run;last=end;previousMetric=metric;previousCursor=cursor;
    const data=(item,read)=>{
      if(!item)return [];
      return item.frames.map(frame=>[frame.second,Number(read(frame).toFixed(3))]);
    };
    const series=reference?[
      {name:'方案 A',data:data(run,metric.read)},
      {name:'方案 B',data:data(reference,metric.read),lineStyle:{type:'dashed'}},
    ]:metric.regional&&run?run.zones.map((zone,i)=>({name:zone.label,data:data(run,frame=>frame.zones[i][metric.key])})):
      [{name:metric.label,data:data(run,metric.read)}];
    chart.setOption({
      aria:{label:{description:metric.label+' · '+(reference?'方案 A 和 B 对比':'统一模拟时间轴')}},
      xAxis:{max:run?.duration??75},yAxis:{name:metric.unit,min:0,max:metric.max??null},
      series:series.map((item,i)=>({...item,type:'line',showSymbol:false,emphasis:{focus:'series'},
        markLine:cursor!==null&&i===0?{symbol:'none',label:{show:false},lineStyle:{color:'#a1bdcf'},data:[{xAxis:cursor}]}:undefined})),
    },{replaceMerge:['series']});
    host.dataset.samples=String(series[0].data.length);
    host.dataset.time=String(end?.second??0);
    host.dataset.cursor=String(cursor??end?.second??0);
  },dispose(){resize.disconnect();chart.dispose();}};
}
