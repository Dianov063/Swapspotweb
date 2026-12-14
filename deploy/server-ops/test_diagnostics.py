import datetime as dt
import json
import sqlite3
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch
import diagnostics as d
import runtime_logs as runtime
from core import connect, transition


class DiagnosticsTests(unittest.TestCase):
    def test_events_are_bounded_private_and_idempotent(self):
        now=int(time.time());p={}
        for i in range(140):
            d.observe(p,dict(status=502,ts=now,traffic_method='POST',traffic_path_kind='api',
                traffic_agent_kind='script_client',traffic_peer_network='203.0.113.0',
                request={'uri':'secret-password'},cookie='secret-password'),str(i))
        self.assertEqual(p['http_event_count'],140);self.assertEqual(len(p['http_events']),100)
        self.assertNotIn('secret-password',json.dumps(p));self.assertEqual(p['http_events'][0]['network'],'203.0.113.0/24')
        self.assertIsNone(p['http_events'][0]['duration_ms'])
        db=connect(':memory:');s={'ts':now,'projects':{'fixture':p}}
        d.save_events(db,s);d.save_events(db,s)
        self.assertEqual(db.execute('SELECT COUNT(*) FROM http_events').fetchone()[0],100)
        self.assertIn('not_request_trace',db.execute('SELECT data FROM http_events LIMIT 1').fetchone()[0])
        d.save_events(db,{'ts':now+31*86400,'projects':{}})
        self.assertEqual(db.execute('SELECT COUNT(*) FROM http_events').fetchone()[0],0);db.close()

    def test_event_hard_cap_and_full_ip_rejected(self):
        db=connect(':memory:');now=int(time.time());d.save_events(db,{'ts':now,'projects':{}})
        db.executemany('INSERT INTO http_events VALUES(?,?,?,?)',[(str(i),now,'fixture','{}') for i in range(5100)])
        d.save_events(db,{'ts':now,'projects':{}});self.assertEqual(db.execute('SELECT COUNT(*) FROM http_events').fetchone()[0],5000)
        p={};d.observe(p,{'status':500,'ts':now,'traffic_peer_network':'203.0.113.7'},'fixture')
        self.assertIsNone(p['http_events'][0]['network']);db.close()

    def test_storage_cache_failure_does_not_invent_zero(self):
        db=connect(':memory:');calls=[]
        def docker(path):calls.append(path);return {'LayersSize':123,'Images':[{}],'BuildCache':[{'Size':44,'InUse':True}]}
        with patch.object(d.subprocess,'run',side_effect=OSError()):
            first=d.storage(db,docker,1000);self.assertEqual(first['layers_bytes'],123)
            self.assertEqual(len(first['release_unavailable']),3)
            d.storage(db,docker,1010);self.assertEqual(len(calls),1)
            fail=d.storage(db,lambda p:(_ for _ in ()).throw(OSError()),2000)
            self.assertFalse(fail['available']);self.assertEqual(fail['layers_bytes'],123)
            self.assertFalse(d.storage(db,docker,2010)['available']);self.assertEqual(len(calls),1)
        db.close()

    def partial(self,now,seconds):
        return dict(ok=False,reason='container_window_partial',window='5m',collected_at=now,
            container_started_at=dt.datetime.fromtimestamp(now-seconds,dt.timezone.utc).isoformat(),
            coverage_seconds=seconds,container_id='a'*64,at_line_limit=False,
            counts=dict.fromkeys(runtime.COUNTERS,0))

    def test_new_container_no_spam_and_no_false_recovery(self):
        db=connect(':memory:');now=int(time.time())
        # Existing exception stays unresolved throughout a partial observation.
        for t in range(now-2,now):transition(db,[dict(code='runtime_exceptions',project='towhub_web',severity='warning',message='fixture',after=1)],t)
        for i in range(4):
            row=self.partial(now+i*62,20+i*62)
            findings=runtime.assess({'towhub_web':row},now+i*62)
            selected=next(f for f in findings if f['project']=='towhub_web')
            self.assertEqual(selected['after'],6);transition(db,[f for f in findings if f['project']=='towhub_web'],now+i*62)
        self.assertEqual(db.execute("SELECT count(*) FROM incidents WHERE code='runtime_collection_unknown'").fetchone()[0],0)
        self.assertEqual(db.execute("SELECT count(*) FROM incidents WHERE code='runtime_exceptions' AND closed IS NULL").fetchone()[0],1);db.close()

    def test_partial_does_not_hide_real_error_or_invalid_clock(self):
        now=int(time.time());row=self.partial(now,80);row['counts']['other_error_lines']=2
        findings=runtime.assess({'towhub_web':row},now)
        self.assertIn('runtime_exceptions',{f['code'] for f in findings if f['project']=='towhub_web'})
        for change in [{'coverage_seconds':1},{'collected_at':now-500},{'coverage_seconds':True},{'at_line_limit':True},{'container_id':'garbage'}]:
            bad=dict(row,**change);self.assertFalse(runtime.warming(bad,now))
            f=next(f for f in runtime.assess({'towhub_web':bad},now) if f['code']=='runtime_collection_unknown' and f['project']=='towhub_web')
            self.assertEqual(f['after'],2)

    def test_continuous_container_replacements_still_alert(self):
        db=connect(':memory:');now=int(time.time())
        for i in range(6):
            row=self.partial(now+i*62,20)
            transition(db,[f for f in runtime.assess({'towhub_web':row},now+i*62) if f['project']=='towhub_web'],now+i*62)
        self.assertEqual(db.execute("SELECT count(*) FROM incidents WHERE code='runtime_collection_unknown'").fetchone()[0],1);db.close()

    def test_http_event_api_auth_and_no_secret_fields(self):
        import importlib.util,os,threading,urllib.request,urllib.error
        from core import signed_session
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'auth.json').write_text(json.dumps({'admin_key':'fixture','watch_token':'fixture-watch'}))
            db=connect(root/'history.db');now=int(time.time());p={};d.observe(p,{'ts':now,'status':500,'duration':1,'request':{'uri':'do-not-store'}},'x')
            d.save_events(db,{'ts':now,'projects':{'fixture':p}});db.commit();db.close()
            spec=importlib.util.spec_from_file_location('test_ops_event_web',Path(__file__).with_name('web.py'));web=importlib.util.module_from_spec(spec)
            with patch.dict(os.environ,{'OPS_AUTH_CONFIG':str(root/'auth.json'),'OPS_STATE':str(root)}):spec.loader.exec_module(web)
            server=web.ThreadingHTTPServer(('127.0.0.1',0),web.Handler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();url='http://127.0.0.1:'+str(server.server_port)+'/admin/server'
            try:
                with self.assertRaises(urllib.error.HTTPError) as error:urllib.request.urlopen(url+'/api/http-events',timeout=3)
                self.assertEqual(error.exception.code,401)
                req=urllib.request.Request(url+'/api/http-events',headers={'Cookie':'server_ops_session='+signed_session('fixture',now+600)})
                with urllib.request.urlopen(req,timeout=3) as response:result=response.read()
                self.assertEqual(len(json.loads(result)['events']),1);self.assertNotIn(b'do-not-store',result)
                with urllib.request.urlopen(url+'/diagnostics.js',timeout=3) as response:self.assertIn(b'loadHttpEvents',response.read())
            finally:server.shutdown();server.server_close();thread.join(timeout=2)

if __name__=='__main__':unittest.main()
