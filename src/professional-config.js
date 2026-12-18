export const specialties = {
  fire: { name:'火灾报警监测', scene:'商铺 · 走廊 · 中庭剖面', fault:'模拟烟雾触发', action:'手动报警', units:['烟雾浓度','探测温度','触发点'], suffix:[' %OBS/m',' °C',' 个'], base:[.3,23,0], warn:[5.1,43,1], danger:[12.7,61,3], devices:[
    ['FA-01','走廊烟感','感烟探测器','shopping'],['FA-02','商铺温感','感温探测器','shopping'],['FA-03','手动报警按钮','手报装置','shopping'],['FA-04','中庭声光报警器','声光报警器','atrium']] },
  water: { name:'消防给水与喷淋', scene:'消防泵房 · 分层管网', fault:'模拟出水压力下降', action:'切换供水泵', units:['出水压力','管网流量','水箱液位'], suffix:[' MPa',' L/s',' %'], base:[.65,26,83], warn:[.48,21,79], danger:[.28,14,71], devices:[
    ['WT-01','消防水箱','储水设备','parking'],['WT-02','消防主泵','离心消防泵','parking'],['WT-03','备用消防泵','离心消防泵','parking'],['WT-04','出水阀组','分支控制阀','parking'],['WT-05','压力表','远传压力表','parking'],['WT-06','喷淋支路','喷淋末端','shopping']] },
  electric: { name:'电气火灾监测', scene:'配电室 · 低压柜与电缆回路', fault:'模拟异常回路', action:'开合选中柜门', units:['电缆温度','剩余电流','回路负荷'], suffix:[' °C',' mA',' %'], base:[34,28,56], warn:[58,130,74], danger:[83,295,92], devices:[
    ['ELC-01','进线配电柜','进线柜','tower-a'],['ELC-02','动力配电柜','动力出线柜','shopping'],['ELC-03','消防负荷柜','消防双电源柜','parking'],['ELC-04','电缆温度探头','测温探头','tower-a']] },
  exhaust: { name:'防排烟监测', scene:'排烟机房 · 风管 · 防烟走廊', fault:'模拟排烟风阀故障', action:'启停排烟风机', units:['风速','风道压差','烟雾浓度'], suffix:[' m/s',' Pa',' %'], base:[8.4,62,1], warn:[5.3,39,26], danger:[1.5,12,70], devices:[
    ['EXH-01','轴流排烟风机','排烟风机','parking'],['EXH-02','主排烟风阀','电动排烟阀','concourse'],['EXH-03','支路风口','排烟风口','shopping'],['EXH-04','走廊烟雾探头','烟雾探头','atrium']] },
  garage: { name:'地下停车场监测', scene:'示范停车分区 · 车位与设备', fault:'模拟车位火情', action:'启停联动排烟', units:['区域温度','CO 浓度','烟雾浓度'], suffix:[' °C',' ppm',' %'], base:[23,13,1], warn:[36,28,25], danger:[62,61,72], devices:[
    ['B2-201','B2 一氧化碳','CO 探头','parking'],['B3-201','B3 排风设备','排烟风机','parking'],['PK-01','车位烟感','感烟探测器','parking'],['HY-221','B2 消火栓','消防箱','parking']] },
  evacuation: { name:'人员疏散与应急', scene:'商业楼层 · 扶梯与双安全出口', fault:'模拟西侧出口不可用', action:'切换西侧出口', units:['待疏散人员','疏散进度','可用出口'], suffix:[' 人',' %',' 个'], base:[28,0,2], warn:[38,0,1], danger:[52,0,1], devices:[
    ['EV-01','西侧安全出口','出口指示','shopping'],['EV-02','东侧安全出口','出口指示','shopping'],['EL-401','中庭应急照明','应急照明','atrium'],['EV-04','中央扶梯','垂直交通','atrium']] },
  video: { name:'视频监控管理', scene:'中庭 · 商铺通道 · 摄像头阵列', fault:'模拟火情并切换关联画面', action:'切换视野范围', units:['在线通道','告警通道','模拟帧率'], suffix:[' 路',' 路',' fps'], base:[3,0,24], warn:[3,1,18], danger:[2,1,12], devices:[
    ['CAM-01','中庭摄像头','定点摄像头','atrium'],['CAM-02','商铺走廊摄像头','定点摄像头','shopping'],['CAM-03','入口摄像头','球机','plaza']] },
  history: { name:'历史数据分析', scene:'七日区域报警三维分布', fault:'演示异常数据点', action:'切换堆叠与分列', units:['报警样本','危险样本','设备在线率'], suffix:[' 起',' 起',' %'], base:[0,0,100], warn:[0,0,97], danger:[0,0,92], devices:[
    ['HIS-01','历史分析采集节点','模拟历史数据','atrium']] },
};
const known = new Set(['B2-201','B3-201','HY-221','EL-401']);
export const specialistCatalog = Object.entries(specialties).flatMap(([key, module]) =>
  module.devices.filter(([id]) => !known.has(id)).map(([id,name,type,region], i) => ({
    id,name,type,region, family: ['fire','water','exhaust'].includes(key) ? 'fire' : key === 'evacuation' ? 'crowd' : 'equipment',
    view: region === 'parking' ? 'b2' : region === 'concourse' ? 'b1' : 'surface',
    anchor: region === 'parking' ? [38 + i * 7, 4.1, 38] : region === 'concourse' ? [38 + i * 6, 4.1, 61] :
      region === 'tower-a' ? [-64 + i * 5, 57, 14] : region === 'atrium' ? [i * 6 - 12, 13, 63] : [-70 - i * 9, 13, 68],
    position: module.scene, reading: '待机正常', primary: false, specialty: key,
  })));
