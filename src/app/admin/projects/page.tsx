"use client";

import { ConfirmDialog } from "@hackr/design/confirm-dialog";
import { DitherHover } from "@hackr/design/dither-hover";
import { Button } from "@hackr/design/ui/button";
import { Tag } from "@hackr/design/ui/tag";
import { useMutation, useQuery } from "convex/react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  AdminPageHeader,
  AdminSection,
  AdminShell,
} from "~/components/admin/ui";
import { api } from "../../../../convex/_generated/api";
import type { Doc, Id } from "../../../../convex/_generated/dataModel";
import { ProjectForm } from "./project-form";

type Project = Doc<"projects">;

export default function AdminProjectsPage() {
  const projects = useQuery(api.projects.list, {});
  const create = useMutation(api.projects.create);
  const update = useMutation(api.projects.update);
  const move = useMutation(api.projects.move);
  const remove = useMutation(api.projects.remove);

  const [editingId, setEditingId] = useState<Id<"projects"> | null>(null);
  const [removing, setRemoving] = useState<Project | null>(null);

  return (
    <AdminShell>
      <AdminPageHeader title="Projects" />

      <div className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <AdminSection title="Add a project">
          <ProjectForm
            submitLabel="Add project"
            onSubmit={async (fields) => {
              await create(fields);
            }}
          />
        </AdminSection>

        <div className="min-w-0">
          {projects === undefined && (
            <p className="text-sm text-muted-foreground">Loading…</p>
          )}

          {projects && projects.length === 0 && (
            <p className="bg-surface-1 px-6 py-14 text-center text-sm text-muted-foreground">
              No projects yet.
            </p>
          )}

          {projects && projects.length > 0 && (
            <ul className="rows">
              {projects.map((project, index) =>
                editingId === project._id ? (
                  <li key={project._id} className="row">
                    <ProjectForm
                      initial={{
                        title: project.title,
                        href: project.href,
                        description: project.description,
                        colors: project.colors,
                        featured: project.featured,
                      }}
                      submitLabel="Save"
                      onCancel={() => setEditingId(null)}
                      onSubmit={async (fields) => {
                        await update({ id: project._id, ...fields });
                        setEditingId(null);
                      }}
                    />
                  </li>
                ) : (
                  <li key={project._id} className="row overflow-hidden">
                    <DitherHover colors={project.colors} />
                    <div className="relative flex items-center gap-4">
                      <div className="flex shrink-0 gap-1.5">
                        {project.colors.map((color) => (
                          <span
                            key={color}
                            className="legend-swatch"
                            style={{ "--block": color } as React.CSSProperties}
                          />
                        ))}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-3">
                          <span className="truncate font-medium text-foreground">
                            {project.title}
                          </span>
                          {project.featured && <Tag>Home</Tag>}
                        </p>
                        {project.description && (
                          <p className="truncate text-sm text-muted-foreground">
                            {project.description}
                          </p>
                        )}
                        {project.href && (
                          <a
                            href={project.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="pixel-11 block truncate text-faint hover:text-foreground"
                          >
                            {project.href}
                          </a>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Move ${project.title} up`}
                          disabled={index === 0}
                          onClick={() =>
                            move({ id: project._id, direction: "up" })
                          }
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Move ${project.title} down`}
                          disabled={index === projects.length - 1}
                          onClick={() =>
                            move({ id: project._id, direction: "down" })
                          }
                        >
                          <ArrowDown />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${project.title}`}
                          onClick={() => setEditingId(project._id)}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${project.title}`}
                          onClick={() => setRemoving(project)}
                        >
                          <Trash2 className="text-danger" />
                        </Button>
                      </div>
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={`Remove ${removing?.title ?? "project"}?`}
        description="It disappears from the home page, the showcase and the footer. This can't be undone."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (removing) await remove({ id: removing._id });
        }}
      />
    </AdminShell>
  );
}
