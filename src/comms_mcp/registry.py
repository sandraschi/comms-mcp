"""MCP registry - single FastMCP instance for the server."""

from fastmcp import FastMCP
from fastmcp.server.providers import SkillsDirectoryProvider

from .config import bundle_root

mcp = FastMCP("comms-mcp")
mcp.add_provider(SkillsDirectoryProvider(roots=[bundle_root() / "skills"]))
