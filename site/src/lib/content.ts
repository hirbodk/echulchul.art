// Content helpers: sorted lists, reverse relations, URLs.
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { marked } from 'marked';

export type Project = CollectionEntry<'projects'>;
export type Piece = CollectionEntry<'pieces'>;
export type Person = CollectionEntry<'people'>;
export type Tag = CollectionEntry<'collections'>;

const byOrder = <T extends { data: { order: number; title: string } }>(a: T, b: T) =>
  a.data.order - b.data.order || a.data.title.localeCompare(b.data.title);

export const getProjects = async () =>
  (await getCollection('projects', (p) => !p.data.draft)).sort(byOrder);
export const getPieces = async () =>
  (await getCollection('pieces', (p) => !p.data.draft)).sort(byOrder);
export const getPeople = async () => (await getCollection('people')).sort(byOrder);
export const getTags = async () => (await getCollection('collections')).sort(byOrder);

export const piecesOf = async (projectId: string) =>
  (await getPieces()).filter((p) => p.data.project.id === projectId);

export const projectsOfPerson = async (personId: string) =>
  (await getProjects()).filter((p) => p.data.people.some((r) => r.id === personId));
export const piecesOfPerson = async (personId: string) =>
  (await getPieces()).filter((p) => p.data.artists.some((r) => r.id === personId));
export const projectsOfTag = async (tagId: string) =>
  (await getProjects()).filter((p) => p.data.collections.some((r) => r.id === tagId));

/** Does this block list already show the page's h1? (title block, title slide, own profile) */
export const showsTitle = (blocks: { type: string; items?: unknown[]; person?: string }[], person?: string) =>
  blocks.some((b) => b.type === 'title'
    || (b.type === 'slides' && (b.items as { layout: string; title?: boolean }[]).some((s) => s.layout === 'text' && s.title))
    || (b.type === 'profile' && person !== undefined && (b.person ?? person) === person));

export const url = {
  project: (id: string) => `/works/${id}`,
  piece: (p: Piece) => `/works/${p.data.project.id}/${p.id}`,
  person: (id: string) => `/people/${id}`,
  personWorks: (id: string) => `/people/${id}/works`,
  tag: (id: string) => `/collections/${id}`,
};

export const md = (s: string) => marked.parse(s, { async: false }) as string;
export const mdInline = (s: string) => marked.parseInline(s, { async: false }) as string;

/** Resolve references to { id, title } for display. */
export async function named<C extends 'people' | 'collections' | 'projects'>(
  collection: C, refs: { id: string }[],
) {
  return Promise.all(refs.map(async (r) => {
    const e = await getEntry(collection, r.id);
    return { id: r.id, title: (e?.data as { title: string } | undefined)?.title ?? r.id };
  }));
}
