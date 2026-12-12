import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  type MutationCtx,
  mutation,
  query,
} from "./_generated/server";
import { requireOwner } from "./auth";
import { senseSiteColors } from "./siteColors";
import { assertHttpUrl } from "./urls";

const MAX_PROJECTS = 100;
const HEX_COLOR = /^#[0-9a-f]{6}$/;

const fields = {
  title: v.string(),
  description: v.string(),
  href: v.optional(v.string()),
  colors: v.array(v.string()),
  featured: v.boolean(),
};

type Fields = Omit<Doc<"projects">, "_id" | "_creationTime" | "order">;

/** Trims and checks a project's fields. Colours end up in inline styles, so
    only plain hex values are allowed. */
function clean(input: Fields): Fields {
  const title = input.title.trim();
  if (!title) throw new ConvexError("A project needs a title.");

  const href = input.href?.trim() || undefined;
  if (href) assertHttpUrl(href);

  const colors = input.colors.map((color) => color.trim().toLowerCase());
  if (colors.length < 1 || colors.length > 2) {
    throw new ConvexError("A project has one or two colours.");
  }
  for (const color of colors) {
    if (!HEX_COLOR.test(color)) {
      throw new ConvexError(`${color} isn't a hex colour like #8758ff.`);
    }
  }

  return {
    title,
    description: input.description.trim(),
    href,
    colors,
    featured: input.featured,
  };
}

async function nextOrder(ctx: MutationCtx) {
  const last = await ctx.db
    .query("projects")
    .withIndex("by_order")
    .order("desc")
    .first();
  return (last?.order ?? 0) + 1;
}

/** Projects in display order. `featured` limits them to the home page's. */
export const list = query({
  args: { featured: v.optional(v.boolean()) },
  handler: async (ctx, { featured }) => {
    if (featured) {
      return await ctx.db
        .query("projects")
        .withIndex("by_featured_and_order", (q) => q.eq("featured", true))
        .take(MAX_PROJECTS);
    }
    return await ctx.db
      .query("projects")
      .withIndex("by_order")
      .take(MAX_PROJECTS);
  },
});

export const create = mutation({
  args: fields,
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    return await ctx.db.insert("projects", {
      ...clean(args),
      order: await nextOrder(ctx),
    });
  },
});

export const update = mutation({
  args: { id: v.id("projects"), ...fields },
  handler: async (ctx, { id, ...args }) => {
    await requireOwner(ctx);
    const project = await ctx.db.get("projects", id);
    if (!project) throw new ConvexError("Project not found.");
    // Replaced rather than patched, so clearing the link removes it.
    await ctx.db.replace("projects", id, {
      ...clean(args),
      order: project.order,
    });
  },
});

export const remove = mutation({
  args: { id: v.id("projects") },
  handler: async (ctx, { id }) => {
    await requireOwner(ctx);
    await ctx.db.delete("projects", id);
  },
});

/** Swaps a project with its neighbour above or below. */
export const move = mutation({
  args: {
    id: v.id("projects"),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  handler: async (ctx, { id, direction }) => {
    await requireOwner(ctx);
    const project = await ctx.db.get("projects", id);
    if (!project) throw new ConvexError("Project not found.");

    const neighbour = await ctx.db
      .query("projects")
      .withIndex("by_order", (q) =>
        direction === "up"
          ? q.lt("order", project.order)
          : q.gt("order", project.order),
      )
      .order(direction === "up" ? "desc" : "asc")
      .first();
    if (!neighbour) return;

    await ctx.db.patch("projects", id, { order: neighbour.order });
    await ctx.db.patch("projects", neighbour._id, { order: project.order });
  },
});

/** The one or two primary colours of the site at `url`, for the project
    form to fill in. Empty when nothing colourful stands out. */
export const senseColors = action({
  args: { url: v.string() },
  handler: async (ctx, { url }): Promise<string[]> => {
    await requireOwner(ctx);
    assertHttpUrl(url);
    try {
      return await senseSiteColors(url);
    } catch {
      throw new ConvexError("Couldn't reach that site.");
    }
  },
});

/** The projects the site listed before they moved to the database. Only
    runs on an empty table: `npx convex run projects:seed`. */
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await ctx.db.query("projects").first()) return;

    const projects: Fields[] = [
      {
        title: "co.codes",
        href: "https://co.codes",
        description: "Git hosting for humans and the agents they ride with.",
        colors: ["#8758ff"],
        featured: true,
      },
      {
        title: "stoa.gg",
        href: "https://stoa.gg",
        description:
          "A private communications platform like Discord and Slack.",
        colors: ["#a3a85c", "#e8d5b3"],
        featured: false,
      },
      {
        title: "thenix.guide",
        href: "https://thenix.guide",
        description:
          "A guide to Nix and NixOS. (really just a propaganda piece).",
        colors: ["#4f46e5"],
        featured: true,
      },
      {
        title: "hackr.sh",
        href: "https://hackr.sh",
        description: "My personal portfolio site.",
        colors: ["#00c28c"],
        featured: false,
      },
      {
        title: "itsasecret.dev",
        href: "https://itsasecret.dev",
        description:
          "A platform for managing secrets and environment variables with your team.",
        colors: ["#f5581e"],
        featured: true,
      },
      {
        title: "rocky.systems",
        href: "https://rocky.systems",
        description:
          "A group of friends who get together on Sundays to hack on code.",
        colors: ["#f5f2ea"],
        featured: true,
      },
      {
        title: "peep.codes",
        href: "https://peep.codes",
        description: "A build-your-own PR reviewer for your workflows.",
        colors: ["#ffc72e", "#e37a33"],
        featured: false,
      },
      {
        title: "gojo",
        href: "https://gojo.rocks/",
        description: "jj version control with a slick terminal UI.",
        colors: ["#ff75b7", "#c792ea"],
        featured: false,
      },
      {
        title: "farabi.study",
        href: "https://farabi.study/",
        description:
          "A modern logic education platform — a successor to Carnap with richer tooling.",
        colors: ["#2dd4bf"],
        featured: false,
      },
    ];

    for (const [index, project] of projects.entries()) {
      await ctx.db.insert("projects", { ...project, order: index + 1 });
    }
  },
});
