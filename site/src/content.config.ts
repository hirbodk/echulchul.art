import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { blocksSchema, pageBackgroundSchema } from './lib/blocks-schema';

// `people/hiri/index.md` → id "hiri"; `collections/sound.md` → id "sound"
const id = ({ entry }: { entry: string }) =>
  entry.replace(/\/index\.mdx?$/, '').replace(/\.mdx?$/, '');

const folder = (name: string) =>
  glob({ pattern: ['*/index.md', '*.md'], base: `./src/content/${name}`, generateId: id });

const people = defineCollection({
  loader: folder('people'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      role: z.string().optional(),
      photo: image().optional(),
      /** e.g. Instagram, website, email (mailto:) */
      links: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
      order: z.number().default(0),
      // Optional own page at /people/<id>/ (canvas, text, …). Without blocks that
      // address shows the classic profile + works; /people/<id>/works/ always does.
      theme: z.enum(['dark', 'collage']).default('dark'),
      header: z.boolean().default(true),
      background: pageBackgroundSchema(image),
      blocks: blocksSchema(image),
    }),
});

// Collections are tags: a project can belong to several.
const collectionTags = defineCollection({
  loader: folder('collections'),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    order: z.number().default(0),
  }),
});

const projects = defineCollection({
  loader: folder('projects'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      year: z.number().optional(),
      summary: z.string().optional(),
      people: z.array(reference('people')).default([]),
      collections: z.array(reference('collections')).default([]),
      cover: image().optional(),
      order: z.number().default(0),
      draft: z.boolean().default(false),
      background: pageBackgroundSchema(image),
      blocks: blocksSchema(image),
    }),
});

const pieces = defineCollection({
  loader: folder('pieces'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      project: reference('projects'),
      artists: z.array(reference('people')).default([]),
      year: z.number().optional(),
      thumbnail: image().optional(),
      excerpt: z.string().optional(),
      template: z.string().optional(),
      order: z.number().default(0),
      draft: z.boolean().default(false),
      background: pageBackgroundSchema(image),
      blocks: blocksSchema(image),
    }),
});

// Standalone pages: home, about, …
const pages = defineCollection({
  loader: folder('pages'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      theme: z.enum(['dark', 'collage']).default('dark'),
      header: z.boolean().default(true),
      background: pageBackgroundSchema(image),
      blocks: blocksSchema(image),
    }),
});

export const collections = { people, collections: collectionTags, projects, pieces, pages };
