import unittest
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("backup", Path(__file__).with_name("postgres-backup.py"))
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


class Targets(unittest.TestCase):
    def test_only_explicit_candidate(self):
        env = {"AIONE_ACCEPTANCE_ONLY": "true", "INSTANCE_UNIX_SOCKET": backup.SOCKET,
               "AIONE_BACKUP_BUCKET": backup.BUCKET, "CANDIDATE_PASSWORD": "fixture"}
        self.assertEqual(backup.config(env)["dbname"], backup.DATABASE)
        for invalid in [{}, {**env, "AIONE_ACCEPTANCE_ONLY": "false"},
                        {**env, "INSTANCE_UNIX_SOCKET": "/cloudsql/other"},
                        {**env, "AIONE_BACKUP_BUCKET": "production"},
                        {**env, "CANDIDATE_PASSWORD": ""}]:
            with self.assertRaises(ValueError):
                backup.config(invalid)
        for key in ["DATABASE_URL", "DB_NAME", "DB_USER", "DB_PASS", "PGPASSWORD", "PGHOST"]:
            with self.assertRaises(ValueError):
                backup.config({**env, key: "production"})


if __name__ == "__main__":
    unittest.main()
