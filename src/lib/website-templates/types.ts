/* Black Whole ready-made website templates — generated. Edit template-gen/generate.py, not this file. */
export type WebsiteLayout = "hero-center" | "hero-split" | "dashboard" | "editorial" | "cards" | "fullscreen";
export type WebsiteCategory = "saas" | "agency" | "portfolio" | "ecommerce" | "restaurant" | "fitness" | "realestate" | "education" | "events" | "blog" | "startup" | "personal" | "nonprofit";

export interface WebsitePalette { bg: string; accent: string; accent2: string; dark: boolean }
export interface WebsiteTemplate {
  id: string; name: string; category: WebsiteCategory; tagline: string;
  prompt: string; palette: WebsitePalette; layout: WebsiteLayout;
}
