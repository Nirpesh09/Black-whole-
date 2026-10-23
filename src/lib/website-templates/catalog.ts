/* Black Whole ready-made website templates — generated. Edit template-gen/generate.py, not this file. */
import { TEMPLATES_SAAS } from "./templates-saas";
import { TEMPLATES_AGENCY } from "./templates-agency";
import { TEMPLATES_PORTFOLIO } from "./templates-portfolio";
import { TEMPLATES_ECOMMERCE } from "./templates-ecommerce";
import { TEMPLATES_RESTAURANT } from "./templates-restaurant";
import { TEMPLATES_FITNESS } from "./templates-fitness";
import { TEMPLATES_REALESTATE } from "./templates-realestate";
import { TEMPLATES_EDUCATION } from "./templates-education";
import { TEMPLATES_EVENTS } from "./templates-events";
import { TEMPLATES_BLOG } from "./templates-blog";
import { TEMPLATES_STARTUP } from "./templates-startup";
import { TEMPLATES_PERSONAL } from "./templates-personal";
import { TEMPLATES_NONPROFIT } from "./templates-nonprofit";
import { TEMPLATES_AUTH } from "./templates-auth";

export type { WebsiteTemplate, WebsitePalette, WebsiteLayout, WebsiteCategory } from "./types";

export const WEBSITE_CATEGORIES: { id: import("./types").WebsiteCategory; name: string; count: number }[] = [
  { id: "saas", name: "SaaS", count: 23 },
  { id: "agency", name: "Agencies", count: 16 },
  { id: "portfolio", name: "Portfolios", count: 22 },
  { id: "ecommerce", name: "E-commerce", count: 18 },
  { id: "restaurant", name: "Restaurants", count: 14 },
  { id: "fitness", name: "Fitness", count: 14 },
  { id: "realestate", name: "Real Estate", count: 14 },
  { id: "education", name: "Education", count: 16 },
  { id: "events", name: "Events", count: 12 },
  { id: "blog", name: "Blogs", count: 14 },
  { id: "startup", name: "Startups", count: 18 },
  { id: "personal", name: "Personal", count: 12 },
  { id: "nonprofit", name: "Nonprofits", count: 12 },
];

export const WEBSITE_TEMPLATES: import("./types").WebsiteTemplate[] = [
  ...TEMPLATES_SAAS,
  ...TEMPLATES_AUTH,
  ...TEMPLATES_AGENCY,
  ...TEMPLATES_PORTFOLIO,
  ...TEMPLATES_ECOMMERCE,
  ...TEMPLATES_RESTAURANT,
  ...TEMPLATES_FITNESS,
  ...TEMPLATES_REALESTATE,
  ...TEMPLATES_EDUCATION,
  ...TEMPLATES_EVENTS,
  ...TEMPLATES_BLOG,
  ...TEMPLATES_STARTUP,
  ...TEMPLATES_PERSONAL,
  ...TEMPLATES_NONPROFIT,
];

export const WEBSITE_COUNT = 205;
