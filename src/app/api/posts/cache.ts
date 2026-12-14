/** Posts change only with a deploy, so they can be reused for a while and
    then refreshed in the background. */
export const postsCacheControl =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
