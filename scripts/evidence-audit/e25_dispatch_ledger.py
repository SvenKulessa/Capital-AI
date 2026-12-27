"""E25 R2 offline dispatch ledger, for private disposable synthetic fixtures only.

No runtime registration, scheduler, provider ports, external action or real identity.
All state transitions and receipts are local test data; effect is always NONE.
"""
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import stat
import tempfile

PROJECT = "CAPITAL-AI"
REPO_ID = 1293009324
MAX_ATTEMPTS = 3
MAX_RUN_MS = 600_000
LEASE_MS = 60_000
ROLES = frozenset({"SUNNY", "TRUST", "PLATFORM", "PRODUCT", "MARKET", "GROWTH"})
REQUEST_FIELDS = frozenset({
    "project", "repo_id", "tenant", "task_id", "revision", "action_id",
    "operation", "scope", "target", "payload_sha256", "main_sha", "head_sha",
    "policy_sha256", "provider", "budget_micro_eur",
})
ACTIVE = ("PENDING_ACK", "ACKED", "INTENT_DURABLE", "EFFECT_UNKNOWN",
          "RECEIPT_READY", "RECEIPT_VERIFIED", "WRITEBACK_PENDING")
WORKER_ACTIVE = ("PENDING_ACK", "ACKED", "INTENT_DURABLE", "EFFECT_UNKNOWN", "RECEIPT_READY")
TICKET_FIELDS = frozenset({"claim_id", "fence"})
SCHEMA = """
CREATE TABLE config (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1), fixture_time INTEGER NOT NULL,
    main_sha TEXT NOT NULL, policy_sha TEXT NOT NULL, stopped INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE task_revisions(task_key TEXT PRIMARY KEY, revision INTEGER NOT NULL, hold INTEGER NOT NULL DEFAULT 0);
CREATE TABLE tasks (
    slot TEXT PRIMARY KEY, task_key TEXT NOT NULL, fingerprint TEXT NOT NULL, envelope TEXT NOT NULL,
    hold INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE grants (
    digest TEXT PRIMARY KEY, slot TEXT NOT NULL REFERENCES tasks(slot),
    actor TEXT NOT NULL, worker TEXT NOT NULL, expires INTEGER NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE fences(scope TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE claims (
    slot TEXT PRIMARY KEY REFERENCES tasks(slot), scope TEXT NOT NULL,
    fingerprint TEXT NOT NULL, claim_id TEXT NOT NULL UNIQUE,
    fence INTEGER NOT NULL, grant_digest TEXT NOT NULL REFERENCES grants(digest),
    attempt INTEGER NOT NULL, started INTEGER NOT NULL, lease_until INTEGER NOT NULL,
    actor TEXT NOT NULL, worker TEXT NOT NULL, trigger_id TEXT NOT NULL, run_id TEXT NOT NULL,
    status TEXT NOT NULL, stopped INTEGER NOT NULL DEFAULT 0,
    receipt TEXT, receipt_hash TEXT
);
"""


class Rejected(Exception):
    """Fixed diagnostic only; never includes input or file paths."""


def need(ok, reason):
    if not ok:
        raise Rejected(reason)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def digest(value):
    return hashlib.sha256(canonical(value).encode("ascii")).hexdigest()


def valid_hex(value, length):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{%s}" % length, value) is not None


def fixture_name(value, prefix):
    return isinstance(value, str) and re.fullmatch(prefix + r"[A-Za-z0-9_-]{1,48}", value) is not None


def validate_request(req):
    need(type(req) is dict and set(req) == REQUEST_FIELDS, "INVALID_ENVELOPE")
    need(req["project"] == PROJECT and type(req["repo_id"]) is int and req["repo_id"] == REPO_ID,
         "PROJECT_REPOSITORY")
    need(fixture_name(req["tenant"], "fixture-tenant-")
         and fixture_name(req["task_id"], "E25-FIXTURE-")
         and fixture_name(req["action_id"], "action-")
         and fixture_name(req["scope"], "fixture-scope-")
         and fixture_name(req["target"], "fixture-target-"), "FIXTURE_SCOPE")
    need(type(req["revision"]) is int and 0 < req["revision"] <= 1_000_000, "REVISION")
    need(req["operation"] == "SYNTHETIC_TEST" and req["provider"] == "NONE"
         and type(req["budget_micro_eur"]) is int and req["budget_micro_eur"] == 0,
         "EXTERNAL_EFFECT_OR_COST_FORBIDDEN")
    need(all(valid_hex(req[k], 40) for k in ("main_sha", "head_sha"))
         and all(valid_hex(req[k], 64) for k in ("payload_sha256", "policy_sha256")),
         "SHA_BOUNDARY")
    # Independent of the mutable payload: same logical effect cannot gain a different key.
    slot = digest([req[k] for k in ("project", "repo_id", "tenant", "task_id", "revision", "action_id")])
    return slot, digest(req)


