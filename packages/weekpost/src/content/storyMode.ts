import type { WeekpostConfig } from "../config/schema.ts";
import type { Post } from "./post.ts";

// How a Story is published: the post's own `story.publish`, else the `stories.publish` default of the config.
export function storyMode(post: Extract<Post, { type: "story" }>, config: Pick<WeekpostConfig, "stories">): "auto" | "manual" {
  return post.story.publish ?? config.stories.publish;
}

// How an auto Story reads in the package, the preview and the manifest.
export const AUTO_STORY_NOTE =
  "weekpost posts this image at its scheduled time, with no caption and no link sticker (the image shows your CTA instead); nothing to do by hand";
// The note under an auto Story's text in the manifest caption box: the text is in the image, not in a caption.
export const AUTO_STORY_CAPTION_NOTE =
  "[auto Story: this text is in the image only; weekpost posts the image at its scheduled time, with no caption and no link sticker.]";

// How a manual Story with a fallback reads in the package, the caption and the preview. Nothing publishes at the fallback time yet.
export const manualStoryNote = (time: string, minutes: number): string =>
  `post it by hand with the link sticker; weekpost does not post it for you yet (fallback time ${fallbackTime(time, minutes)} is recorded only)`;

// Local time (HH:MM) recorded as the fallback time of a manual Story (nothing publishes then yet): the post time plus the fallback delay.
// Past midnight it is the next day, and the text says so (the queue holds the absolute instant).
export function fallbackTime(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const raw = h * 60 + m + minutes;
  const total = ((raw % 1440) + 1440) % 1440;
  const hhmm = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  return raw >= 1440 ? `${hhmm} (next day)` : hhmm;
}
