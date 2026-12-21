"""Parameterized SQLite operations. A single atomic snapshot contains each run and its events."""

import json
import secrets
import time
from hashlib import sha256
from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from .contracts import Credentials, Preferences, Profile, Registration, Start, Workout
from .engine.catalog import CATALOG
from .migrate import initialize
from .session import utcstamp

GUEST = "physio_guest"
ACCOUNT = "physio_account"
DAY = 86400


class Problem(Exception):
    def __init__(self, status, detail):
        self.status = status
        self.detail = detail
        super().__init__(detail)


def digest(token):
    return sha256(token.encode()).hexdigest()


def one(conn, sql, **params):
    return conn.execute(text(sql), params).mappings().first()


def token_for(conn, owner, guest):
    token = secrets.token_urlsafe(32)
    duration = (365 if guest else 7) * DAY
    now = int(time.time())
    conn.execute(text("DELETE FROM access_tokens WHERE expires<=:t"), {"t": now})
    conn.execute(
        text("INSERT INTO access_tokens (owner,digest,expires) VALUES (:id,:d,:e)"),
        {"id": owner, "d": digest(token), "e": now + duration},
    )
    return GUEST if guest else ACCOUNT, token, duration


def utc_legacy(value):
    if not value:
        return None
    return value.replace(" ", "T") + "Z" if " " in value else value


def historical(row, events=None):
    ex = CATALOG.get(row.exercise_type)
    name = ex.name if ex else row.exercise_type.replace("_", " ").title()
    part = {
        "exercise": row.exercise_type,
        "name": name,
        "step": 0,
        "number": 1,
        "seconds": row.duration_seconds or 0,
        "target": None,
        "timed": False,
        "done": True,
        "reps": row.total_reps or 0,
        "correct": row.correct_reps or 0,
        "unassessed": 0,
        "hold": 0,
        "issues": {},
    }
    if events is not None:
        part["events"] = [
            {
                "side": None,
                "correct": bool(event.is_correct),
                "peak": event.peak_angle,
                "seconds": None,
                "issue": None,
            }
            for event in events
        ]
    return {
        "id": "legacy-" + row.session_id,
        "title": name,
        "mode": "legacy",
        "created": utc_legacy(row.started_at),
        "started": utc_legacy(row.started_at),
        "ended": utc_legacy(row.ended_at),
        "steps": [],
        "parts": [part],
        **{k: part[k] for k in ("seconds", "reps", "correct", "unassessed", "hold")},
    }


