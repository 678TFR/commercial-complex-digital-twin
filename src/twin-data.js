export const regions = [
  { id: 'tower-a', name: 'A 塔楼', view: 'surface', label: [-67, 144, 20], floors: 32,
    detail: '西侧玻璃幕墙塔楼，通过高空拱桥与 B 塔相连。楼层选择在幕墙上标出对应标高。' },
  { id: 'tower-b', name: 'B 塔楼', view: 'surface', label: [64, 137, 16], floors: 32,
    detail: '东侧玻璃幕墙塔楼，底部与商业裙楼及会展翼相接。' },
  { id: 'shopping', name: '高端购物中心', view: 'surface', label: [-115, 25, 67], floors: 4,
    detail: '多层商业裙楼及西翼露台，连接中央中庭和城市广场。' },
  { id: 'exhibition', name: '会展展示中心', view: 'surface', label: [147, 30, 51], floors: 2,
    detail: '东翼波浪屋面下的展览空间。楼层定位参考幕墙标高。' },
  { id: 'atrium', name: '中央中庭', view: 'surface', label: [0, 34, 63], floors: 4,
    detail: '玻璃天窗覆盖公共大厅，前接主入口，扶梯通往 B1。' },
  { id: 'plaza', name: '城市广场', view: 'surface', label: [18, 4, 116],
    detail: '正对商业主入口，连接喷泉广场、落客区和两座地铁入口。' },
  { id: 'concourse', name: '地下商业街', view: 'b1', label: [-33, 6, 49],
    detail: 'B1 商业通道和中央大厅，连接地面商业区及地铁连廊。' },
  { id: 'parking', name: '地下停车场', view: 'b2', label: [-48, 6, 48],
    detail: 'B2 和 B3 停车层，西侧接地面车库口，东侧坡道连通两层。' },
  { id: 'metro', name: '地铁连接区', view: 'b1', label: [36, 5, 101],
    detail: '连接地铁 A、B 口和 B1 商业街，包含局部站台及列车。' },
];

export const riskStates = {
  normal: { label: '正常', color: 0x7cddba },
  watch: { label: '预警', color: 0xffc370 },
  alert: { label: '危险', color: 0xff736f },
};

export const monitors = [
  { id: 'TA-101', region: 'tower-a', view: 'surface', anchor: [-55, 90, 13], name: 'A 塔温度', status: 'normal', reading: '24.8 °C', position: 'A 塔面向广场的幕墙附近' },
  { id: 'TB-101', region: 'tower-b', view: 'surface', anchor: [53, 79, 15], name: 'B 塔烟感', status: 'normal', reading: '待机正常', position: 'B 塔南侧' },
  { id: 'SC-201', region: 'shopping', view: 'surface', anchor: [-91, 12, 67], name: '购物中心烟感', status: 'watch', reading: '巡检待确认', position: '西翼商业幕墙' },
  { id: 'EX-301', region: 'exhibition', view: 'surface', anchor: [129, 15, 64], name: '会展温度', status: 'normal', reading: '23.6 °C', position: '会展中心南侧玻璃立面' },
  { id: 'AT-101', region: 'atrium', view: 'surface', anchor: [0, 17, 66], name: '中庭客流', status: 'normal', reading: '86 人', position: '中央中庭主入口雨棚上方', featured: true },
  { id: 'PL-101', region: 'plaza', view: 'surface', anchor: [-25, 6, 108], name: '广场环境', status: 'normal', reading: '18.9 °C', position: '中央喷泉西侧' },
  { id: 'B1-101', region: 'concourse', view: 'b1', anchor: [-23, 4.8, 37], name: '商业街温度', status: 'normal', reading: '24.1 °C', position: 'B1 中央大厅西侧' },
  { id: 'B2-201', region: 'parking', view: 'b2', anchor: [-44, 4.8, 37], name: 'B2 一氧化碳', status: 'watch', reading: '28 ppm', position: 'B2 停车通道中段', featured: true },
  { id: 'B3-201', region: 'parking', view: 'b3', anchor: [66, 4.8, 58], name: 'B3 排风设备', status: 'alert', reading: '设备离线', position: 'B3 东侧停车区', featured: true },
  { id: 'MT-101', region: 'metro', view: 'b1', anchor: [45, 4.1, 96], name: '站台客流', status: 'normal', reading: '32 人', position: 'B1 站台东端' },
];
