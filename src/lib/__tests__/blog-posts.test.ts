import { describe, expect, it } from "vitest";
import { BLOG_POSTS } from "../blog-posts";

describe("published article copy", () => {
  for (const post of BLOG_POSTS) {
    it(`avoids repeated filler in ${post.slug}`, () => {
      const paragraphs = [...post.intro, ...post.sections.flatMap((section) => section.paragraphs)];
      const counts = new Map<string, number>();

      for (const paragraph of paragraphs) {
        const sentences = paragraph.split(/(?<=[.!?])\s+/);
        for (const sentence of new Set(sentences)) {
          if (sentence.split(/\s+/).length < 5) continue;
          counts.set(sentence, (counts.get(sentence) ?? 0) + 1);
        }
      }

      const repeated = [...counts].filter(([, count]) => count >= 4);
      expect(repeated).toEqual([]);
    });
  }
});
