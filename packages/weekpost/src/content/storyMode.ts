import type { WeekpostConfig } from "../config/schema.ts";
import type { Post } from "./post.ts";

// How a Story is published: the post's own `story.publish`, else the `stories.publish` default of the config.
export function storyMode(post: Extract<Post, { type: "story" }>, config: Pick<WeekpostConfig, "stories">): "auto" | "manual" {
  return post.story.publish ?? config.stories.publish;
}

// How a manual Story with a fallback reads in the package, the caption and the preview. At the fallback time, a Story not yet
// resolved is posted by the publisher, with no caption and no link sticker.
export const manualStoryNote = (time: string, minutes: number): string =>
  `post it by hand with the link sticker and run weekpost resolve by ${fallbackTime(time, minutes)}; if not, weekpost posts it then with no caption and no link sticker`;

// Local time (HH:MM) of a manual Story's fallback (when weekpost posts it if it is not resolved): the post time plus the fallback delay.
// Past midnight it is the next day, and the text says so (the queue holds the absolute instant).
export function fallbackTime(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const raw = h * 60 + m + minutes;
  const total = ((raw % 1440) + 1440) % 1440;
  const hhmm = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  return raw >= 1440 ? `${hhmm} (next day)` : hhmm;
}
