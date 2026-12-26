"""GET /api/v1/request-log and the frozen-app folders."""

import httpx
import pytest

from comms_mcp import config
from comms_mcp.server import app


@pytest.mark.asyncio
async def test_request_log_keeps_method_path_status_only():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        before = (await client.get("/api/v1/request-log")).json()["count"]
        await client.get("/health")
        await client.get("/api/capabilities?token=not-for-the-log")
        log = (await client.get("/api/v1/request-log")).json()
    assert log["count"] == before + 1
    assert log["requests"][-1] == {"method": "GET", "path": "/api/capabilities", "status": 200}


def test_frozen_app_keeps_user_data_out_of_the_temp_folder(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "_FROZEN", True)
    monkeypatch.setattr(config.sys, "_MEIPASS", str(tmp_path / "_MEI1"), raising=False)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local"))
    assert config.data_root() == tmp_path / "local" / "com.sandraschi.comms-mcp"
    assert config.bundle_root() == tmp_path / "_MEI1"
