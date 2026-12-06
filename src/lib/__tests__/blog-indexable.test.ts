import { describe, expect, it } from "vitest";
import { BLOG_POSTS, INDEXABLE_BLOG_POSTS, MIN_INDEXABLE_WORDS, getAdjacent, isIndexablePost, postWordCount } from "@/lib/blog-posts";

describe("thin articles stay out of search and ads", () => {
  it("only lists articles with enough words", () => {
    for (const p of INDEXABLE_BLOG_POSTS) expect(postWordCount(p)).toBeGreaterThanOrEqual(MIN_INDEXABLE_WORDS);
  });
  it("excludes short articles", () => {
    const thin = BLOG_POSTS.filter((p) => postWordCount(p) < MIN_INDEXABLE_WORDS);
    for (const p of thin) expect(isIndexablePost(p)).toBe(false);
  });
  it("next/previous links never point at a thin article", () => {
    for (const p of BLOG_POSTS) {
      const { prev, next } = getAdjacent(p.slug);
      for (const a of [prev, next]) if (a) expect(isIndexablePost(a)).toBe(true);
    }
  });
});
