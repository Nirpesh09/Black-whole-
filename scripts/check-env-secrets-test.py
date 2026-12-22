import base64
import importlib.util
import json
import pathlib
import unittest

spec = importlib.util.spec_from_file_location('guard', pathlib.Path(__file__).with_name('check-env-secrets.py'))
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)

class GuardTest(unittest.TestCase):
    def test_public_config_allowed(self):
        self.assertEqual(list(guard.issues('VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_sample\nVITE_PAYMENTS_CLIENT_TOKEN=test_example\nSUPABASE_URL=https://example.invalid')), [])
    def test_mislabeled_elevated_key(self):
        self.assertEqual(list(guard.issues('VITE_SUPABASE_PUBLISHABLE_KEY=' + 'sb_' + 'secret_' + 'synthetic')), ['VITE_SUPABASE_PUBLISHABLE_KEY'])
    def test_service_role_jwt_even_if_mislabeled(self):
        body=base64.urlsafe_b64encode(json.dumps({'role':'service_role'}).encode()).decode().rstrip('=')
        self.assertEqual(list(guard.issues('VITE_PUBLIC=header.'+body+'.signature')), ['VITE_PUBLIC'])
    def test_server_keys_not_allowed(self):
        self.assertEqual(list(guard.issues('BW_SUPABASE_SERVICE_ROLE_KEY="synthetic"\nOTHER_API_KEY=something\nSOME_PASSWORD=secret # note')), ['BW_SUPABASE_SERVICE_ROLE_KEY','OTHER_API_KEY','SOME_PASSWORD'])
    def test_empty_templates_allowed(self):
        self.assertEqual(list(guard.issues('SUPABASE_SERVICE_ROLE_KEY=\nexport API_KEY=<replace-me>\n# KEY=comment')), [])
    def test_paths(self):
        for path in ['.env','.env.production','app/.env.local','.dev.vars']:
            self.assertTrue(guard.dotenv(path))
        self.assertFalse(guard.dotenv('src/env.ts'))

if __name__ == '__main__':
    unittest.main()
