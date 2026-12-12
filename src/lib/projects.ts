import { fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";

export type Project = Doc<"projects">;

/** Projects in display order, for server components. `featured` limits them
    to the home page's. An unreachable backend leaves the list empty rather
    than breaking the page around it. */
export async function listProjects(featured?: boolean): Promise<Project[]> {
  try {
    return await fetchQuery(
      api.projects.list,
      { featured },
      { url: process.env.NEXT_PUBLIC_CONVEX_URL },
    );
  } catch (error) {
    console.error("Couldn't load projects", error);
    return [];
  }
}
