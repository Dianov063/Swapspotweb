import copy,json,unittest
import traffic_profile as t


def row(**changes):
    return dict(status=404,traffic_schema='1',traffic_method='GET',traffic_path_kind='secret_probe',
                traffic_agent_kind='script_client',traffic_peer_network='203.0.113.0',**changes)


class TrafficTests(unittest.TestCase):
    def test_masked_peer_and_allowed_counts(self):
        p={};t.observe(p,row());r=p['traffic'];self.assertEqual(r['networks']['203.0.113.0/24']['not_found'],1)
        self.assertEqual(r['profiled_requests'],1);self.assertEqual(r['statuses'],{'404':1})

    def test_never_retain_full_ip_path_headers_or_agent(self):
        p={};r=row();r.update(traffic_peer_network='203.0.113.72',request={'uri':'/auth/reset?token=private-example','headers':{'Cookie':'secret-cookie'}},raw_agent='private-agent')
        t.observe(p,r);raw=json.dumps(p);self.assertEqual(p['traffic']['source_unknown_requests'],1)
        for secret in ['203.0.113.72','private-example','secret-cookie','private-agent','/auth/']:self.assertNotIn(secret,raw)

    def test_ipv6_requires_48_bit_network(self):
        self.assertEqual(t.network('2001:db8:abcd::'),'2001:db8:abcd::/48')
        self.assertIsNone(t.network('2001:db8:abcd::42'));self.assertIsNone(t.network('2001:db8::/32'))
        self.assertIsNone(t.network('fe80::1%eth0'));self.assertIsNone(t.network('198.51.100.1/32'))

    def test_legacy_missing_diagnostics_are_unknown(self):
        p={};t.observe(p,{'status':404});self.assertEqual(p['traffic']['profiled_requests'],0)
        self.assertEqual(p['traffic']['unavailable_requests'],1);self.assertIn('не записаны',t.summary([p['traffic']]))

    def test_invalid_method_agent_and_path_are_not_retained(self):
        for field in ['traffic_method','traffic_path_kind','traffic_agent_kind']:
            for value in ['private-value',[],None,True]:
                p={};r=row();r[field]=value;t.observe(p,r)
                self.assertEqual(p['traffic']['profiled_requests'],0);self.assertNotIn('private-value',json.dumps(p))

    def test_network_bound_overflow_explicit(self):
        p={}
        for n in range(20):
            r=row();r['traffic_peer_network']='198.51.'+str(n)+'.0';t.observe(p,r)
        self.assertEqual(len(p['traffic']['networks']),16);self.assertEqual(p['traffic']['overflow_requests'],4)
        self.assertEqual(sum(v['requests'] for v in p['traffic']['networks'].values()),16)

    def test_merge_counts_and_unknown_coverage(self):
        a={};b={};t.observe(a,row());t.observe(b,{'status':200})
        merged=t.merge([a['traffic'],b['traffic'],None]);self.assertEqual(merged['requests'],2)
        self.assertEqual(merged['profiled_requests'],1);self.assertEqual(merged['unavailable_requests'],1)
        self.assertEqual(merged['statuses'],{'404':1,'200':1})

    def test_merge_drops_injected_strings_and_boolean_counts(self):
        p=t.empty();p['methods']={'secret-path':3,'GET':True};p['networks']={'198.51.100.35':{'requests':10}};p['statuses']={'private':2}
        s=json.dumps(t.merge([p]));self.assertNotIn('secret-path',s);self.assertNotIn('198.51.100.35',s);self.assertNotIn('private',s)
        self.assertEqual(t.merge([dict(p,version=True)])['requests'],0)

    def test_merge_limit_applies_across_intervals(self):
        profiles=[]
        for n in range(25):
            p={};r=row();r['traffic_peer_network']='198.51.'+str(n)+'.0';t.observe(p,r);profiles.append(p['traffic'])
        out=t.merge(profiles);self.assertEqual(len(out['networks']),16);self.assertEqual(out['overflow_requests'],9)

    def test_summary_does_not_identify_sender_or_suppress_alarm(self):
        p={};t.observe(p,row());s=t.summary([p['traffic']]);self.assertIn('203.0.113.0/24',s)
        self.assertIn('отправитель не установлен',s);self.assertIn('404: 1',s)

    def test_default_no_traffic_does_not_invent_source(self):
        self.assertIn('не записаны',t.summary([None,{}]))


if __name__=='__main__':unittest.main()
