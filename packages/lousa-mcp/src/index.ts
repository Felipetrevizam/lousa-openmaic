#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { OpenMaicClient } from './client.js';
import { resolveLocalUrl } from './local-url.js';
import { createServer } from './server.js';

try {
  const client = new OpenMaicClient(resolveLocalUrl(process.env.LOUSA_URL));
  await createServer(client).connect(new StdioServerTransport());
} catch (error) {
  // stdout carries the MCP protocol, so messages for people go to stderr.
  console.error(`lousa: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
