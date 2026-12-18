import { disclaimer } from './incident-state.js';
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const date = value => new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'medium'}).format(new Date(value));

export function incidentReportBody(report) {
  const {evacuations:e}=report;
  return `<dl class="incident-report-facts">
    <div><dt>事故编号</dt><dd>${escape(report.id)}</dd></div>
    <div><dt>事故类型</dt><dd>${escape(report.type)}</dd></div>
    <div><dt>发生区域</dt><dd>${escape(report.floor)} · ${escape(report.area)}</dd></div>
    <div><dt>开始时间</dt><dd>${escape(date(report.startedAt))}</dd></div>
    <div><dt>模拟持续时间</dt><dd>${report.duration} 秒 · ${report.result==='completed'?'正常结束':'人工停止'}</dd></div>
    <div><dt>触发设备</dt><dd>${escape(report.trigger)}${report.device?' · '+escape(report.device):''}</dd></div>
  </dl>
  <h3>初始参数与测量结果</h3>
  <p>初始火源 ${report.initialParameters.ignition} 指数 · 环境温度 ${report.initialParameters.ambient} °C · 首次报警 ${report.timeline.find(item=>item.key==='alarm')?.second??'未触发'}${report.device?' 秒':''}</p>
  <p>演练记录 ${report.samples.length} 个趋势采样点 · 措施调整 ${report.operations.length} 次</p>
  ${report.externalEnvironment?`<p>室外教学条件 · 风速 ${report.externalEnvironment.weather.wind} km/h · 应急车辆 400 m 教学通行估计 ${report.externalEnvironment.arrivalSeconds} 秒</p>`:''}
  <h3>消防联动过程</h3>
  ${report.linkage.length?`<ul>${report.linkage.map(item=>`<li>+${item.second} 秒 · ${escape(item.message)}</li>`).join('')}</ul>`:'<p>结束时尚未进入消防设施联动阶段。</p>'}
  <h3>疏散模拟结果</h3><p>${e.route} · 已撤离 ${e.evacuated} / ${e.total} 人 · 场景剩余 ${e.remaining} 人</p>
  <h3>事故事件时间轴</h3><ol>
    ${report.timeline.map(item=>`<li>+${item.second} 秒 · ${escape(item.message)}</li>`).join('')}
  </ol><p class="incident-disclaimer">${disclaimer}</p>`;
}
export function reportDocument(report) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(report.id)} · 消防事故教学报告</title><style>body{font:15px/1.6 system-ui,sans-serif;margin:32px;color:#142639}
  h1,h3{color:#163951} .incident-report-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
  .incident-report-facts>div{border:1px solid #ccd6df;padding:7px 10px} dt{color:#45667b} dd{margin:0}
  .incident-disclaimer{border-top:1px solid #93a8bb;padding-top:9px;color:#634021}@media(max-width:650px){.incident-report-facts{grid-template-columns:1fr}}</style></head>
  <body><h1>消防事故教学模拟报告</h1>${incidentReportBody(report)}</body></html>`;
}
export function exportReport(report,format) {
  const json=format==='json';
  const blob=new Blob([json?JSON.stringify(report,null,2):reportDocument(report)],{type:json?'application/json;charset=utf-8':'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url;a.download=report.id+'-消防教学报告.'+(json?'json':'html');a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
