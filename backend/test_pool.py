"""
Connection-pool behaviour tests. Offline: psycopg2's pool is replaced by a fake.
Run with:  python backend/test_pool.py
"""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

import psycopg2
import db

IDLE = psycopg2.extensions.TRANSACTION_STATUS_IDLE
INTRANS = psycopg2.extensions.TRANSACTION_STATUS_INTRANS


class FakeConn:
    def __init__(self):
        self.closed = 0
        self.status = IDLE
        self.rollbacks = 0
        self.ping_fails = False
        self.autocommit = False
        self.rollback_raises = False

    def get_transaction_status(self):
        return self.status

    def rollback(self):
        if self.rollback_raises:
            raise RuntimeError("unexpected failure")
        self.rollbacks += 1
        self.status = IDLE

    def commit(self):
        self.status = IDLE

    def cursor(self):
        conn = self

        class Cur:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def execute(self, sql):
                if conn.ping_fails:
                    raise psycopg2.OperationalError("server closed the connection")

        return Cur()


class FakePool:
    def __init__(self):
        self.idle = []
        self.created = 0
        self.discarded = 0

    def getconn(self):
        if self.idle:
            return self.idle.pop()
        self.created += 1
        return FakeConn()

    def putconn(self, conn, close=False):
        if close:
            self.discarded += 1
        else:
            self.idle.append(conn)


class PoolTests(unittest.TestCase):
    def setUp(self):
        self.pool = FakePool()
        self.patch = patch.object(db, "_get_pool", return_value=self.pool)
        self.patch.start()
        db._last_used.clear()

    def tearDown(self):
        self.patch.stop()

    def test_connection_is_reused(self):
        c1 = db.get_db_connection()
        raw1 = c1._conn
        c1.close()
        c2 = db.get_db_connection()
        self.assertIs(c2._conn, raw1)
        c2.close()
        self.assertEqual(self.pool.created, 1)

    def test_open_transaction_rolled_back_on_return(self):
        c = db.get_db_connection()
        c._conn.status = INTRANS
        c.close()
        self.assertEqual(c._conn.rollbacks, 1)

    def test_double_close_is_safe_and_releases_one_slot(self):
        c = db.get_db_connection()
        c.close()
        c.close()
        # All slots must be free again: borrowing the max number must not block
        held = [db.get_db_connection() for _ in range(db.POOL_MAX_CONN)]
        for h in held:
            h.close()

    def test_closed_connection_is_discarded(self):
        c = db.get_db_connection()
        c._conn.closed = 1
        c.close()
        self.assertEqual(self.pool.discarded, 1)
        self.assertEqual(self.pool.idle, [])

    def test_stale_idle_connection_is_replaced(self):
        c = db.get_db_connection()
        raw = c._conn
        c.close()
        raw.ping_fails = True
        db._last_used[id(raw)] = 0  # pretend it has been idle for ages
        with patch.object(db.time, "sleep"):
            c2 = db.get_db_connection()
        self.assertIsNot(c2._conn, raw)
        self.assertEqual(self.pool.discarded, 1)
        c2.close()

    def test_exhausted_pool_times_out_instead_of_crashing(self):
        held = [db.get_db_connection() for _ in range(db.POOL_MAX_CONN)]
        with patch.object(db, "POOL_WAIT_SECONDS", 0.05):
            with self.assertRaises(psycopg2.OperationalError):
                db.get_db_connection()
        for h in held:
            h.close()

    def test_wrapper_delegates_and_works_as_context_manager(self):
        with db.get_db_connection() as c:
            with c.cursor() as cur:
                cur.execute("SELECT 1;")
            c.commit()
        self.assertEqual(len(self.pool.idle), 1)

    def test_autocommit_read_is_reset_before_reuse(self):
        c = db.get_db_connection(autocommit=True)
        raw = c._conn
        self.assertTrue(raw.autocommit)
        c.close()
        self.assertFalse(raw.autocommit)
        self.assertEqual(raw.rollbacks, 0)  # no extra round trip for reads

    def test_cleanup_error_discards_connection_and_frees_slot(self):
        c = db.get_db_connection()
        c._conn.status = INTRANS
        c._conn.rollback_raises = True
        c.close()
        self.assertEqual(self.pool.discarded, 1)
        held = [db.get_db_connection() for _ in range(db.POOL_MAX_CONN)]
        for h in held:
            h.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
