/**
 * The MCP call log: every tool call an app makes, with its arguments, its reply
 * and how long it took, listed on the MCP page. Every hackr.sh app keeps the
 * same log in the same shape, from a copy of this file; this copy stores it in
 * Convex, and the Worker shows it at /admin/mcp.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";

/** How many characters of the arguments and the reply to keep. */
const KEEP = 4000;

/** How long to keep calls. Older ones are dropped as new ones arrive. */
const RETAIN_DAYS = 30;

/** How many calls a page of the log holds. */
export const PAGE = 50;

/** A logged call, as `/api/mcp/calls` returns it. */
export interface McpCall {
  id: number;
  created_at: string;
  client_id: string;
  client: string;
  tool: string;
  arguments: string;
  ok: boolean;
  result: string;
  duration_ms: number;
}

export type NewMcpCall = Omit<McpCall, "id">;

interface CallRequest {
  params: { name: string; arguments?: Record<string, unknown> };
}

interface CallExtra {
  authInfo?: { clientId?: string };
}

type CallHandler = (request: CallRequest, extra: CallExtra) => unknown;

interface Reply {
  isError?: boolean;
  content?: { type: string; text?: string }[];
}

const cut = (text: string) =>
  text.length > KEEP ? `${text.slice(0, KEEP)}…` : text;

function replyText(reply: Reply): string {
  const parts = reply.content ?? [];
  return parts
    .map((part) => (part.type === "text" ? part.text : `[${part.type}]`))
    .join("\n");
}

/**
 * Record every tool call `server` answers, including unknown tools and invalid
 * arguments. Call it before registering tools, so it wraps the tools/call
 * handler the SDK installs. A failure to record never fails the call.
 */
export function logCalls(
  server: McpServer,
  clientName: (clientId: string | undefined) => string,
  record: (call: NewMcpCall) => void | Promise<void>,
): void {
  const inner = server.server;
  const install = inner.setRequestHandler.bind(inner) as unknown as (
    schema: unknown,
    handler: CallHandler,
  ) => void;

  const wrapped = (schema: unknown, handler: CallHandler) => {
    if (schema !== CallToolRequestSchema) return install(schema, handler);
    return install(schema, async (request, extra) => {
      const createdAt = new Date().toISOString();
      const started = Date.now();
      let reply: Reply | undefined;
      let failure: unknown;
      try {
        reply = (await handler(request, extra)) as Reply;
        return reply;
      } catch (error) {
        failure = error;
        throw error;
      } finally {
        const clientId = extra.authInfo?.clientId;
        const result = reply ? replyText(reply) : String(failure);
        try {
          await record({
            created_at: createdAt,
            client_id: clientId ?? "",
            client: clientName(clientId),
            tool: request.params.name,
            arguments: cut(JSON.stringify(request.params.arguments ?? {})),
            ok: Boolean(reply) && !reply?.isError,
            result: cut(result),
            duration_ms: Date.now() - started,
          });
        } catch (error) {
          console.error("Couldn't log an MCP call:", error);
        }
      }
    });
  };
  inner.setRequestHandler =
    wrapped as unknown as typeof inner.setRequestHandler;
}

export const save = internalMutation({
  args: {
    createdAt: v.number(),
    clientId: v.string(),
    client: v.string(),
    tool: v.string(),
    arguments: v.string(),
    ok: v.boolean(),
    result: v.string(),
    durationMs: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, call) => {
    await ctx.db.insert("mcpCalls", call);
    // A few at a time, so a save stays small however long the log sat idle.
    const expired = await ctx.db
      .query("mcpCalls")
      .withIndex("by_createdAt", (q) =>
        q.lt("createdAt", Date.now() - RETAIN_DAYS * 86_400_000),
      )
      .take(20);
    for (const row of expired) await ctx.db.delete("mcpCalls", row._id);
    return null;
  },
});

export const list = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: (ctx, { paginationOpts }) =>
    ctx.db
      .query("mcpCalls")
      .withIndex("by_createdAt")
      .order("desc")
      .paginate(paginationOpts),
});

/** A stored call in the shape every app's log uses. */
export function toMcpCall(
  row: Doc<"mcpCalls">,
): Omit<McpCall, "id"> & { id: string } {
  return {
    id: row._id,
    created_at: new Date(row.createdAt).toISOString(),
    client_id: row.clientId,
    client: row.client,
    tool: row.tool,
    arguments: row.arguments,
    ok: row.ok,
    result: row.result,
    duration_ms: row.durationMs,
  };
}

/** A stored call from the shape `logCalls` records. */
export function fromMcpCall(call: NewMcpCall) {
  return {
    createdAt: Date.parse(call.created_at),
    clientId: call.client_id,
    client: call.client,
    tool: call.tool,
    arguments: call.arguments,
    ok: call.ok,
    result: call.result,
    durationMs: call.duration_ms,
  };
}
