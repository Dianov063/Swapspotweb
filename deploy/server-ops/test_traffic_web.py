import importlib.util,json,os,sys,tempfile,threading,time,unittest,urllib.error,urllib.request
from pathlib import Path
from unittest.mock import patch
import core,traffic_profile


class TrafficWebTests(unittest.TestCase):
    def test_real_authenticated_state_api_and_public_assets(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);auth=root/'auth.json';auth.write_text(json.dumps({'admin_key':'fixture-admin','watch_token':'fixture-watch'}))
            now=int(time.time());project={'cpu_seconds':1,'requests':2,'errors':0,'response_bytes':10,'routes':{'other':2}}
            traffic_profile.observe(project,dict(status=404,traffic_schema=1,traffic_method='GET',traffic_path_kind='secret_probe',traffic_agent_kind='script_client',traffic_peer_network='203.0.113.0'))
            sample={'ts':now,'host':{'mem_total':1000,'mem_available':500,'cpu_pct':5},'projects':{'fixture':project}}
            (root/'snapshot.json').write_text(json.dumps(sample));db=core.connect(root/'history.db');db.execute('INSERT INTO samples VALUES (?,?)',(now,json.dumps(sample)));db.commit();db.close()
            spec=importlib.util.spec_from_file_location('ops_traffic_web_fixture',Path(__file__).parent/'web.py');web=importlib.util.module_from_spec(spec)
            with patch.dict(os.environ,{'OPS_AUTH_CONFIG':str(auth),'OPS_STATE':str(root)}):spec.loader.exec_module(web)
            server=web.ThreadingHTTPServer(('127.0.0.1',0),web.Handler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            base='http://127.0.0.1:'+str(server.server_port)+'/admin/server'
            try:
                with self.assertRaises(urllib.error.HTTPError) as denied:urllib.request.urlopen(base+'/api/state',timeout=3)
                self.assertEqual(denied.exception.code,401)
                cookie='server_ops_session='+core.signed_session('fixture-admin',int(time.time())+600)
                with urllib.request.urlopen(urllib.request.Request(base+'/api/state',headers={'Cookie':cookie}),timeout=3) as r:data=json.load(r)
                self.assertEqual(data['totals']['fixture']['traffic']['networks']['203.0.113.0/24']['not_found'],1)
                self.assertEqual(data['totals']['fixture']['requests'],2)
                with urllib.request.urlopen(base+'/traffic.js',timeout=3) as r:self.assertIn(b'function renderTraffic',r.read())
                with urllib.request.urlopen(base+'/',timeout=3) as r:html=r.read().decode()
                self.assertIn('id="traffic-rows"',html);self.assertLess(html.index('/traffic.js'),html.index('/app.js'))
            finally:server.shutdown();server.server_close();thread.join(timeout=2)


if __name__=='__main__':unittest.main()
