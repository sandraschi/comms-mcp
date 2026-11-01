"""Backend channel-status + config-write tests (Settings Channels section).

channel_statuses() must report all four channels even when adapters throw,
and must never leak tokens or QR payloads. apply_config() validates,
persists to .env, and applies live — rejecting anything outside the
allowlist.
"""

import json
import os

import pytest

from comms_mcp import server
from comms_mcp.adapters import signal, slack, teams, telegram, whatsapp
from comms_mcp.adapters import signal as signal_mod
from comms_mcp.adapters import whatsapp as whatsapp_mod


async def _boom():
    raise RuntimeError("probe exploded")


def _boom_sync():
    raise RuntimeError("probe exploded")


@pytest.mark.asyncio
async def test_channels_all_report_on_total_failure(monkeypatch):
    monkeypatch.setattr(telegram, "get_me", _boom)
    monkeypatch.setattr(whatsapp, "status", _boom)
    monkeypatch.setattr(slack, "status", _boom)
    monkeypatch.setattr(teams, "auth_status", _boom_sync)
    monkeypatch.setattr(signal, "status", _boom)
    channels = await server.channel_statuses()
    assert [c["id"] for c in channels] == ["telegram", "whatsapp", "slack", "teams", "signal"]
    assert all(c["configured"] is False for c in channels)


@pytest.mark.asyncio
async def test_channels_no_secrets_leak(monkeypatch):
    import json

    async def fake_tg():
        return {"ok": True, "result": {"username": "testbot"}}

    async def fake_wa():
        return {
            "success": True,
            "connected": False,
            "qr": "SECRET-QR-PAYLOAD",
            "pairing_code": "123-456",
        }

    async def fake_slack():
        return {
            "success": True,
            "team": {"name": "T"},
            "bot": {"name": "b"},
        }

    monkeypatch.setattr(telegram, "get_me", fake_tg)
    monkeypatch.setattr(whatsapp, "status", fake_wa)
    monkeypatch.setattr(slack, "status", fake_slack)
    channels = await server.channel_statuses()
    blob = json.dumps(channels)
    assert "SECRET-QR-PAYLOAD" not in blob
    assert "123-456" not in blob
    wa = next(c for c in channels if c["id"] == "whatsapp")
    assert wa["pairing_needed"] is True


def _use_tmp_env(tmp_path, monkeypatch):
    env_file = tmp_path / ".env"
    monkeypatch.setattr(server, "_ENV_FILE_OVERRIDE", env_file)
    return env_file


def test_apply_config_rejects_unknown_key(tmp_path, monkeypatch):
    _use_tmp_env(tmp_path, monkeypatch)
    with pytest.raises(ValueError, match="not writable"):
        server.apply_config({"COMMS_EVIL": "1"})


def test_apply_config_validates_retention(tmp_path, monkeypatch):
    _use_tmp_env(tmp_path, monkeypatch)
    with pytest.raises(ValueError, match=">= 1"):
        server.apply_config({"COMMS_RETENTION_DAYS": "0"})
    with pytest.raises(ValueError, match="integer"):
        server.apply_config({"COMMS_RETENTION_DAYS": "abc"})


def test_apply_config_accepts_signal_keys(tmp_path, monkeypatch):
    _use_tmp_env(tmp_path, monkeypatch)
    result = server.apply_config(
        {"COMMS_SIGNAL_NUMBER": "+15550001111", "COMMS_SIGNAL_RECIPIENTS": "+15550002222"}
    )
    assert result == {"applied": ["COMMS_SIGNAL_NUMBER", "COMMS_SIGNAL_RECIPIENTS"]}


@pytest.mark.asyncio
async def test_signal_route_rejects_bad_action():
    result = await server.api_signal_sidecar(_JsonRequest({"action": "dance"}))
    assert result.status_code == 400


def test_apply_config_round_trips_env_file_and_process(tmp_path, monkeypatch):
    env_file = _use_tmp_env(tmp_path, monkeypatch)
    env_file.write_text("# comment\nCOMMS_TELEGRAM_BOT_TOKEN=old\nUNRELATED=keep\n")
    try:
        result = server.apply_config(
            {"COMMS_TELEGRAM_BOT_TOKEN": "new-token", "COMMS_RETENTION_DAYS": "30"}
        )
        assert result == {"applied": ["COMMS_RETENTION_DAYS", "COMMS_TELEGRAM_BOT_TOKEN"]}
        text = env_file.read_text(encoding="utf-8")
        assert "# comment" in text
        assert "UNRELATED=keep" in text
        assert "COMMS_TELEGRAM_BOT_TOKEN=new-token" in text
        assert "COMMS_RETENTION_DAYS=30" in text
        assert os.environ.get("COMMS_TELEGRAM_BOT_TOKEN") == "new-token"
    finally:
        os.environ.pop("COMMS_TELEGRAM_BOT_TOKEN", None)
        os.environ.pop("COMMS_RETENTION_DAYS", None)


