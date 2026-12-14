import { getAllSlugs, getPostBySlug } from "~/lib/blog";
import { postBlocks } from "~/lib/post-blocks";
import { postsCacheControl } from "../cache";

/** A post as blocks the iOS app draws natively. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (!getAllSlugs().includes(slug)) {
    return Response.json({ error: "Post not found" }, { status: 404 });
  }
  const { meta, content } = getPostBySlug(slug);
  return Response.json(
    {
      slug,
      title: meta.title,
      description: meta.description,
      date: meta.day,
      blocks: postBlocks(content),
    },
    { headers: { "Cache-Control": postsCacheControl } },
  );
}