class Store:
    def __init__(self, settings):
        self.engine = initialize(settings)

    def close(self):
        self.engine.dispose()

    def owner(self, cookies):
        token = cookies.get(ACCOUNT) or cookies.get(GUEST)
        if not token:
            return None
        with self.engine.connect() as conn:
            row = one(
                conn,
                """SELECT t.owner,p.user_id FROM access_tokens t
                    JOIN profiles p ON p.id=t.owner WHERE t.digest=:d AND t.expires>:t""",
                d=digest(token),
                t=int(time.time()),
            )
            if row and (row.user_id is not None) == bool(cookies.get(ACCOUNT)):
                return row.owner
            return None

    def guest(self):
        owner = str(uuid4())
        with self.engine.begin() as conn:
            conn.execute(text("INSERT INTO profiles (id) VALUES (:id)"), {"id": owner})
            return owner, token_for(conn, owner, True)

    def signup(self, owner, data: Registration):
        values = data.model_dump(exclude={"password"}, mode="json")
        values.update(email=data.email.lower(), hashed=generate_password_hash(data.password))
        try:
            with self.engine.begin() as conn:
                uid = conn.execute(
                    text("""INSERT INTO users(name,email,password_hash,phone,dob,age,height,weight)
                       VALUES (:name,:email,:hashed,:phone,:dob,:age,:height,:weight)"""),
                    values,
                ).lastrowid
                res = conn.execute(
                    text(
                        "UPDATE profiles SET user_id=:uid,name=NULL WHERE id=:id AND user_id IS NULL"
                    ),
                    {"id": owner, "uid": uid},
                )
                if res.rowcount != 1:
                    raise Problem(409, "Sign out before creating another account.")
                conn.execute(text("DELETE FROM access_tokens WHERE owner=:id"), {"id": owner})
                return token_for(conn, owner, False)
        except IntegrityError as exc:
            raise Problem(409, "This email is already in use.") from exc

    def login(self, data: Credentials):
        with self.engine.connect() as conn:
            user = one(
                conn,
                "SELECT id,password_hash FROM users WHERE email=:email",
                email=data.email.lower(),
            )
        if not user or not check_password_hash(user.password_hash, data.password):
            raise Problem(401, "Email or password did not match.")
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO profiles(id,user_id) VALUES(:id,:u) ON CONFLICT(user_id) DO NOTHING"
                ),
                {"id": str(uuid4()), "u": user.id},
            )
            owner = one(conn, "SELECT id FROM profiles WHERE user_id=:u", u=user.id).id
            return owner, token_for(conn, owner, False)

    def logout(self, token):
        with self.engine.begin() as conn:
            conn.execute(text("DELETE FROM access_tokens WHERE digest=:d"), {"d": digest(token)})

    def profile(self, owner):
        with self.engine.connect() as conn:
            row = one(
                conn,
                """SELECT p.id,p.user_id,p.preferences,COALESCE(u.name,p.name) AS name,
                    u.email,u.phone,u.dob,u.age,u.height,u.weight
                    FROM profiles p LEFT JOIN users u ON p.user_id=u.id WHERE p.id=:id""",
                id=owner,
            )
            if not row:
                raise Problem(401, "Your local session expired.")
            return {
                "id": owner,
                "guest": row.user_id is None,
                "preferences": Preferences.model_validate_json(row.preferences).model_dump(),
                **{
                    key: row[key]
                    for key in ("name", "email", "phone", "dob", "age", "height", "weight")
                },
            }

    def set_profile(self, owner, profile: Profile):
        with self.engine.begin() as conn:
            params = profile.model_dump(mode="json") | {"owner": owner}
            res = conn.execute(
                text("""UPDATE users SET name=:name,phone=:phone,age=:age,dob=:dob,height=:height,weight=:weight
                WHERE id=(SELECT user_id FROM profiles WHERE id=:owner)"""),
                params,
            )
            if not res.rowcount:
                conn.execute(text("UPDATE profiles SET name=:name WHERE id=:owner"), params)

    def set_preferences(self, owner, settings: Preferences):
        with self.engine.begin() as conn:
            conn.execute(
                text("UPDATE profiles SET preferences=:p WHERE id=:id"),
                {"p": settings.model_dump_json(), "id": owner},
            )

    def create(self, owner, start: Start):
        w = Workout(**start.model_dump(), created=utcstamp())
        with self.engine.begin() as conn:
            res = conn.execute(
                text("""INSERT INTO workouts (id,owner,mode,created,revision,summary,payload)
                    VALUES(:id,:owner,:mode,:created,0,:summary,:payload) ON CONFLICT(id) DO NOTHING"""),
                {
                    "owner": owner,
                    "id": str(w.id),
                    "mode": w.mode,
                    "created": w.created,
                    "summary": json.dumps(w.summary()),
                    "payload": w.model_dump_json(),
                },
            )
            if res.rowcount:
                return w
        existing = self.load(owner, str(start.id))
        if (
            existing.mode != start.mode
            or existing.title != start.title
            or existing.steps != start.steps
        ):
            raise Problem(409, "That session ID is already in use.")
        return existing

    def load(self, owner, key):
        with self.engine.connect() as conn:
            row = one(
                conn,
                "SELECT payload FROM workouts WHERE owner=:owner AND id=:id",
                owner=owner,
                id=key,
            )
            if not row:
                raise Problem(404, "Session not found.")
            return Workout.model_validate_json(row.payload)

    def save(self, owner, w: Workout):
        updated = w.model_copy(update={"revision": w.revision + 1})
        with self.engine.begin() as conn:
            result = conn.execute(
                text("""UPDATE workouts SET payload=:data,summary=:summary,ended=:ended,
                    revision=revision+1 WHERE owner=:owner AND id=:id AND revision=:rev AND ended IS NULL"""),
                {
                    "data": updated.model_dump_json(),
                    "owner": owner,
                    "id": str(w.id),
                    "ended": w.ended,
                    "summary": json.dumps(w.summary()),
                    "rev": w.revision,
                },
            )
            if result.rowcount != 1:
                raise Problem(409, "Another session update was already saved. Reopen this session.")
        w.revision = updated.revision

    def history(self, owner, mode, include_open=False):
        with self.engine.connect() as conn:
            rows = conn.execute(
                text("""SELECT summary FROM workouts WHERE owner=:owner AND mode=:mode
                   AND (:all_rows OR ended IS NOT NULL) ORDER BY created DESC"""),
                {"owner": owner, "mode": mode, "all_rows": include_open},
            )
            results = [json.loads(r.summary) for r in rows]
            if mode == "camera":
                legacy = conn.execute(
                    text("""SELECT s.* FROM sessions s JOIN profiles p ON p.user_id=s.user_id
                    WHERE p.id=:owner AND s.ended_at IS NOT NULL"""),
                    {"owner": owner},
                )
                results.extend(historical(r) for r in legacy)
        return sorted(results, key=lambda w: w["ended"] or w["created"] or "", reverse=True)

    def detail(self, owner, key):
        if not key.startswith("legacy-"):
            return self.load(owner, key).summary(detail=True)
        with self.engine.connect() as conn:
            hit = one(
                conn,
                """SELECT s.* FROM sessions s JOIN profiles p ON p.user_id=s.user_id
                    WHERE p.id=:owner AND s.session_id=:sid""",
                owner=owner,
                sid=key[7:],
            )
            if hit is None:
                raise Problem(404, "Session not found.")
            events = conn.execute(
                text("SELECT * FROM rep_events WHERE session_id=:id ORDER BY rep_number,id"),
                {"id": hit.session_id},
            )
            return historical(hit, events)

    def remove(self, owner, key=None):
        # Check ownership before deleting any related rows. Orphans stay unattached.
        with self.engine.begin() as conn:
            params = {"owner": owner, "key": key, "legacy": key[7:] if key else None}
            user = one(conn, "SELECT user_id FROM profiles WHERE id=:owner", owner=owner)
            if not user:
                raise Problem(401, "Your local session expired.")
            params["u"] = user.user_id
            if key is None or key.startswith("legacy-"):
                stmt = "SELECT session_id FROM sessions WHERE user_id=:u AND (:key IS NULL OR session_id=:legacy)"
                for table in ("rep_events", "feedback_log"):
                    conn.execute(text(f"DELETE FROM {table} WHERE session_id IN ({stmt})"), params)
                deleted = conn.execute(
                    text(f"DELETE FROM sessions WHERE session_id IN ({stmt})"), params
                )
            else:
                deleted = conn.execute(
                    text("DELETE FROM workouts WHERE owner=:owner AND id=:key"), params
                )
            if key is None:
                conn.execute(text("DELETE FROM profiles WHERE id=:owner"), params)
                conn.execute(text("DELETE FROM users WHERE id=:u"), params)
            elif not deleted.rowcount:
                raise Problem(404, "Session not found.")