def task_key(req):
    return digest([req[k] for k in ("project", "repo_id", "tenant", "task_id")])


def result(state, **data):
    return dict(state=state, syntheticOnly=True, activation=False,
                authorityGranted=False, effect="NONE", costMicroEur=0, **data)


def token_digest(token):
    need(valid_hex(token, 64), "FIXTURE_AUTHORITY")
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def checked_dir(path):
    path = Path(path)
    need(path.is_absolute() and path.parent == Path(tempfile.gettempdir()).resolve()
         and path.name.startswith("cai-e25-fixture-") and path.resolve(strict=True) == path,
         "FIXTURE_DIRECTORY")
    info = path.lstat()
    need(stat.S_ISDIR(info.st_mode) and info.st_uid == os.geteuid()
         and stat.S_IMODE(info.st_mode) == 0o700, "FIXTURE_DIRECTORY")
    return path


def private_file(path):
    info = path.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == os.geteuid()
         and stat.S_IMODE(info.st_mode) == 0o600, "FIXTURE_FILE")
    return path


def exclusive_file(path, data):
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def read_marker(path):
    private_file(path)
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as stream:
        return stream.read(65)


def create_fixture(main_sha, policy_sha):
    """Return private root, fixture membership and independent control capability."""
    need(valid_hex(main_sha, 40) and valid_hex(policy_sha, 64), "SHA_BOUNDARY")
    root = Path(tempfile.mkdtemp(prefix="cai-e25-fixture-")).resolve()
    membership = secrets.token_hex(32)
    control = secrets.token_hex(32)
    exclusive_file(root / "fixture.marker", token_digest(membership).encode("ascii"))
    exclusive_file(root / "fixture.control", token_digest(control).encode("ascii"))
    exclusive_file(root / "fixture.sqlite", b"")
    conn = sqlite3.connect((root / "fixture.sqlite").as_uri() + "?mode=rw", uri=True)
    try:
        conn.executescript(SCHEMA)
        conn.execute("INSERT INTO config(singleton,fixture_time,main_sha,policy_sha) VALUES(1,0,?,?)",
                     (main_sha, policy_sha))
        conn.commit()
    finally:
        conn.close()
    return root, membership, control