class _JsonRequest:
    def __init__(self, body):
        self._body = body

    async def json(self):
        return self._body


def _use_outbox_db(tmp_path, monkeypatch):
    db = tmp_path / "retry.db"
    monkeypatch.setenv("COMMS_DB_PATH", str(db))
    return db


@pytest.mark.asyncio
async def test_outbox_retry_empty_is_noop(tmp_path, monkeypatch):
    _use_outbox_db(tmp_path, monkeypatch)
    result = await server.api_outbox_retry(_JsonRequest({}))
    assert result == {"results": [], "retried": 0}


@pytest.mark.asyncio
async def test_outbox_retry_marks_superseded(tmp_path, monkeypatch):
    import comms_mcp.mcp.tools.comms as comms_mod

    _use_outbox_db(tmp_path, monkeypatch)
    row = server.store.enqueue("telegram", "111", "hello", thread_ts="42", parse_mode="HTML")
    server.store.mark_failed(row["id"], "boom")

    async def fake_send(channel, chat_id, text, thread_ts=None, parse_mode=None):
        assert (channel, chat_id, text, thread_ts, parse_mode) == (
            "telegram",
            "111",
            "hello",
            "42",
            "HTML",
        )
        return {"success": True, "message": "ok"}

    monkeypatch.setattr(comms_mod, "_do_send", fake_send)
    result = await server.api_outbox_retry(_JsonRequest({}))
    assert result == {"results": [{"id": row["id"], "success": True}], "retried": 1}
    remaining = server.store.list_outbox(status="failed")
    assert remaining == []
    retried = server.store.list_outbox(status="retried")
    assert [r["id"] for r in retried] == [row["id"]]


@pytest.mark.asyncio
async def test_outbox_retry_keeps_failures_on_error(tmp_path, monkeypatch):
    import comms_mcp.mcp.tools.comms as comms_mod

    _use_outbox_db(tmp_path, monkeypatch)
    row = server.store.enqueue("telegram", "111", "hello")

    async def fake_send(channel, chat_id, text, thread_ts=None, parse_mode=None):
        return {"success": False, "error": "still down"}

    monkeypatch.setattr(comms_mod, "_do_send", fake_send)
    server.store.mark_failed(row["id"], "boom")
    result = await server.api_outbox_retry(_JsonRequest({"id": row["id"]}))
    assert result["retried"] == 0
    assert len(server.store.list_outbox(status="failed")) == 1


def test_resurrect_idle_without_config(tmp_path, monkeypatch):
    _use_outbox_db(tmp_path, monkeypatch)
    monkeypatch.setenv("COMMS_SIDECAR_AUTOSTART", "1")
    monkeypatch.delenv("COMMS_WHATSAPP_ALLOW_NUMBERS", raising=False)
    monkeypatch.delenv("COMMS_SIGNAL_NUMBER", raising=False)
    monkeypatch.setattr(whatsapp_mod, "_probe_running", lambda: False)
    monkeypatch.setattr(signal_mod, "_probe_running", lambda: False)
    assert server.resurrect_sidecars() == {"whatsapp": "idle", "signal": "idle"}


def test_resurrect_adopts_running_sidecars(tmp_path, monkeypatch):
    _use_outbox_db(tmp_path, monkeypatch)
    monkeypatch.setattr(whatsapp_mod, "_probe_running", lambda: True)
    monkeypatch.setattr(signal_mod, "_probe_running", lambda: True)
    outcome = server.resurrect_sidecars()
    assert outcome == {"whatsapp": "adopted", "signal": "adopted"}
    assert whatsapp_mod.sidecar_state()["phase"] == "running"
    assert signal_mod.sidecar_state()["phase"] == "running"
    whatsapp_mod._set_phase("idle", "")
    signal_mod._set_phase("idle", "")


def _reset_sidecar():
    whatsapp._set_phase("idle", "")
    whatsapp._sidecar_proc = None


def test_sidecar_port_parsing(monkeypatch):
    monkeypatch.delenv("COMMS_WHATSAPP_SIDECAR_URL", raising=False)
    assert whatsapp.sidecar_port() == 11208
    monkeypatch.setenv("COMMS_WHATSAPP_SIDECAR_URL", "http://127.0.0.1:19999")
    assert whatsapp.sidecar_port() == 19999


def test_sidecar_start_short_circuits_when_listening(monkeypatch):
    _reset_sidecar()
    monkeypatch.setattr(whatsapp, "_probe_running", lambda: True)
    result = whatsapp.start_sidecar()
    assert result["phase"] == "running"
    _reset_sidecar()


def test_sidecar_start_fails_cleanly_without_node(monkeypatch):
    import types

    _reset_sidecar()
    monkeypatch.setattr(whatsapp, "_probe_running", lambda: False)
    monkeypatch.setattr(whatsapp, "shutil", types.SimpleNamespace(which=lambda _: None))
    # run synchronously to avoid thread races in test
    whatsapp._run_sidecar()
    state = whatsapp.sidecar_state()
    assert state["phase"] == "failed"
    assert "node" in state["detail"].lower()
    _reset_sidecar()


