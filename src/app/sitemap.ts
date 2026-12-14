import type { MetadataRoute } from "next";
import { getPostMetaList } from "~/lib/blog";

const siteUrl = "https://hackr.sh";

const pages: { path: string; priority: number }[] = [
  { path: "", priority: 1 },
  { path: "/showcase", priority: 0.8 },
  { path: "/blog", priority: 0.8 },
  { path: "/resume", priority: 0.7 },
  { path: "/vouches", priority: 0.5 },
  { path: "/guestbook", priority: 0.4 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getPostMetaList();
  const latestPost = posts[0]?.day;

  return [
    ...pages.map(({ path, priority }) => ({
      url: `${siteUrl}${path}`,
      lastModified: path === "/blog" && latestPost ? latestPost : undefined,
      priority,
    })),
    ...posts.map((post) => ({
      url: `${siteUrl}/blog/${post.slug}`,
      lastModified: post.day,
      priority: 0.7,
    })),
  ];
}
