const metric=(label,unit,key,multiplier=1,max=null,regional=false)=>({label,unit,key,max,regional,read:frame=>frame[key]*multiplier});
export const metrics={
  temperature:metric('分区温度','°C','temperature',1,null,true),
  smoke:metric('分区烟雾指数','指数','smoke',1,100,true),
  fire:metric('火源强度','指数','fire',100),
  pressure:metric('供水压力','MPa','pressure',1,.75),
  fan:metric('排烟运行水平','%','fan',1,100),
  alarms:metric('累计报警设备','个','alarms'),
  affected:metric('受影响分区','个','affected',1,3),
  evacuated:metric('已撤离人数','人','evacuated'),
  progress:metric('疏散进度','%','progress',1,100),
};
