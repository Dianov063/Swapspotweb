"""Add classified, early request metadata without retaining raw paths/headers/IPs."""
import json
from pathlib import Path
from upgrade_timing import adapted, active_config, signal_reload, write_in_place


def candidate(old):
    anchor = '    log_append proxy_inclusive_ms {rp.upstream.duration_ms}\n'
    start, end = '    # traffic_diagnostics_v1_begin\n', '    # traffic_diagnostics_v1_end\n'
    snippet = (Path(__file__).parent/'access-snippet.Caddyfile').read_text()
    block = snippet[snippet.index(start):snippet.index(end)+len(end)]
    mask = '                traffic_peer_network ip_mask 24 48\n'
    if old.count(anchor) != 1 or 'traffic_diagnostics_v1' in old or 'traffic_peer_network' in old:
        raise ValueError('Unexpected traffic ingress baseline')
    filter_anchor = '                user_id delete\n'
    if old.count(filter_anchor) != 1: raise ValueError('Privacy filter baseline changed')
    out = old.replace(anchor, anchor+block, 1).replace(filter_anchor, filter_anchor+mask, 1)
    assert out.replace(block, '', 1).replace(mask, '', 1) == old
    return out


def strip(value):
    if isinstance(value, list):
        out=[]
        for item in value:
            if isinstance(item, dict):
                if item.get('handler') == 'log_append' and str(item.get('key', '')).startswith('traffic_'): continue
                if item.get('handler') == 'map' and 'ops_traffic_' in json.dumps(item): continue
            out.append(strip(item))
        return out
    if isinstance(value, dict):
        return {k:strip(v) for k,v in value.items() if k != 'traffic_peer_network'}
    return value
