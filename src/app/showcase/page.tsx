import { DitherHover } from "@hackr/design/dither-hover";
import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "~/components/page-header";
import { generatePageMetadata } from "~/lib/metadata";
import { listProjects } from "~/lib/projects";
import { rowColorStyle } from "~/lib/row-color";

export const metadata: Metadata = generatePageMetadata({
  title: "Showcase",
  description:
    "A collection of projects I've built - from communications platforms to developer tools.",
  path: "/showcase",
});

export default async function Showcase() {
  const projects = await listProjects();

  return (
    <main id="main-content" tabIndex={-1}>
      <div className="mx-auto max-w-5xl px-5 pt-36 pb-24 sm:px-8 sm:pt-44">
        <PageHeader
          eyebrow="showcase"
          title="Selected work"
          description="A collection of projects I've built — from communications platforms to developer tools."
        />

        <div className="mt-16 sm:mt-20">
          {projects.map((project, i) => (
            <a
              key={project._id}
              href={project.href}
              target={project.href ? "_blank" : undefined}
              rel={project.href ? "noopener noreferrer" : undefined}
              className="row-hover group relative block border-t hairline py-8 sm:py-10"
              style={rowColorStyle(project.colors)}
            >
              <DitherHover colors={project.colors} />
              <div className="relative flex items-baseline gap-5 sm:gap-8">
                <span className="font-mono text-xs text-muted-foreground/60">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h2 className="glitch-hover font-sans text-2xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-[var(--row-color,var(--accent))] sm:text-4xl">
                    {project.title}
                    <ArrowUpRight className="mb-0.5 ml-2.5 inline-block size-5 text-muted-foreground/50 transition-all duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-[var(--row-color,var(--accent))] sm:ml-3.5 sm:size-7" />
                  </h2>
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                    {project.description}
                  </p>
                </div>
              </div>
            </a>
          ))}
          <div className="border-t hairline" />
        </div>
      </div>
    </main>
  );
}