class OfflineLedger:
    """Synthetic membership capability, not a production security boundary.

    The control capability is only for a trusted test harness. Fixture data on disk
    is not protected against hostile code running as the same OS identity.
    """
    def __init__(self, path, membership):
        self.root = checked_dir(path)
        self.membership_digest = token_digest(membership)
        need(read_marker(self.root / "fixture.marker") == self.membership_digest.encode("ascii"),
             "FIXTURE_MEMBERSHIP")
        private_file(self.root / "fixture.sqlite")

    @contextmanager
    def _transaction(self):
        checked_dir(self.root)
        need(read_marker(self.root / "fixture.marker") == self.membership_digest.encode("ascii"),
             "FIXTURE_MEMBERSHIP")
        db = private_file(self.root / "fixture.sqlite")
        conn = sqlite3.connect(db.as_uri() + "?mode=rw", uri=True, timeout=5,
                               isolation_level=None)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA foreign_keys=ON")
            conn.execute("PRAGMA synchronous=FULL")
            conn.execute("BEGIN IMMEDIATE")
            yield conn
            conn.execute("COMMIT")
        except BaseException:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def _control(self, control):
        checked_dir(self.root)
        need(secrets.compare_digest(token_digest(control).encode("ascii"),
                                    read_marker(self.root / "fixture.control")), "FIXTURE_CONTROL")

    def provision(self, control, req, actor, worker, expires_ms):
        """Trusted fixture setup only; a worker cannot self-create a grant."""
        self._control(control)
        slot, fingerprint = validate_request(req)
        need(isinstance(actor, str) and actor in ROLES and fixture_name(worker, "fixture-worker-"), "FIXTURE_ACTOR")
        need(type(expires_ms) is int and 0 < expires_ms <= 3_600_000, "FIXTURE_EXPIRY")
        token = secrets.token_hex(32)
        with self._transaction() as db:
            meta = db.execute("SELECT * FROM config").fetchone()
            need(expires_ms > meta["fixture_time"], "FIXTURE_EXPIRY")
            logical = task_key(req)
            current = db.execute("SELECT revision,hold FROM task_revisions WHERE task_key=?", (logical,)).fetchone()
            need(current is None or not current["hold"], "LOGICAL_TASK_HOLD")
            need(current is None or req["revision"] >= current["revision"], "STALE_TASK_REVISION")
            task = db.execute("SELECT * FROM tasks WHERE slot=?", (slot,)).fetchone()
            if task is None:
                # A scope, action or revision change cannot erase prior uncertain intent
                # or a pending evidence writeback for the same logical task.
                prior = db.execute("SELECT 1 FROM claims c JOIN tasks t ON c.slot=t.slot "
                                   "WHERE t.task_key=? AND c.status<>'DONE'", (logical,)).fetchone()
                need(prior is None, "LOGICAL_TASK_UNRESOLVED")
                db.execute("INSERT INTO tasks(slot,task_key,fingerprint,envelope) VALUES(?,?,?,?)",
                           (slot, logical, fingerprint, canonical(req)))
            else:
                need(task["fingerprint"] == fingerprint, "IDEMPOTENCY_CONFLICT")
            db.execute("INSERT INTO task_revisions(task_key,revision) VALUES(?,?) ON CONFLICT(task_key) "
                       "DO UPDATE SET revision=excluded.revision", (logical, req["revision"]))
            db.execute("INSERT INTO grants(digest,slot,actor,worker,expires) VALUES(?,?,?,?,?)",
                       (token_digest(token), slot, actor, worker, expires_ms))
        return token

    def advance(self, control, delta_ms):
        self._control(control)
        need(type(delta_ms) is int and 0 <= delta_ms <= 3_600_000, "FIXTURE_CLOCK")
        with self._transaction() as db:
            db.execute("UPDATE config SET fixture_time=fixture_time+?", (delta_ms,))

    def stop(self, control):
        self._control(control)
        with self._transaction() as db:
            db.execute("UPDATE config SET stopped=1")

    def set_current(self, control, main_sha, policy_sha):
        self._control(control)
        need(valid_hex(main_sha, 40) and valid_hex(policy_sha, 64), "SHA_BOUNDARY")
        with self._transaction() as db:
            db.execute("UPDATE config SET main_sha=?,policy_sha=?", (main_sha, policy_sha))

    def hold(self, control, req):
        self._control(control)
        slot, fingerprint = validate_request(req)
        with self._transaction() as db:
            need(db.execute("UPDATE tasks SET hold=1 WHERE slot=? AND fingerprint=?",
                            (slot, fingerprint)).rowcount == 1, "TASK_NOT_FOUND")
            need(db.execute("UPDATE task_revisions SET hold=1 WHERE task_key=?",
                            (task_key(req),)).rowcount == 1, "TASK_NOT_FOUND")

    def set_ready(self, control, req, ready):
        self._control(control)
        need(type(ready) is bool, "INVALID_READY_STATE")
        slot, fingerprint = validate_request(req)
        with self._transaction() as db:
            need(db.execute("UPDATE tasks SET ready=? WHERE slot=? AND fingerprint=?",
                            (int(ready), slot, fingerprint)).rowcount == 1, "TASK_NOT_FOUND")

    def revoke(self, control, token):
        self._control(control)
        with self._transaction() as db:
            need(db.execute("UPDATE grants SET revoked=1 WHERE digest=?",
                            (token_digest(token),)).rowcount == 1, "GRANT_NOT_FOUND")

    def _auth(self, db, req, token):
        slot, fingerprint = validate_request(req)
        meta = db.execute("SELECT * FROM config").fetchone()
        task = db.execute("SELECT * FROM tasks WHERE slot=?", (slot,)).fetchone()
        grant = db.execute("SELECT * FROM grants WHERE digest=? AND slot=?",
                           (token_digest(token), slot)).fetchone()
        need(grant is not None and grant["actor"] in ROLES, "FIXTURE_AUTHORITY")
        need(task is not None, "TASK_NOT_FOUND")
        need(task["fingerprint"] == fingerprint and task["envelope"] == canonical(req),
             "IDEMPOTENCY_CONFLICT")
        current = db.execute("SELECT revision,hold FROM task_revisions WHERE task_key=?", (task_key(req),)).fetchone()
        need(current is not None and current["revision"] == req["revision"], "STALE_TASK_REVISION")
        need(not current["hold"], "LOGICAL_TASK_HOLD")
        now = meta["fixture_time"]
        need(not meta["stopped"] and not task["hold"] and task["ready"], "STOP_OR_HOLD")
        need(not grant["revoked"] and now < grant["expires"], "REVOKED_OR_EXPIRED")
        need(req["main_sha"] == meta["main_sha"] and req["policy_sha256"] == meta["policy_sha"],
             "STALE_MAIN_OR_POLICY")
        return slot, fingerprint, grant, now

    @staticmethod
    def _ticket(row):
        return {"claim_id": row["claim_id"], "fence": row["fence"]}

    @staticmethod
    def _checked_receipt(row, req):
        need(row["receipt"] is not None and valid_hex(row["receipt_hash"], 64), "RECEIPT_UNPROVEN")
        try:
            data = json.loads(row["receipt"])
        except (ValueError, TypeError):
            raise Rejected("RECEIPT_UNPROVEN") from None
        need(type(data) is dict and digest(data) == row["receipt_hash"]
             and data == OfflineLedger._receipt_data(row, req),
             "RECEIPT_UNPROVEN")
        return {"receipt": data, "receipt_sha256": row["receipt_hash"]}

    @staticmethod
    def _receipt_data(row, req):
        return dict(project=PROJECT, repo_id=REPO_ID, tenant=req["tenant"], task_id=req["task_id"],
                    revision=req["revision"], action_id=req["action_id"], source_sha=req["main_sha"],
                    policy_sha256=req["policy_sha256"], payload_sha256=req["payload_sha256"],
                    head_sha=req["head_sha"], scope=req["scope"], target=req["target"],
                    actor=row["actor"], worker_id=row["worker"], trigger_id=row["trigger_id"],
                    run_id=row["run_id"], request_sha256=row["fingerprint"], claim_id=row["claim_id"], fence=row["fence"],
                    attempt=row["attempt"], execution="SYNTHETIC_FIXTURE_ONLY",
                    authorityGranted=False, activation=False, effect="NONE", costMicroEur=0)

    @staticmethod
    def _blocked(exc):
        return result("HOLD", reason=str(exc) if isinstance(exc, Rejected) else "LEDGER_UNAVAILABLE")

    def claim(self, req, token, *, trigger="fixture-trigger-default", run="fixture-run-default"):
        try:
            need(fixture_name(trigger, "fixture-trigger-") and fixture_name(run, "fixture-run-"),
                 "FIXTURE_TRIGGER_OR_RUN")
            with self._transaction() as db:
                slot, fingerprint, grant, now = self._auth(db, req, token)
                row = db.execute("SELECT * FROM claims WHERE slot=?", (slot,)).fetchone()
                if row is not None:
                    need(row["fingerprint"] == fingerprint, "IDEMPOTENCY_CONFLICT")
                    if row["status"] in ("RECEIPT_READY", "RECEIPT_VERIFIED", "WRITEBACK_PENDING", "DONE"):
                        receipt = self._checked_receipt(row, req)
                        next_state = {"RECEIPT_READY": "VERIFY_RECEIPT_ONLY",
                                      "RECEIPT_VERIFIED": "WRITEBACK_ONLY",
                                      "WRITEBACK_PENDING": "WRITEBACK_ONLY",
                                      "DONE": "REUSE_RECEIPT"}[row["status"]]
                        return result(next_state, **receipt)
                    if row["status"] in ("INTENT_DURABLE", "EFFECT_UNKNOWN"):
                        return result("HOLD", reason="UNCERTAIN_EFFECT_RECONCILIATION")
                    if row["status"] != "RECLAIMABLE":
                        return result("BUSY" if now < row["lease_until"] else "HOLD",
                                      reason="ACTIVE_CLAIM" if now < row["lease_until"] else "EXPIRED_CLAIM_REVIEW")
                prior = db.execute("SELECT 1 FROM claims c JOIN tasks t ON c.slot=t.slot "
                                   "WHERE t.task_key=? AND c.slot<>? AND c.status<>'DONE'",
                                   (task_key(req), slot)).fetchone()
                need(prior is None, "LOGICAL_TASK_UNRESOLVED")
                conflicts = db.execute(
                    "SELECT 1 FROM claims WHERE scope=? AND status IN (?,?,?,?,?,?,?)",
                    (req["scope"], *ACTIVE)).fetchone()
                if conflicts is not None:
                    return result("BUSY", reason="CONFLICT_SCOPE")
                # One synthetic worker across all scopes. An expired or unknown
                # outstanding intent is sticky; no competing dispatch until a
                # durable receipt or explicit, safe pre-intent recovery.
                worker = db.execute("SELECT 1 FROM claims WHERE status IN (?,?,?,?,?)",
                                    WORKER_ACTIVE).fetchone()
                if worker is not None:
                    return result("BUSY", reason="WORKER_OCCUPIED")
                attempt = row["attempt"] + 1 if row else 1
                started = row["started"] if row else now
                need(attempt <= MAX_ATTEMPTS and now < started + MAX_RUN_MS, "BOUNDED_LIMIT")
                db.execute("INSERT INTO fences(scope,value) VALUES(?,1) ON CONFLICT(scope) "
                           "DO UPDATE SET value=value+1", (req["scope"],))
                fence = db.execute("SELECT value FROM fences WHERE scope=?", (req["scope"],)).fetchone()[0]
                claim_id = secrets.token_hex(16)
                lease = min(now + LEASE_MS, started + MAX_RUN_MS, grant["expires"])
                values = (slot, req["scope"], fingerprint, claim_id, fence, grant["digest"],
                          attempt, started, lease, grant["actor"], grant["worker"], trigger, run, "PENDING_ACK")
                if row is None:
                    db.execute("INSERT INTO claims(slot,scope,fingerprint,claim_id,fence,grant_digest,"
                               "attempt,started,lease_until,actor,worker,trigger_id,run_id,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", values)
                else:
                    db.execute("UPDATE claims SET scope=?,fingerprint=?,claim_id=?,fence=?,grant_digest=?,"
                               "attempt=?,started=?,lease_until=?,actor=?,worker=?,trigger_id=?,run_id=?,status=?,stopped=0 WHERE slot=?",
                               (*values[1:], slot))
                return result("CLAIMED", ticket={"claim_id": claim_id, "fence": fence},
                              attempt=attempt, lease_until=lease)
        except (Rejected, sqlite3.Error, OSError) as exc:
            return self._blocked(exc)

    def _owned(self, db, req, token, ticket, *, require_live):
        slot, fingerprint, grant, now = self._auth(db, req, token)
        need(type(ticket) is dict and set(ticket) == TICKET_FIELDS
             and valid_hex(ticket["claim_id"], 32) and type(ticket["fence"]) is int,
             "INVALID_TICKET")
        row = db.execute("SELECT * FROM claims WHERE slot=?", (slot,)).fetchone()
        current = db.execute("SELECT value FROM fences WHERE scope=?", (req["scope"],)).fetchone()
        need(row is not None and row["fingerprint"] == fingerprint and
             self._ticket(row) == ticket and row["grant_digest"] == grant["digest"]
             and current is not None and current["value"] == row["fence"], "STALE_OR_FOREIGN_FENCE")
        if require_live:
            need(now < row["lease_until"] and now < row["started"] + MAX_RUN_MS
                 and not row["stopped"], "LEASE_EXPIRED_OR_STOPPED")
        return row, grant, now

    def transition(self, req, token, ticket, action, receipt_sha256=None):
        """Only fixed local fixture transitions; no provider callback or I/O port."""
        if action not in ("ack", "heartbeat", "intent", "unknown", "receipt",
                          "verify_receipt", "writeback_failed", "confirm_writeback"):
            return result("HOLD", reason="INVALID_ACTION")
        try:
            with self._transaction() as db:
                row, grant, now = self._owned(db, req, token, ticket,
                                              require_live=action not in ("verify_receipt", "writeback_failed", "confirm_writeback"))
                slot, state = row["slot"], row["status"]
                if action == "ack":
                    need(state == "PENDING_ACK", "INVALID_STATE")
                    db.execute("UPDATE claims SET status='ACKED' WHERE slot=?", (slot,))
                    return result("ACKED", ticket=self._ticket(row))
                if action == "heartbeat":
                    need(state in ("PENDING_ACK", "ACKED", "INTENT_DURABLE"), "INVALID_STATE")
                    expiry = min(now + LEASE_MS, row["started"] + MAX_RUN_MS, grant["expires"])
                    db.execute("UPDATE claims SET lease_until=? WHERE slot=?", (expiry, slot))
                    return result("HEARTBEAT", lease_until=expiry)
                if action == "intent":
                    need(state == "ACKED", "ACK_REQUIRED")
                    db.execute("UPDATE claims SET status='INTENT_DURABLE' WHERE slot=?", (slot,))
                    return result("INTENT_DURABLE")
                if action == "unknown":
                    need(state == "INTENT_DURABLE", "INTENT_REQUIRED")
                    db.execute("UPDATE claims SET status='EFFECT_UNKNOWN' WHERE slot=?", (slot,))
                    return result("HOLD", reason="UNCERTAIN_EFFECT_RECONCILIATION")
                if action == "receipt":
                    need(state == "INTENT_DURABLE", "INTENT_REQUIRED")
                    data = self._receipt_data(row, req)
                    sha = digest(data)
                    db.execute("UPDATE claims SET status='RECEIPT_READY',receipt=?,receipt_hash=? WHERE slot=?",
                               (canonical(data), sha, slot))
                    return result("RECEIPT_READY", receipt=data, receipt_sha256=sha)
                need(state in ("RECEIPT_READY", "RECEIPT_VERIFIED", "WRITEBACK_PENDING"), "INVALID_STATE")
                receipt = self._checked_receipt(row, req)
                need(receipt_sha256 == receipt["receipt_sha256"], "RECEIPT_UNPROVEN")
                if action == "verify_receipt":
                    need(state == "RECEIPT_READY", "INVALID_STATE")
                    db.execute("UPDATE claims SET status='RECEIPT_VERIFIED' WHERE slot=?", (slot,))
                    return result("RECEIPT_VERIFIED", **receipt)
                # Neither a failure report nor confirmation can substitute
                # for the explicit, persisted receipt verification transition.
                need(state in ("RECEIPT_VERIFIED", "WRITEBACK_PENDING"),
                     "RECEIPT_VERIFICATION_REQUIRED")
                if action == "writeback_failed":
                    db.execute("UPDATE claims SET status='WRITEBACK_PENDING' WHERE slot=?", (slot,))
                    return result("WRITEBACK_PENDING", **receipt)
                db.execute("UPDATE claims SET status='DONE' WHERE slot=?", (slot,))
                return result("DONE", **receipt)
        except (Rejected, sqlite3.Error, OSError) as exc:
            return self._blocked(exc)

    def mark_worker_stopped(self, control, req, ticket):
        """Fixture harness certifies a terminated synthetic worker, never a live host."""
        self._control(control)
        slot, fingerprint = validate_request(req)
        with self._transaction() as db:
            row = db.execute("SELECT * FROM claims WHERE slot=?", (slot,)).fetchone()
            need(row is not None and row["fingerprint"] == fingerprint
                 and self._ticket(row) == ticket, "STALE_OR_FOREIGN_FENCE")
            db.execute("UPDATE claims SET stopped=1 WHERE slot=?", (slot,))

    def recover_pre_intent(self, control, req, token, ticket):
        """Explicit test-harness recovery only, never automatic TTL takeover."""
        try:
            self._control(control)
            with self._transaction() as db:
                row, _, now = self._owned(db, req, token, ticket, require_live=False)
                need(row["status"] in ("PENDING_ACK", "ACKED") and row["stopped"]
                     and now >= row["lease_until"], "RECOVERY_NOT_SAFE")
                db.execute("UPDATE claims SET status='RECLAIMABLE' WHERE slot=?", (row["slot"],))
                return result("RECLAIMABLE")
        except (Rejected, sqlite3.Error, OSError) as exc:
            return self._blocked(exc)

    def stats(self, control):
        """Only aggregate fixture statistics; no token or request body disclosure."""
        self._control(control)
        with self._transaction() as db:
            return {row["status"]: row["n"] for row in db.execute(
                "SELECT status,COUNT(*) AS n FROM claims GROUP BY status")}
