"use client";

import { Button } from "@hackr/design/ui/button";
import { Input } from "@hackr/design/ui/input";
import { Switch } from "@hackr/design/ui/switch";
import { Textarea } from "@hackr/design/ui/textarea";
import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import { Pipette, Plus, X } from "lucide-react";
import { useState } from "react";
import { Field } from "~/components/admin/ui";
import { api } from "../../../../convex/_generated/api";

export interface ProjectFields {
  title: string;
  href?: string;
  description: string;
  colors: string[];
  featured: boolean;
}

const EMPTY: ProjectFields = {
  title: "",
  href: "",
  description: "",
  colors: ["#00c28c"],
  featured: false,
};

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color.trim());

const errorMessage = (caught: unknown, fallback: string) =>
  caught instanceof ConvexError ? String(caught.data) : fallback;

/** Adds or edits a project. `onSubmit` saves it; a failure is shown under the
    form and leaves the fields as they were. */
export function ProjectForm({
  initial = EMPTY,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: ProjectFields;
  submitLabel: string;
  onSubmit: (fields: ProjectFields) => Promise<void>;
  onCancel?: () => void;
}) {
  const [fields, setFields] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sensing, setSensing] = useState(false);
  const senseColors = useAction(api.projects.senseColors);

  const set = (patch: Partial<ProjectFields>) =>
    setFields((current) => ({ ...current, ...patch }));

  const setColor = (index: number, color: string) =>
    set({ colors: fields.colors.map((c, i) => (i === index ? color : c)) });

  const valid = fields.title.trim() !== "" && fields.colors.every(isHex);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      await onSubmit(fields);
      if (!onCancel) setFields(EMPTY);
    } catch (caught) {
      setError(errorMessage(caught, "Couldn't save the project. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const sense = async () => {
    const href = fields.href?.trim();
    if (!href) return;
    setSensing(true);
    setError(null);
    try {
      const colors = await senseColors({ url: href });
      if (colors.length > 0) set({ colors });
      else setError("Nothing colourful stood out on that site.");
    } catch (caught) {
      setError(errorMessage(caught, "Couldn't sense colours. Try again."));
    } finally {
      setSensing(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Title">
        <Input
          value={fields.title}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label="Link">
        <Input
          placeholder="https://example.com"
          value={fields.href ?? ""}
          onChange={(e) => set({ href: e.target.value })}
        />
      </Field>
      <Field label="Description">
        <Textarea
          rows={2}
          value={fields.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="pixel-11 mb-2 text-muted-foreground uppercase">
          Colours
        </legend>
        {fields.colors.map((color, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: at most two colours, edited in place
          <div key={index} className="flex items-center gap-2">
            <input
              type="color"
              aria-label={`Colour ${index + 1}`}
              value={isHex(color) ? color : "#000000"}
              onChange={(e) => setColor(index, e.target.value)}
              className="size-9 shrink-0 cursor-pointer border-0 bg-transparent p-0 [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
            />
            <Input
              aria-label={`Colour ${index + 1} hex`}
              aria-invalid={!isHex(color) || undefined}
              value={color}
              onChange={(e) => setColor(index, e.target.value)}
              className="font-mono"
            />
            {index > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove this colour"
                onClick={() => set({ colors: fields.colors.slice(0, 1) })}
              >
                <X />
              </Button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!fields.href?.trim()}
            loading={sensing}
            onClick={sense}
          >
            <Pipette />
            Sense from link
          </Button>
          {fields.colors.length < 2 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                set({ colors: [...fields.colors, fields.colors[0]] })
              }
            >
              <Plus />
              Add a second colour
            </Button>
          )}
        </div>
      </fieldset>

      {/* biome-ignore lint/a11y/noLabelWithoutControl: the switch renders the control */}
      <label className="flex items-center gap-3 text-sm">
        <Switch
          checked={fields.featured}
          onCheckedChange={(featured) => set({ featured })}
        />
        Show on the home page
      </label>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex gap-4 pt-1 pr-2 pb-2">
        <Button type="submit" disabled={!valid} loading={saving}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
