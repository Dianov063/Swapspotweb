"""Bounded traffic diagnostics. Never retain paths, headers or complete peer IPs."""
import ipaddress
from functools import lru_cache

MAX_NETWORKS = 16
METHODS = {'GET', 'POST', 'HEAD', 'OPTIONS', 'PUT', 'PATCH', 'DELETE', 'OTHER'}
PATHS = {'secret_probe', 'cms_probe', 'server_probe', 'account', 'api', 'admin',
         'assets', 'public_directory', 'other'}
AGENTS = {'declared_scanner', 'script_client', 'claimed_search_bot', 'browser_like', 'missing', 'other'}


def integer(n):
    return n if type(n) is int and 0 <= n <= 10**12 else 0


def network(value):
    if not isinstance(value, str) or len(value) > 64 or '%' in value:
        return None
    return _network(value)


@lru_cache(maxsize=512)
def _network(value):
    try:
        if '/' in value:
            net = ipaddress.ip_network(value, strict=True)
            return str(net) if net.prefixlen == (24 if net.version == 4 else 48) else None
        addr = ipaddress.ip_address(value)
        net = ipaddress.ip_network(str(addr) + ('/24' if addr.version == 4 else '/48'), strict=False)
        return str(net) if addr == net.network_address else None
    except ValueError:
        return None


def empty():
    return dict(version=1, requests=0, profiled_requests=0, unavailable_requests=0,
                statuses={}, methods={}, path_kinds={}, agent_kinds={}, networks={},
                source_unknown_requests=0, overflow_requests=0)


def bump(mapping, key, n=1):
    mapping[key] = mapping.get(key, 0) + n


def observe(target, row):
    p = target.setdefault('traffic', empty())
    p['requests'] += 1
    status = row.get('status')
    if type(status) is int and 200 <= status <= 599:
        bump(p['statuses'], str(status))
    method, path, agent = row.get('traffic_method'), row.get('traffic_path_kind'), row.get('traffic_agent_kind')
    if str(row.get('traffic_schema')) != '1' or not all(isinstance(x, str) for x in [method, path, agent]) or method not in METHODS or path not in PATHS or agent not in AGENTS:
        p['unavailable_requests'] += 1
        return
    p['profiled_requests'] += 1
    bump(p['methods'], method); bump(p['path_kinds'], path); bump(p['agent_kinds'], agent)
    net = network(row.get('traffic_peer_network'))
    if net is None:
        p['source_unknown_requests'] += 1
        return
    if net not in p['networks'] and len(p['networks']) >= MAX_NETWORKS:
        p['overflow_requests'] += 1
        return
    item = p['networks'].setdefault(net, dict(requests=0, client_errors=0, not_found=0, path_kinds={}))
    item['requests'] += 1
    item['client_errors'] += int(type(status) is int and 400 <= status <= 499)
    item['not_found'] += int(status == 404)
    bump(item['path_kinds'], path)


def merge(profiles, out=None):
    out = empty() if out is None else out
    for p in profiles:
        if not isinstance(p, dict) or type(p.get('version')) is not int or p.get('version') != 1:
            continue
        for k in ['requests', 'profiled_requests', 'unavailable_requests', 'source_unknown_requests', 'overflow_requests']:
            out[k] += integer(p.get(k))
        for field, allowed in [('methods', METHODS), ('path_kinds', PATHS), ('agent_kinds', AGENTS)]:
            for key, n in (p.get(field) or {}).items():
                if key in allowed: bump(out[field], key, integer(n))
        for key, n in (p.get('statuses') or {}).items():
            if isinstance(key, str) and len(key) == 3 and key.isascii() and key.isdigit() and 200 <= int(key) <= 599:
                bump(out['statuses'], key, integer(n))
        for key, row in (p.get('networks') or {}).items():
            net = network(key)
            if net is None or not isinstance(row, dict): continue
            if net not in out['networks'] and len(out['networks']) >= MAX_NETWORKS:
                out['overflow_requests'] += integer(row.get('requests'))
                continue
            dest = out['networks'].setdefault(net, dict(requests=0, client_errors=0, not_found=0, path_kinds={}))
            for k in ['requests', 'client_errors', 'not_found']: dest[k] += integer(row.get(k))
            for key, n in (row.get('path_kinds') or {}).items():
                if key in PATHS: bump(dest['path_kinds'], key, integer(n))
    return out


def summary(profiles):
    p = merge(profiles)
    if not p['profiled_requests']:
        return 'Источник и тип запросов не записаны для этого окна.\n'
    kinds = ', '.join(k + ':' + str(n) for k, n in sorted(p['path_kinds'].items(), key=lambda x: -x[1])[:4])
    nets = ', '.join(k + ':' + str(v['requests']) for k, v in sorted(p['networks'].items(), key=lambda x: -x[1]['requests'])[:4]) or 'неизвестны'
    probes = sum(p['path_kinds'].get(k, 0) for k in ['secret_probe', 'cms_probe', 'server_probe'])
    hint = 'Есть запросы к типовым проверочным путям сканеров; отправитель не установлен.\n' if probes else ''
    return (f"Диагностика: {p['profiled_requests']}/{p['requests']} запросов; 404: {p['statuses'].get('404', 0)}.\n"
            f"Классы путей: {kinds}. Маскированные сети socket-peer: {nets}.\n"
            f"Без источника/за лимитом: {p['source_unknown_requests']}/{p['overflow_requests']}.\n" + hint)
