// Each tuple defines the control, its teaching range, its default and its role in the model.
const field = (label,unit,min,max,step,value,description,live=false) => ({label,unit,min,max,step,value,description,live});
export const sections = {
  '火源参数': {
    ignition:field('初始火源强度','指数',5,85,5,25,'点火瞬间的相对强度，100 为基准强度。'),
    growth:field('火源增长速率','指数点/秒',.5,8,.5,3,'燃料充足时每个模拟秒的潜在增长。'),
    burn:field('火源持续时间','秒',20,100,1,50,'达到燃烧时长后进入余火衰减，继续记录 25 秒。'),
  },
  '环境参数': {
    ambient:field('初始环境温度','°C',5,40,1,23,'各分区初始温度及室外换气温度。'),
    ventilation:field('背景通风量','演示 m³/s',0,30,1,4,'背景换气独立于机械排烟。',true),
    door:field('门窗 / 防火门','',0,1,1,1,'开启增强分区交换和室外换气。',true),
    volume:field('起火区体积','演示 m³',100,1200,25,300,'同样的热量和烟量在更大空间的变化幅度更小。'),
    connected:field('相邻分区连通','',0,1,1,1,'断开时停止两段分区间交换。',true),
  },
  '消防设备参数': {
    sprinkler:field('喷淋系统','',0,1,1,1,'允许热响应启动喷淋。',true),
    sprayDelay:field('喷淋启动延迟','秒',0,20,1,3,'满足热响应后等待的模拟时长。'),
    supply:field('喷淋供水水平','%',0,100,5,85,'泵运行时决定出水压力及火源抑制强度。',true),
    fanLevel:field('排烟风机水平','%',0,100,5,75,'联动后按此比例抽排烟雾。',true),
    sensitivity:field('探测器灵敏度','%',20,100,5,60,'越高越早在烟温累积后触发。'),
  },
  '疏散参数': {
    occupants:field('模拟人数','人',1,150,1,58,'区域初始人数。'),
    walking:field('人员移动速度','演示 m/s',.4,2,.1,1.2,'影响撤离速率，烟雾和可用出口还会改变通行能力。',true),
    evacDelay:field('开始疏散延迟','秒',0,25,1,5,'首个探测报警后等待的模拟时长。'),
  },
};
export const fields = Object.assign({},...Object.values(sections));
export const speeds = [1,2,5];
export const fixedStep = .2;
export const durationFor = parameters => parameters.burn+25;
export const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
export const rounding = (n,digits=2) => Number(n.toFixed(digits));
export const flagFields = new Set(['door','connected','sprinkler']);
export function defaultParameters(occupants) {
  return {...Object.fromEntries(Object.entries(fields).map(([key,f])=>[key,f.value])),occupants};
}
export function parameterPatch(values,liveOnly=false) {
  const result={};
  for(const [key,field] of Object.entries(fields)){
    const value=values?.[key];
    if((!liveOnly||field.live)&&typeof value==='number'&&Number.isFinite(value)){
      const snapped=field.min+Math.round((value-field.min)/field.step)*field.step;
      result[key]=rounding(clamp(snapped,field.min,field.max));
    }
  }
  return result;
}

export const profiles = {
  dining:{zones:['餐饮后厨','商业走廊','局部中庭'],heat:1,smoke:1,sprayZone:0,sprayRise:12,fanZone:1,fanSmoke:1.7},
  electrical:{zones:['配电柜区','配电室通道','前室'],heat:1.18,smoke:.83,sprayZone:1,sprayRise:14,fanZone:1,fanSmoke:2.4},
  vehicle:{zones:['起火车位','相邻车道','疏散前室'],heat:1.09,smoke:1.29,sprayZone:0,sprayRise:17,fanZone:0,fanSmoke:3.3},
};
