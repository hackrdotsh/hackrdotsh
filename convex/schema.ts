import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  resumes: defineTable({
    content: v.string(),
    createdAt: v.number(),
    isFrontFacing: v.boolean(),
    jobPosting: v.optional(v.id("jobPostings")),
  })
    .index("by_isFrontFacing", ["isFrontFacing"])
    .index("by_jobPosting", ["jobPosting"]),
  coverLetters: defineTable({
    content: v.string(),
    createdAt: v.number(),
    jobPosting: v.optional(v.id("jobPostings")),
  }).index("by_jobPosting", ["jobPosting"]),
  jobPostings: defineTable({
    title: v.string(),
    description: v.string(),
    company: v.string(),
    location: v.optional(v.string()),
    createdAt: v.number(),
    postingPostedAt: v.optional(v.number()),
  }),
  projects: defineTable({
    title: v.string(),
    description: v.string(),
    href: v.optional(v.string()),
    // One or two hex colours from the project's own site.
    colors: v.array(v.string()),
    // Featured projects are also listed on the home page.
    featured: v.boolean(),
    order: v.number(),
  })
    .index("by_order", ["order"])
    .index("by_featured_and_order", ["featured", "order"]),
  vouches: defineTable({
    name: v.string(),
    url: v.string(),
    // Sensed from the vouched site; absent until sensed or when nothing
    // colourful stood out.
    colors: v.optional(v.array(v.string())),
    createdAt: v.number(),
  }),
  guestbook: defineTable({
    // Better Auth user id (from the betterAuth component, not an app table).
    userId: v.string(),
    // Denormalized at sign time - component tables can't be joined from the app.
    name: v.string(),
    image: v.optional(v.string()),
    message: v.string(),
    // True when the signer is the site owner, regardless of login method.
    isOwner: v.boolean(),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),
  // Every tool call an MCP client makes, for /admin/mcp. Kept for 30 days.
  mcpCalls: defineTable({
    createdAt: v.number(),
    clientId: v.string(),
    client: v.string(),
    tool: v.string(),
    arguments: v.string(),
    ok: v.boolean(),
    result: v.string(),
    durationMs: v.number(),
  }).index("by_createdAt", ["createdAt"]),
});
