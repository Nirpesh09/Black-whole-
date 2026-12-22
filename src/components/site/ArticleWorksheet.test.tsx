// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { ArticleWorksheet } from "./ArticleWorksheet";
import { getPost, isIndexablePost } from "../../lib/blog-posts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("public article worksheets", () => {
  it("renders both target worksheets without browser-only work during SSR", () => {
    const copy = renderToString(<ArticleWorksheet slug="landing-page-copy-that-converts" />);
    const release = renderToString(<ArticleWorksheet slug="maintaining-your-ai-built-website" />);
    expect(copy).toContain("Build your landing-page copy draft");
    expect(release).toContain("Website release checklist");
    expect(copy).toContain("required fields still empty");
    expect(release).toContain("Not ready");
    expect(renderToString(<ArticleWorksheet slug="other" />)).toBe("");
    for (const slug of ["landing-page-copy-that-converts", "maintaining-your-ai-built-website"]) {
      const article = getPost(slug);
      expect(article?.slug).toBe(slug);
      expect(article?.dateModified).toBe("2026-12-21");
      expect(article && isIndexablePost(article)).toBe(true);
    }
  });

  it("omits unverified proof, marks hypothetical examples, and exports only current entered facts", () => {
    render(<ArticleWorksheet slug="landing-page-copy-that-converts" />);
    const download = screen.getByRole("button", {
      name: "Download draft",
    }) as HTMLButtonElement;
    expect(download.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Load hypothetical example" }));
    expect(screen.getByRole("status").textContent).toContain("not a real business");
    expect(download.disabled).toBe(false);
    const draft = screen.getByRole("textbox", {
      name: "Draft and notes (plain text)",
    }) as HTMLTextAreaElement;
    expect(draft.value).toContain("HYPOTHETICAL EXAMPLE");
    expect(draft.value).toContain("Bake two loaves to take home");
    expect(draft.value).not.toContain("4.9");
    fireEvent.change(screen.getByLabelText("Proof you can verify (optional)"), {
      target: { value: "Photo dated December 1" },
    });
    expect(draft.value).not.toContain("Photo dated December 1");
    fireEvent.click(screen.getByLabelText(/I verified my proof/));
    expect(draft.value).toContain("Photo dated December 1");
    fireEvent.click(screen.getByLabelText("What is offered?"));
    expect(draft.value).toContain("1/3 checks marked passed");
    fireEvent.change(screen.getByLabelText("What do you offer?"), {
      target: { value: "Beginner bread workshop" },
    });
    expect(draft.value).toContain("Beginner bread workshop");
    expect(draft.value).toContain("0/3 checks marked passed");
    fireEvent.click(screen.getByRole("button", { name: "Clear worksheet" }));
    expect(download.disabled).toBe(true);
    expect(draft.value).not.toContain("Beginner bread workshop");
  });

  it("requires observed evidence, holds a failed release, and invalidates stale checks on plan changes", () => {
    render(<ArticleWorksheet slug="maintaining-your-ai-built-website" />);
    const record = screen.getByRole("textbox", {
      name: "Test record (plain text)",
    }) as HTMLTextAreaElement;
    for (const [label, value] of [
      ["What is changing?", "Fix the counter"],
      ["What must remain unchanged?", "Other routes"],
      ["How will you roll back?", "Previous version"],
    ])
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const selects = screen.getAllByRole("combobox");
    const evidence = screen.getAllByRole("textbox", { name: /^Evidence for/ });
    for (const select of selects) fireEvent.change(select, { target: { value: "pass" } });
    expect(record.value).toContain("Not ready");
    for (const field of evidence)
      fireEvent.change(field, {
        target: { value: "Observed expected outcome" },
      });
    expect(record.value).toContain("All checks marked passed with evidence");
    fireEvent.change(selects[2], { target: { value: "fail" } });
    expect(record.value).toContain("HOLD");
    fireEvent.change(screen.getByLabelText("What is changing?"), {
      target: { value: "Fix another interaction" },
    });
    expect(record.value).toContain("Not ready");
    expect(record.value).not.toContain("Observed expected outcome");
    expect(record.value).not.toContain("HOLD");
    expect((selects[2] as HTMLSelectElement).value).toBe("pending");
  });

  it("downloads a plain text record without sending a request", () => {
    vi.useFakeTimers();
    const create = vi.fn((_blob: Blob) => "blob:worksheet");
    const revoke = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const oldCreate = URL.createObjectURL;
    const oldRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: create,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revoke,
    });
    try {
      render(<ArticleWorksheet slug="maintaining-your-ai-built-website" />);
      fireEvent.click(screen.getByRole("button", { name: "Download test record" }));
      expect(create).toHaveBeenCalledOnce();
      expect(create.mock.calls[0]?.[0]).toBeInstanceOf(Blob);
      expect(click).toHaveBeenCalledOnce();
      vi.runAllTimers();
      expect(revoke).toHaveBeenCalledWith("blob:worksheet");
    } finally {
      vi.useRealTimers();
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        value: oldCreate,
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        value: oldRevoke,
      });
    }
  });
});
