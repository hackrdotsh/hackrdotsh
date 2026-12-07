import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { cdnAdapter } from "@vinext/cloudflare/cache/cdn-adapter";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import { imagesOptimizer } from "@vinext/cloudflare/images/images-optimizer";
import vinext from "vinext";
import { defineConfig, type Plugin } from "vite";

// Loads a blog post as a string of its source. `?raw` would also register the
// bare .mdx file as a module, and saving a post then makes the RSC plugin
// compile it as MDX, which fails because the posts are plain Markdown.
const blogPosts: Plugin = {
  name: "blog-posts",
  enforce: "pre",
  transform: {
    filter: { id: /\.mdx\?post$/ },
    handler(source) {
      return {
        code: `export default ${JSON.stringify(source)};`,
        map: null,
      };
    },
  },
};

export default defineConfig({
  plugins: [
    tailwindcss(),
    blogPosts,
    // vinext auto-injects @mdx-js/rollup with plugins from next.config
    vinext({
      cache: { data: kvDataAdapter(), cdn: cdnAdapter() },
      images: { optimizer: imagesOptimizer() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
