#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { getSpecsCatalog } from '../src/data.mjs';
import { executeTool, TOOL_DEFINITIONS } from '../src/tools.mjs';

const PKG_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
).version;

const SERVER_INFO = {
  name: 'framesfield-mcp',
  version: PKG_VERSION,
};

const RESOURCES = [
  {
    uri: 'framesfield://api/v1/specs.json',
    name: 'FramesField Audited AI Model Specs',
    description: 'Complete JSON catalog of audited AI video, image, audio, 3D, CAD & MCP models.',
    mimeType: 'application/json',
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleRequest(req) {
  const { id, method, params = {} } = req;

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return;
  }

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params.protocolVersion || '2024-11-05',
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false },
          },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOL_DEFINITIONS } });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params.name;
      const toolArgs = params.arguments || {};
      const output = await executeTool(toolName, toolArgs);
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
          isError: false,
        },
      });
      return;
    }

    if (method === 'resources/list') {
      send({ jsonrpc: '2.0', id, result: { resources: RESOURCES } });
      return;
    }

    if (method === 'resources/read') {
      if (params.uri !== 'framesfield://api/v1/specs.json') {
        throw new Error(`Unknown resource URI: ${params.uri}`);
      }
      const catalog = await getSpecsCatalog();
      send({
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri: params.uri,
              mimeType: 'application/json',
              text: JSON.stringify(catalog),
            },
          ],
        },
      });
      return;
    }

    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (method === 'tools/call' && id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Error: ${err.message}` }],
          isError: true,
        },
      });
      return;
    }
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err.message || 'Internal error' },
      });
    }
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    send({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: `Parse error: ${err.message}` },
    });
    return;
  }
  void handleRequest(parsed);
});
