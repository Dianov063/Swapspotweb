function renderTraffic(value){
 const target=document.getElementById('traffic-rows');if(!target)return;target.replaceChildren();
 let shown=0;
 for(const [key,total] of Object.entries(value.totals||{})){
  const p=total.traffic;if(!p||!p.profiled_requests)continue;shown++;
  const counts=m=>Object.entries(m||{}).sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+': '+fmt(n)).join(', ')||'—';
  const nets=Object.entries(p.networks||{}).sort((a,b)=>b[1].requests-a[1].requests).slice(0,4).map(([k,n])=>k+': '+fmt(n.requests)).join(', ')||'Нет данных';
  target.append(row([names[key]||key,fmt(p.profiled_requests)+' / '+fmt(total.requests),fmt(p.statuses?.['404']||0),counts(p.methods),counts(p.path_kinds),counts(p.agent_kinds),nets,fmt(p.source_unknown_requests||0)+' / '+fmt(p.overflow_requests||0)]));
 }
 if(!shown){const tr=element('tr'),td=element('td','Нет детализации для этого периода. Источники старых запросов восстановить нельзя.','empty');td.colSpan=8;tr.append(td);target.append(tr);}
}
