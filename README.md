# framesfield-mcp

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-imtiazrayhan-framesfield-mcp-3eb07ec4/badge.svg)](https://www.tensorblock.co/mcp/servers/github-imtiazrayhan-framesfield-mcp-3eb07ec4)

[![framesfield-mcp MCP server](https://glama.ai/mcp/servers/imtiazrayhan/framesfield-mcp/badges/score.svg)](https://glama.ai/mcp/servers/imtiazrayhan/framesfield-mcp)

Zero-dependency **Model Context Protocol (MCP) server** and **CLI** exposing FramesField's audited AI creative model specs, API pricing math, commercial license screener, and raw `SKILL.md` / ComfyUI / MCP payloads over local stdio.

- **Glama MCP Listing:** `https://glama.ai/mcp/servers/imtiazrayhan/framesfield-mcp`
- **Official MCP Registry:** `io.github.imtiazrayhan/framesfield-mcp` (`https://registry.modelcontextprotocol.io/v0/servers?search=framesfield`)
- **npm Package:** `https://www.npmjs.com/package/framesfield-mcp`
- **Public Skills & ComfyUI Library:** `https://github.com/imtiazrayhan/framesfield-library`
- **Docs & Public JSON API:** `https://framesfield.com/developers`

## Try on Glama

You can inspect `framesfield-mcp` before installing it on its [Glama MCP server listing](https://glama.ai/mcp/servers/imtiazrayhan/framesfield-mcp):

- browse all 5 exposed tools and check its quality score
- test the server online using [Glama MCP Inspector](https://glama.ai/mcp/inspector)

## Register in Your Coding Agent

### Claude Code
```bash
claude mcp add framesfield -- npx -y framesfield-mcp
```

### Codex CLI
```bash
codex mcp add framesfield -- npx -y framesfield-mcp
```

### Cursor / Claude Desktop (`.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "framesfield": {
      "command": "npx",
      "args": ["-y", "framesfield-mcp"]
    }
  }
}
```

## Test with MCP Inspector
```bash
npx @modelcontextprotocol/inspector npx -y framesfield-mcp
```

## Run Automated Stdio Suite
```bash
npm test
```

## Exposed Tools
- `search_models` — Filter audited video, image, audio, 3D, CAD & MCP models by modality, local GPU, audio, commercial safety, and unit rate.
- `compare_models` — Side-by-side verified pricing, resolution, audio, and license diff.
- `check_commercial_license` — Screen revenue caps ($500K / $1M / $10M), air-gapped NDA custody, and SaaS embedding.
- `estimate_video_budget` — Compute multi-shot video budgets with realistic take ratios and opening stills.
- `get_skill_payload` — Search and download pure raw `SKILL.md`, Subagent, MCP, and ComfyUI JSON files.

## Companion CLI
```bash
npx -y -p framesfield-mcp framesfield search "audio" --category video
npx -y -p framesfield-mcp framesfield compare kling-4 runway-gen-4-5
npx -y -p framesfield-mcp framesfield license ace-music-v1-flash --revenue 750000
npx -y -p framesfield-mcp framesfield install ffmpeg-safari-quicktime-master-skill --dir .claude/skills
```

## Production Extension Notes
This server runs locally over `stdio` and reads public read-only data from `https://framesfield.com/api/v1/*.json` (with automatic local workspace fallback via `--local`). If you later promote this server to a remote Streamable HTTP deployment, add authentication, per-IP rate limiting, and stateless horizontal scaling before exposing it publicly.

## Publishing to npm & MCP Registries
```bash
# 1. Authenticate with npm (one-time)
npm login

# 2. Verify test suite + tarball and publish public package
cd packages/framesfield-mcp
npm test
npm publish --access public
```

Once published to npm, zero-clone installation works everywhere via `npx -y framesfield-mcp` (and CLI via `npx -y -p framesfield-mcp framesfield ...`). Ready-to-submit registry manifests are included in this directory:
- **Official MCP Registry:** `server.json` (`mcp-publisher publish`)
- **Smithery:** `smithery.yaml`
- **GitHub Actions CI release:** `.github/workflows/publish-mcp.yml` (push tag `mcp-v1.0.0` or dispatch manually with `NPM_TOKEN` configured)
