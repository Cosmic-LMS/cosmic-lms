// Shared by Shot, Clip, Flow and Tour. All texts live in src/data/media.json,
// so an English page and its Russian twin use the same component tags.
import data from '../data/media.json';

export type Lang = 'en' | 'ru';
export type ClipName = keyof typeof data.clips;
export type ShotName = keyof typeof data.shots;
export type FlowName = keyof typeof data.flows;

export const { ui, clips, shots, flows } = data;

const images = import.meta.glob<ImageMetadata>('../assets/media/**/*.webp', {
  eager: true,
  import: 'default',
});
const videos = import.meta.glob<string>('../assets/media/**/*.{webm,mp4}', {
  eager: true,
  import: 'default',
  query: '?url',
});

function pick<T>(from: Record<string, T>, file: string): T {
  const found = from[`../assets/media/${file}`];
  if (!found) throw new Error(`No media file: src/assets/media/${file}`);
  return found;
}

export const image = (lang: Lang, name: string) => pick(images, `${lang}/${name}.webp`);
export const video = (lang: Lang, name: string, type: 'webm' | 'mp4') =>
  pick(videos, `${lang}/${name}.${type}`);

export const langOf = (locale: string | undefined): Lang => (locale === 'ru' ? 'ru' : 'en');

/** `**bold**` is the only markup used in the captions. */
export function rich(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
