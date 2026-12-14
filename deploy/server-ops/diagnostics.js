function renderDiagnostics(value){
 const box=document.getElementById('storage-detail');if(!box)return;
 const s=value.latest.docker_storage||{};
 box.textContent=s.measured_at?'Docker: слои '+gib(s.layers_bytes)+', кеш сборок '+gib(s.build_cache_bytes)+', тома по данным Docker '+gib(s.volume_reported_bytes)+', образы '+fmt(s.image_count)+'. Замер '+date(s.measured_at)+', возраст '+fmt(s.age_seconds)+' с. Общие слои нельзя суммировать.':'Разбивка Docker ещё не измерена.';
 const more=document.getElementById('runtime-detail');more.replaceChildren();
 if(s.available===false)box.append(element('p','Последний сбор разбивки недоступен; показан предыдущий замер, если он есть.'));
 for(const [p,r] of Object.entries(value.latest.runtime_logs||{}))more.append(element('p',(names[p]||p)+': '+(r.phase==='new_container_window'?'Новый контейнер: накоплено '+fmt(r.coverage_seconds)+' из 300 секунд. Данные неполные.':r.ok?'Полное окно 300 секунд':r.reason||'Счётчики недоступны')));
 const releases=Object.entries(s.release_directories||{}).map(([p,n])=>p+': '+gib(n)).join('; ');
 if(releases)box.append(element('p',releases));
 for(const [p,reason] of Object.entries(s.release_unavailable||{}))box.append(element('p',p+': размер не измерен ('+reason+').'));
 if(s.deltas)box.append(element('p','С прошлого замера: слои '+gib(s.deltas.layers_bytes)+', кеш '+gib(s.deltas.build_cache_bytes)+'.'));
}
async function loadHttpEvents(){
 const target=document.getElementById('http-event-rows');if(!target)return;
 try{const data=await request('/api/http-events');target.replaceChildren();
 for(const e of data.events)target.append(row([date(e.ts),names[e.project]||e.project,e.status,e.method||'—',e.path_kind||'—',e.network||'—',fmt(e.upstream_headers_ms)+' / '+fmt(e.duration_ms)+' мс',e.event_id,(e.observed_services||[]).map(s=>s.service+': '+String(s.image_id||'').slice(0,20)).join(', ')]));
 if(!data.events.length){const tr=element('tr'),td=element('td','С момента включения 5xx не зарегистрированы. Это не восстановление старых ошибок.');td.colSpan=9;tr.append(td);target.append(tr);}
 }catch(e){target.replaceChildren();const tr=element('tr'),td=element('td',e.status===401?'Требуется вход':'История событий пока недоступна.');td.colSpan=9;tr.append(td);target.append(tr);}
}
