import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverPath = join(__dirname, 'bin/framesfield-mcp.mjs');

const proc = spawn(process.execPath, [serverPath, '--local'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env, FRAMESFIELD_LOCAL: '1' },
});

let buf = '';
const waiters = new Map();

proc.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8');
  let idx;
  while ((idx = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    const fn = waiters.get(msg.id);
    if (fn) {
      waiters.delete(msg.id);
      fn(msg);
    }
  }
});

let seq = 0;
function rpc(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), 8000);
    waiters.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

try {
  const init = await rpc('initialize', { protocolVersion: '2024-11-05', clientInfo: { name: 'test', version: '1.0' } });
  assert.equal(init.result.serverInfo.name, 'framesfield-mcp');

  const tools = await rpc('tools/list');
  assert.equal(tools.result.tools.length, 5, 'Expected 5 typed MCP tools');

  const searchRes = await rpc('tools/call', {
    name: 'search_models',
    arguments: { category: 'video', native_audio: true, commercial_safe: true, limit: 5 },
  });
  assert.equal(searchRes.result.isError, false);
  const searchData = JSON.parse(searchRes.result.content[0].text);
  assert.ok(searchData.models.length > 0, 'Expected matching audio video models');

  const cmpRes = await rpc('tools/call', {
    name: 'compare_models',
    arguments: { model_a: 'kling-4', model_b: 'runway-gen-4-5' },
  });
  const cmpData = JSON.parse(cmpRes.result.content[0].text);
  assert.equal(cmpData.modelA.id, 'kling-4');
  assert.equal(cmpData.modelB.id, 'runway-gen-4-5');

  const licBlocked = await rpc('tools/call', {
    name: 'check_commercial_license',
    arguments: { model_id: 'ace-music-v1-flash', annual_revenue_usd: 750000 },
  });
  const licData = JSON.parse(licBlocked.result.content[0].text);
  assert.equal(licData.verdict, 'BLOCKED', 'Expected $750K revenue to exceed $500K ACE Music cap');

  const budRes = await rpc('tools/call', {
    name: 'estimate_video_budget',
    arguments: { shots: 6, seconds_per_shot: 5, take_ratio: 2.2 },
  });
  const budData = JSON.parse(budRes.result.content[0].text);
  assert.equal(budData.assumptions.rawGeneratedSeconds, 66);
  assert.ok(budData.models.length > 0);

  const skillRes = await rpc('tools/call', {
    name: 'get_skill_payload',
    arguments: { query: 'ffmpeg', asset_type: 'SKILL.md' },
  });
  const skillData = JSON.parse(skillRes.result.content[0].text);
  assert.ok(skillData.skills.length > 0);

  const badRes = await rpc('tools/call', {
    name: 'compare_models',
    arguments: { model_a: 'does-not-exist-xyz', model_b: 'kling-4' },
  });
  assert.equal(badRes.result.isError, true, 'Invalid model slug should return MCP tool isError: true');

  console.log('FRAMESFIELD_MCP_TEST_OK: 8/8 stdio JSON-RPC assertions passed');
} finally {
  proc.kill('SIGTERM');
}
