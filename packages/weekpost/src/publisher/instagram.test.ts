import { describe, expect, it } from "vitest";
import { GraphError, InstagramGraph } from "./instagram.ts";

const TOKEN = "tok-0123456789-abcdefghijklmnop";

function harness() {
  const urls: string[] = [];
  const fetchFn = (async (url: string) => {
    urls.push(String(url));
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/insights")) return new Response(JSON.stringify({ data: [{ name: "reach", values: [{ value: 3 }], total_value: { value: 3 } }] }));
    return new Response(JSON.stringify({ id: "1", status_code: "FINISHED", permalink: "https://i.test/p/1", user_id: "9", username: "u", followers_count: 4 }));
  }) as unknown as typeof fetch;
  return { urls, fetchFn };
}

async function exercise(g: InstagramGraph) {
  await g.createImage("90", TOKEN, { imageUrl: "https://m/a.jpg", caption: "c" });
  await g.createCarouselItem("90", TOKEN, "https://m/a.jpg");
  await g.createCarousel("90", TOKEN, { children: ["1", "2"], caption: "c" });
  await g.createReel("90", TOKEN, { videoUrl: "https://m/a.mp4", caption: "c" });
  await g.createStory("90", TOKEN, { imageUrl: "https://m/s.jpg" });
  await g.status("cont", TOKEN);
  await g.publish("90", TOKEN, "cont");
  await g.permalink("med", TOKEN);
  await g.mediaInsights("med", TOKEN, ["reach"]);
  await g.accountInsights("90", TOKEN, { metrics: ["reach"], sinceSeconds: 1, untilSeconds: 2 });
  await g.followersCount("90", TOKEN);
  await g.me(TOKEN);
  await g.publishingLimit("90", TOKEN);
}

const PATHS = [
  "/v26.0/90/media", "/v26.0/90/media", "/v26.0/90/media", "/v26.0/90/media", "/v26.0/90/media", "/v26.0/cont", "/v26.0/90/media_publish",
  "/v26.0/med", "/v26.0/med/insights", "/v26.0/90/insights", "/v26.0/90", "/v26.0/me", "/v26.0/90/content_publishing_limit",
];

describe("assignedAccounts (Unified login)", () => {
  it("reads every page on graph.facebook.com by the after cursor, with the token only in the header", async () => {
    const calls: { url: string; auth: string | null }[] = [];
    const pages = [
      { data: [{ id: "1", username: "a" }, { id: 2, username: "b" }], paging: { cursors: { after: "c1" }, next: `https://graph.facebook.com/next?access_token=${TOKEN}` } },
      { data: [{ id: "3", username: "c" }, { username: "no-id" }], paging: { cursors: { after: "c2" } } },
    ];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), auth: new Headers(init?.headers).get("authorization") });
      return new Response(JSON.stringify(pages[calls.length - 1]));
    }) as unknown as typeof fetch;
    const accounts = await new InstagramGraph(fetchFn, "v26.0", "unified").assignedAccounts(TOKEN);
    expect(accounts).toEqual([{ id: "1", username: "a" }, { id: "2", username: "b" }, { id: "3", username: "c" }]);
    expect(calls.map((c) => c.url)).toEqual([
      "https://graph.facebook.com/v26.0/me/assigned_instagram_accounts?fields=id%2Cusername",
      "https://graph.facebook.com/v26.0/me/assigned_instagram_accounts?fields=id%2Cusername&after=c1",
    ]);
    expect(calls.every((c) => c.auth === `Bearer ${TOKEN}` && !c.url.includes(TOKEN))).toBe(true);
  });

  it("stops at maxPages and rejects a response without data", async () => {
    let n = 0;
    const loop = (async () => (n++, new Response(JSON.stringify({ data: [], paging: { cursors: { after: `c${n}` }, next: "x" } })))) as unknown as typeof fetch;
    await new InstagramGraph(loop, "v26.0", "unified").assignedAccounts(TOKEN, 3);
    expect(n).toBe(3);
    const bad = (async () => new Response("{}")) as unknown as typeof fetch;
    await expect(new InstagramGraph(bad, "v26.0", "unified").assignedAccounts(TOKEN)).rejects.toBeInstanceOf(GraphError);
  });
});

