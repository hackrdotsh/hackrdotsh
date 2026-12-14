import { getPostMetaList } from "~/lib/blog";
import { postsCacheControl } from "./cache";

/** Every post's title, description and date, newest first, for the iOS app. */
export function GET() {
  const posts = getPostMetaList().map(({ slug, title, description, day }) => ({
    slug,
    title,
    description,
    date: day,
  }));
  return Response.json(
    { posts },
    { headers: { "Cache-Control": postsCacheControl } },
  );
}
