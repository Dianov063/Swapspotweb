"""Bounded safe HTTP evidence and cached Docker storage attribution."""
import hashlib
import json
import datetime as dt
import subprocess
from access_timing import number
from traffic_profile import METHODS, PATHS, AGENTS, network

EVENT_LIMIT = 100


def observe(target, row, identity):
    status = row.get('status')
    if type(status) is not int or not 500 <= status <= 599:
        return
    events = target.setdefault('http_events', [])
    target['http_event_count'] = target.get('http_event_count', 0) + 1
    if len(events) >= EVENT_LIMIT:
        return
    stamp = number(row.get('ts'))
    if stamp is None:
        return
    total=number(row.get('duration'))
    def allowed(key, choices):
        value=row.get(key)
        return value if isinstance(value,str) and value in choices else None
    events.append(dict(event_id=hashlib.sha256((identity+':'+str(stamp)).encode()).hexdigest()[:24], ts=stamp,
        status=status, method=allowed('traffic_method',METHODS),
        path_kind=allowed('traffic_path_kind',PATHS), agent_kind=allowed('traffic_agent_kind',AGENTS),
        network=network(row.get('traffic_peer_network')), duration_ms=total*1000 if total is not None else None,
        upstream_headers_ms=number(row.get('upstream_headers_ms'))))


def save_events(db, sample):
    db.execute('CREATE TABLE IF NOT EXISTS http_events(event_id TEXT PRIMARY KEY, ts REAL NOT NULL, project TEXT NOT NULL, data TEXT NOT NULL)')
    db.execute('CREATE INDEX IF NOT EXISTS http_events_ts ON http_events(ts)')
    for project, p in sample.get('projects', {}).items():
        for event in p.get('http_events', []):
            # Observed at collection time; not an asserted per-request upstream ID.
            event = dict(event, observed_services=sample.get('service_versions', {}).get(project, []),
                         container_attribution='observed_at_collection_not_request_trace')
            db.execute('INSERT OR IGNORE INTO http_events VALUES (?,?,?,?)',
                (event['event_id'], event['ts'], project, json.dumps(event)))
    db.execute('DELETE FROM http_events WHERE ts<?', (sample['ts']-30*86400,))
    db.execute('DELETE FROM http_events WHERE event_id IN (SELECT event_id FROM http_events ORDER BY ts DESC,event_id DESC LIMIT -1 OFFSET 5000)')


def storage_summary(data, now):
    def value(v):
        return v if type(v) is int and v >= 0 else 0
    return dict(measured_at=now, layers_bytes=value(data.get('LayersSize')),
        image_count=len(data.get('Images') or []),
        build_cache_bytes=sum(value(x.get('Size')) for x in data.get('BuildCache') or []),
        cache_records=len(data.get('BuildCache') or []),
        volume_reported_bytes=sum(value((x.get('UsageData') or {}).get('Size')) for x in data.get('Volumes') or []),
        active_cache_records=sum(bool(x.get('InUse')) for x in data.get('BuildCache') or []),
        note='Docker categories share layers; not additive reclaimable bytes. Volume usage is engine-reported.')


def storage(db, docker, now):
    from core import get_value, put_value
    previous = get_value(db, 'docker_storage', {})
    attempted = get_value(db, 'docker_storage_attempt', 0)
    if now-attempted < 900:
        return dict(previous, available=get_value(db,'docker_storage_ok',True), age_seconds=now-previous['measured_at']) if previous else dict(available=False, reason='not_measured')
    put_value(db, 'docker_storage_attempt', now)
    try:
        current = storage_summary(docker('/system/df'), now)
        current['release_directories'] = {}
        current['release_unavailable'] = {}
        for path in ['/opt/swapspot-web/releases','/opt/towhub-web/releases','/opt/ledgerhound/releases']:
            try:
                p=subprocess.run(['du','-sx','--block-size=1',path],capture_output=True,text=True,timeout=1)
                if p.returncode==0:current['release_directories'][path]=int(p.stdout.split()[0])
                else:current['release_unavailable'][path]='command_failed'
            except subprocess.TimeoutExpired:current['release_unavailable'][path]='deadline'
            except (OSError,ValueError,IndexError):current['release_unavailable'][path]='unavailable'
        if previous:
            current['delta_since'] = previous['measured_at']
            current['deltas'] = {k:current[k]-previous[k] for k in ['layers_bytes','image_count','build_cache_bytes','volume_reported_bytes']}
            current['release_deltas'] = {k:v-previous.get('release_directories',{}).get(k,v) for k,v in current['release_directories'].items()}
        put_value(db, 'docker_storage', current)
        put_value(db, 'docker_storage_ok', True)
        return dict(current, available=True, age_seconds=0)
    except Exception:
        put_value(db, 'docker_storage_ok', False)
        return dict(previous, available=False, reason='collection_failed', age_seconds=now-previous['measured_at']) if previous else dict(available=False, reason='collection_failed')


def slow_summary(points, project):
    rows = [p.get('projects', {}).get(project, {}) for p in points]
    req=sum(r.get('requests',0) for r in rows);slow=sum(r.get('slow',0) for r in rows)
    after=sum(r.get('timing',{}).get('slow_after_headers',0) for r in rows)
    def maximum(key):
        vs=[r.get('timing',{}).get(key,{}).get('max') for r in rows]
        vs=[v for v in vs if type(v) in (int,float)]
        return str(round(max(vs),1))+' мс' if vs else 'нет данных'
    return (f'За окно: {slow}/{req} ответов дольше 3 с; после быстрых headers: {after}. '
            f'Максимумы: upstream headers {maximum("upstream_headers_ms")}; полная передача {maximum("request_duration_ms")}. '
            'Максимумы могут относиться к разным запросам; это не чистое время рендеринга.')


def disk_summary(value):
    if not value or not value.get('measured_at'):
        return 'Разбивка Docker пока недоступна.'
    delta=value.get('deltas',{})
    since=dt.datetime.fromtimestamp(value.get('delta_since',value['measured_at']),dt.timezone.utc).isoformat(timespec='seconds')
    changes=(f'изменение слоёв/кеша {delta["layers_bytes"]/2**30:+.2f}/{delta["build_cache_bytes"]/2**30:+.2f} ГиБ с {since}; '
             if delta else 'предыдущего замера для сравнения нет; ')
    return (f'Docker: слои {value.get("layers_bytes",0)/2**30:.2f} ГиБ; кеш сборок {value.get("build_cache_bytes",0)/2**30:.2f} ГиБ; '
            +changes+f'возраст замера {value.get("age_seconds",0)} с; доступность последнего сбора: {value.get("available",False)}. '
            'Общие слои не суммируются; это не обещание объёма очистки.')