describe("InstagramGraph host by login mode", () => {
  it("uses graph.instagram.com by default and for the instagram mode, with the same paths", async () => {
    const a = harness();
    await exercise(new InstagramGraph(a.fetchFn));
    const b = harness();
    await exercise(new InstagramGraph(b.fetchFn, undefined, "instagram"));
    for (const h of [a, b]) {
      expect(h.urls.map((u) => new URL(u).host)).toEqual(Array(PATHS.length).fill("graph.instagram.com"));
      expect(h.urls.map((u) => new URL(u).pathname)).toEqual(PATHS);
    }
  });

  it("uses graph.facebook.com for the unified mode, with the same paths and version", async () => {
    const h = harness();
    await exercise(new InstagramGraph(h.fetchFn, undefined, "unified"));
    expect(h.urls.map((u) => new URL(u).host)).toEqual(Array(PATHS.length).fill("graph.facebook.com"));
    expect(h.urls.map((u) => new URL(u).pathname)).toEqual(PATHS);
  });

  it("honors a custom version in both modes", async () => {
    const h = harness();
    await new InstagramGraph(h.fetchFn, "v99.0", "unified").status("c", TOKEN);
    await new InstagramGraph(h.fetchFn, "v99.0", "instagram").status("c", TOKEN);
    expect(h.urls.map((u) => new URL(u).origin + new URL(u).pathname)).toEqual(["https://graph.facebook.com/v99.0/c", "https://graph.instagram.com/v99.0/c"]);
  });

  it("keeps the token in the Authorization header, never in the URL", async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      seen.push({ url: String(url), auth: new Headers(init?.headers).get("authorization") });
      return new Response(JSON.stringify({ id: "1" }));
    }) as unknown as typeof fetch;
    await new InstagramGraph(fetchFn, undefined, "unified").createImage("90", TOKEN, { imageUrl: "https://m/a.jpg", caption: "c" });
    expect(seen[0]!.auth).toBe(`Bearer ${TOKEN}`);
    expect(seen[0]!.url).not.toContain(TOKEN);
  });

  it("creates a Story container with media_type STORIES, the image and no caption, on both hosts", async () => {
    for (const [login, host] of [["instagram", "graph.instagram.com"], ["unified", "graph.facebook.com"]] as const) {
      const seen: { url: string; method?: string; auth: string | null; body: Record<string, string> }[] = [];
      const fetchFn = (async (url: string, init?: RequestInit) => {
        seen.push({ url: String(url), method: init?.method, auth: new Headers(init?.headers).get("authorization"), body: Object.fromEntries(new URLSearchParams(String(init?.body ?? ""))) });
        return new Response(JSON.stringify({ id: "story-cont" }));
      }) as unknown as typeof fetch;
      expect(await new InstagramGraph(fetchFn, undefined, login).createStory("90", TOKEN, { imageUrl: "https://m/s.jpg" })).toBe("story-cont");
      expect(seen).toHaveLength(1);
      expect(seen[0]!.method).toBe("POST");
      expect(seen[0]!.url).toBe(`https://${host}/v26.0/90/media`);
      expect(seen[0]!.body).toEqual({ media_type: "STORIES", image_url: "https://m/s.jpg" });
      expect(seen[0]!.auth).toBe(`Bearer ${TOKEN}`);
      expect(seen[0]!.url).not.toContain(TOKEN);
    }
  });

  it("refreshes only on the instagram host and never calls Meta in the unified mode", async () => {
    const h = harness();
    await expect(new InstagramGraph(h.fetchFn, undefined, "unified").refresh(TOKEN)).rejects.toBeInstanceOf(GraphError);
    expect(h.urls).toEqual([]);
    const refreshing = (async (url: string) => (h.urls.push(String(url)), new Response(JSON.stringify({ access_token: "n".repeat(30), expires_in: 5000000 })))) as unknown as typeof fetch;
    await new InstagramGraph(refreshing).refresh(TOKEN);
    expect(new URL(h.urls[0]!).origin + new URL(h.urls[0]!).pathname).toBe("https://graph.instagram.com/refresh_access_token");
  });
});

describe("AI disclosure (is_ai_generated)", () => {
  function bodies() {
    const seen: Record<string, string>[] = [];
    const fetchFn = (async (_url: string, init?: RequestInit) => {
      seen.push(Object.fromEntries(new URLSearchParams(String(init?.body ?? ""))));
      return new Response(JSON.stringify({ id: "cont" }));
    }) as unknown as typeof fetch;
    return { seen, g: new InstagramGraph(fetchFn) };
  }

  it("sends is_ai_generated=true on an image, a carousel parent, a Reel and a Story when asked", async () => {
    const { seen, g } = bodies();
    await g.createImage("90", TOKEN, { imageUrl: "https://m/a.jpg", caption: "c", aiGenerated: true });
    await g.createCarousel("90", TOKEN, { children: ["1", "2"], caption: "c", aiGenerated: true });
    await g.createReel("90", TOKEN, { videoUrl: "https://m/a.mp4", caption: "c", aiGenerated: true });
    await g.createStory("90", TOKEN, { imageUrl: "https://m/s.jpg", aiGenerated: true });
    expect(seen.map((b) => b.is_ai_generated)).toEqual(["true", "true", "true", "true"]);
    expect(seen[1]).toEqual({ media_type: "CAROUSEL", children: "1,2", caption: "c", is_ai_generated: "true" });
    expect(seen[2]).toMatchObject({ media_type: "REELS", video_url: "https://m/a.mp4", is_ai_generated: "true" });
    expect(seen[3]).toEqual({ media_type: "STORIES", image_url: "https://m/s.jpg", is_ai_generated: "true" });
  });

  it("leaves the parameter out when not asked or false, and never puts it on a carousel child", async () => {
    const { seen, g } = bodies();
    await g.createImage("90", TOKEN, { imageUrl: "https://m/a.jpg", caption: "c" });
    await g.createCarousel("90", TOKEN, { children: ["1"], caption: "c", aiGenerated: false });
    await g.createReel("90", TOKEN, { videoUrl: "https://m/a.mp4", caption: "c", aiGenerated: false });
    await g.createStory("90", TOKEN, { imageUrl: "https://m/s.jpg" });
    await g.createCarouselItem("90", TOKEN, "https://m/a.jpg");
    expect(seen.every((b) => !("is_ai_generated" in b))).toBe(true);
    expect(seen[4]).toEqual({ image_url: "https://m/a.jpg", is_carousel_item: "true" });
  });
});
