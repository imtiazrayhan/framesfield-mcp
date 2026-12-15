#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { executeTool } from '../src/tools.mjs';

const PKG_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
).version;

const args = process.argv.slice(2);
const cmd = args[0];

function readFlag(name, fallback = null) {
  const idx = args.indexOf(name);
  if (idx === -1) return fallback;
  return args[idx + 1] ?? fallback;
}

function hasFlag(name) {
  return args.includes(name);
}

function printHelp() {
  console.log(`FramesField CLI (v${PKG_VERSION}) — Audited AI Creative Model Specs, Licensing & Raw Skills

Usage:
  framesfield mcp                                  Start stdio MCP server
  framesfield search [query] [--category video|image|audio|design] [--audio] [--open] [--local]
  framesfield compare <model-a> <model-b>          Side-by-side verified pricing & license diff
  framesfield license <model-id> [--revenue 250000] [--offline] [--saas]
  framesfield install <skill-slug> [--dir .claude/skills]   Download raw SKILL.md / ComfyUI / MCP file
`);
}

if (!cmd || cmd === '-h' || cmd === '--help') {
  printHelp();
  process.exit(0);
}

if (cmd === 'mcp') {
  await import('./framesfield-mcp.mjs');
} else if (cmd === 'search') {
  const query = args[1] && !args[1].startsWith('--') ? args[1] : undefined;
  const res = await executeTool('search_models', {
    query,
    category: readFlag('--category') || undefined,
    native_audio: hasFlag('--audio') ? true : undefined,
    permissive_open: hasFlag('--open') ? true : undefined,
    commercial_safe: hasFlag('--commercial') ? true : undefined,
    limit: Number(readFlag('--limit', '10')),
  });
  console.log(`Matches: ${res.totalMatches} (showing ${res.returned})\n`);
  for (const m of res.models) {
    console.log(`- ${m.name} (${m.id}) — ${m.displayPrice} | ${m.maxResolution} | ${m.license}`);
    console.log(`  ${m.url}`);
  }
} else if (cmd === 'compare') {
  const a = args[1];
  const b = args[2];
  if (!a || !b) {
    console.error('Usage: framesfield compare <model-a> <model-b>');
    process.exit(1);
  }
  const res = await executeTool('compare_models', { model_a: a, model_b: b });
  console.log(`${res.modelA.name} vs ${res.modelB.name}`);
  console.log(`Compare Lab: ${res.compareLabUrl}\n`);
  console.log(`Rate:       ${res.modelA.displayPrice}  |  ${res.modelB.displayPrice}`);
  console.log(`Resolution: ${res.modelA.maxResolution}  |  ${res.modelB.maxResolution}`);
  console.log(`Audio:      ${res.modelA.nativeAudio ? 'Yes' : 'No'}  |  ${res.modelB.nativeAudio ? 'Yes' : 'No'}`);
  console.log(`License:    ${res.modelA.license}  |  ${res.modelB.license}`);
} else if (cmd === 'license') {
  const id = args[1];
  if (!id) {
    console.error('Usage: framesfield license <model-id> [--revenue 250000] [--offline] [--saas]');
    process.exit(1);
  }
  const res = await executeTool('check_commercial_license', {
    model_id: id,
    annual_revenue_usd: Number(readFlag('--revenue', '250000')),
    require_nda_offline: hasFlag('--offline'),
    require_saas_embedding: hasFlag('--saas'),
  });
  console.log(`${res.modelName}: ${res.verdict}`);
  console.log(`License: ${res.license}`);
  for (const r of res.reasons) console.log(`- ${r}`);
} else if (cmd === 'install') {
  const slug = args[1];
  if (!slug) {
    console.error('Usage: framesfield install <skill-slug> [--dir .claude/skills]');
    process.exit(1);
  }
  const dir = resolve(process.cwd(), readFlag('--dir', '.claude/skills'));
  const res = await executeTool('get_skill_payload', { slug });
  mkdirSync(dir, { recursive: true });
  const target = join(dir, res.filename || `${slug}.md`);
  writeFileSync(target, res.payload, 'utf8');
  console.log(`Installed ${res.name} (${res.assetType}) -> ${target}`);
} else {
  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}
