"""Regressions for the Linux watchdog under its existing CPU quota."""
import contextlib
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

import external


@unittest.skipUnless(hasattr(os, 'fork'), 'production worker uses Linux fork')
class ExternalForkTest(unittest.TestCase):
    def setUp(self):
        self.use_fork = patch.object(external, 'USE_FORK', True)
        self.use_fork.start()
        self.addCleanup(self.use_fork.stop)

    def test_completed_result_does_not_wait_for_interpreter_shutdown(self):
        def worker(payload):
            print(json.dumps({'ok': True, 'status': 200, 'data': None}), flush=True)
            time.sleep(60)
        started = time.monotonic()
        with patch.object(external, 'request_worker', worker), \
                contextlib.redirect_stderr(io.StringIO()), patch.object(external.subprocess, 'run') as spawn:
            result = external.bounded_request('site', 'https://fixture.invalid', timeout=.7)
        self.assertEqual(result['status'], 200)
        self.assertLess(time.monotonic() - started, 1.5)
        spawn.assert_not_called()

    def test_hanging_dns_stays_bounded_without_secret_output(self):
        def hang(*args, **kwargs):
            time.sleep(60)
        started = time.monotonic()
        with patch.object(external.socket, 'getaddrinfo', hang), \
                contextlib.redirect_stderr(io.StringIO()) as log:
            with self.assertRaises(external.StageDeadline):
                external.bounded_request('site', 'https://fixture.invalid', timeout=.25,
                                         headers={'Authorization': 'Bearer fixture-secret'})
        self.assertLess(time.monotonic() - started, 1.5)
        self.assertNotIn('fixture-secret', log.getvalue())
        self.assertIn('cpu_delta', log.getvalue())

    def test_hanging_body_is_not_accepted_from_headers_alone(self):
        class Response:
            status = 200
            def __enter__(self):
                return self
            def __exit__(self, *args):
                pass
            def read(self, *args):
                time.sleep(60)
        with patch.object(external.urllib.request, 'urlopen', return_value=Response()), \
                contextlib.redirect_stderr(io.StringIO()):
            with self.assertRaises(external.StageDeadline):
                external.bounded_request('site', 'https://fixture.invalid', timeout=.25)

    def test_child_output_is_capped_and_reaped(self):
        def worker(payload):
            print('x' * (external.MAX_RESULT + 1), flush=True)
            time.sleep(60)
        with patch.object(external, 'request_worker', worker), \
                contextlib.redirect_stderr(io.StringIO()):
            with self.assertRaisesRegex(RuntimeError, 'worker_output_limit'):
                external.bounded_request('site', 'https://fixture.invalid', timeout=2)

    def test_successful_fork_request_preserves_heartbeat_contract(self):
        class Response:
            status = 200
            def __enter__(self):
                return self
            def __exit__(self, *args):
                pass
            def read(self, *args):
                return b'{"ok":true}'
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / 'state.json'
            config = Path(directory) / 'config.json'
            config.write_text(json.dumps({'state_file': str(state), 'watch_token': 'fixture-secret'}))
            with patch.object(external.urllib.request, 'urlopen', return_value=Response()), \
                    contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(external.run(config), 0)
            saved = json.loads(state.read_text())
            self.assertEqual(saved['check_errors'], {})
            self.assertNotIn('heartbeat_delivery_error', saved)
            self.assertNotIn('fixture-secret', state.read_text())


if __name__ == '__main__':
    unittest.main()
