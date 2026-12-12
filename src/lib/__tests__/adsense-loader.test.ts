import { describe, expect, it } from "vitest";
import { ADSENSE_PUBLISHER_ID, adSenseLoaderHeadScripts, adSenseScriptSrc } from "@/lib/adsense";

describe("AdSense loader head script (reviewer-visible ad code)", () => {
  it("emits exactly one async loader for a monetised post", () => {
    const scripts = adSenseLoaderHeadScripts(true);
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe(adSenseScriptSrc());
    expect(scripts[0].src).toContain("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js");
    expect(scripts[0].src).toContain(`client=${ADSENSE_PUBLISHER_ID}`);
    expect(scripts[0].async).toBe(true);
    expect(scripts[0].crossOrigin).toBe("anonymous");
  });

  it("emits no loader when disabled (thin/noindexed post or non-AdSense provider)", () => {
    expect(adSenseLoaderHeadScripts(false)).toEqual([]);
  });
});
