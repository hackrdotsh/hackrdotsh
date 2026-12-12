import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { requireOwner } from "./auth";
import { senseSiteColors } from "./siteColors";
import { assertHttpUrl } from "./urls";

const MAX_VOUCHES = 200;

export const list = query({
  args: {},
  handler: async (ctx) => {
    const vouches = await ctx.db.query("vouches").take(MAX_VOUCHES);
    return vouches.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    assertHttpUrl(args.url);

    const id = await ctx.db.insert("vouches", {
      name: args.name,
      url: args.url,
      createdAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.vouches.senseColors, { id });
    return id;
  },
});

export const update = mutation({
  args: {
    id: v.id("vouches"),
    name: v.string(),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    assertHttpUrl(args.url);
    const vouch = await ctx.db.get("vouches", args.id);
    if (!vouch) throw new Error("Vouch not found");

    await ctx.db.patch("vouches", args.id, {
      name: args.name,
      url: args.url,
    });
    if (vouch.url !== args.url) {
      await ctx.scheduler.runAfter(0, internal.vouches.senseColors, {
        id: args.id,
      });
    }
  },
});

export const remove = mutation({
  args: { id: v.id("vouches") },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    await ctx.db.delete("vouches", args.id);
  },
});

/** Senses a vouch's colours from its site. A site that can't be reached
    keeps whatever colours the vouch had. */
export const senseColors = internalAction({
  args: { id: v.id("vouches") },
  handler: async (ctx, { id }) => {
    const vouch = await ctx.runQuery(internal.vouches.get, { id });
    if (!vouch) return;
    try {
      const colors = await senseSiteColors(vouch.url);
      await ctx.runMutation(internal.vouches.setColors, {
        id,
        url: vouch.url,
        colors,
      });
    } catch (error) {
      console.warn(`Couldn't sense colours for ${vouch.url}`, error);
    }
  },
});

export const get = internalQuery({
  args: { id: v.id("vouches") },
  handler: (ctx, { id }) => ctx.db.get("vouches", id),
});

export const setColors = internalMutation({
  args: { id: v.id("vouches"), url: v.string(), colors: v.array(v.string()) },
  handler: async (ctx, { id, url, colors }) => {
    const vouch = await ctx.db.get("vouches", id);
    // The link changed while sensing; a newer run covers it.
    if (!vouch || vouch.url !== url) return;
    await ctx.db.patch("vouches", id, {
      colors: colors.length > 0 ? colors : undefined,
    });
  },
});

/** Senses colours for every vouch: `npx convex run vouches:senseAllColors`. */
export const senseAllColors = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const vouch of await ctx.db.query("vouches").take(MAX_VOUCHES)) {
      await ctx.scheduler.runAfter(0, internal.vouches.senseColors, {
        id: vouch._id,
      });
    }
  },
});