def test_sidecar_stop_idle_is_noop():
    _reset_sidecar()
    result = whatsapp.stop_sidecar()
    assert result == {"stopped": False, "phase": "idle"}


@pytest.mark.asyncio
async def test_sidecar_route_rejects_bad_action():
    result = await server.api_whatsapp_sidecar(_JsonRequest({"action": "dance"}))
    assert result.status_code == 400


@pytest.mark.asyncio
async def test_sidecar_route_start_delegates(monkeypatch):
    monkeypatch.setattr(whatsapp, "start_sidecar", lambda: {"started": False, "phase": "running"})
    result = await server.api_whatsapp_sidecar(_JsonRequest({"action": "start"}))
    assert result["success"] is True
    assert result["phase"] == "running"


@pytest.mark.asyncio
async def test_teams_auth_reset_needs_no_network():
    result = await server.api_teams_auth(_JsonRequest({"action": "reset"}))
    assert result["success"] is True
    assert result["status"] == "reset"


@pytest.mark.asyncio
async def test_teams_auth_rejects_bad_action():
    result = await server.api_teams_auth(_JsonRequest({"action": "dance"}))
    assert result.status_code == 400


@pytest.mark.asyncio
async def test_whatsapp_qr_never_returns_raw_qr(monkeypatch):
    async def fake_pairing():
        return {"success": True, "qr": "SECRET-QR", "pairing_code": "111-222"}

    monkeypatch.setattr(whatsapp, "pairing_info", fake_pairing)
    result = await server.api_whatsapp_qr()
    blob = json.dumps(result)
    assert "SECRET-QR" not in blob
    assert result["pairing_code"] == "111-222"
    assert result["qr_present"] is True


@pytest.mark.asyncio
async def test_channel_threads_rejects_unknown():
    result = await server.api_channel_threads("irc")
    assert result.status_code == 404


@pytest.mark.asyncio
async def test_channel_threads_telegram_enriches_titles(monkeypatch):
    from comms_mcp.adapters import telegram as tg

    async def fake_get_chat(chat_id):
        return {"success": True, "title": "Family"}

    monkeypatch.setattr(tg, "get_me", lambda: None)  # not used here
    monkeypatch.setattr(tg, "get_chat", fake_get_chat)
    monkeypatch.setattr(tg, "chat_allowlist", lambda: ["111"])
    result = await server.api_channel_threads("telegram")
    assert result["success"] is True
    assert result["threads"] == [{"id": "111", "title": "Family"}]


@pytest.mark.asyncio
async def test_channel_history_rejects_unknown():
    result = await server.api_channel_history("irc")
    assert result.status_code == 404


@pytest.mark.asyncio
async def test_channel_history_slack_live(monkeypatch):
    from comms_mcp.adapters import slack as sl

    async def fake_history(channel, limit=20):
        return {"success": True, "messages": [{"ts": "1", "text": "hi"}]}

    monkeypatch.setattr(sl, "channel_history", fake_history)
    result = await server.api_channel_history("slack", chat_id="C123", limit=5)
    assert result["success"] is True
    assert result["source"] == "live"
    assert result["messages"] == [{"ts": "1", "text": "hi"}]


@pytest.mark.asyncio
async def test_channel_send_rejects_unknown():
    result = await server.api_channel_send("irc", _JsonRequest({}))
    assert result.status_code == 404


@pytest.mark.asyncio
async def test_channel_send_requires_chat_and_text():
    result = await server.api_channel_send("telegram", _JsonRequest({"chat_id": "", "text": ""}))
    assert result.status_code == 400


@pytest.mark.asyncio
async def test_channel_send_delegates_to_outbox(tmp_path, monkeypatch):
    import comms_mcp.mcp.tools.comms as comms_mod

    _use_outbox_db(tmp_path, monkeypatch)

    async def fake_send(channel, chat_id, text, thread_ts=None, parse_mode=None):
        assert (channel, chat_id, text) == ("signal", "+15550001111", "ping")
        return {"success": True, "message": "sent", "outbox_id": 99}

    monkeypatch.setattr(comms_mod, "_do_send", fake_send)
    result = await server.api_channel_send(
        "signal", _JsonRequest({"chat_id": "+15550001111", "text": "ping"})
    )
    assert result["success"] is True


@pytest.mark.asyncio
async def test_allowlists_returns_all_channels_without_secrets():
    import json

    result = await server.api_allowlists()
    lists = result["allowlists"]
    assert set(lists) == {"telegram", "whatsapp", "slack", "teams", "signal"}
    blob = json.dumps(result)
    assert "TOKEN" not in blob and "SECRET" not in blob
    assert isinstance(lists["telegram"], list)
    assert isinstance(lists["teams"], (list, dict))
