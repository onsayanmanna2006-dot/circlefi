import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

const ROUTES = ["/", "/circles", "/demo", "/create", "/me"];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((path) => ({ url: `${SITE_URL}${path}`, changeFrequency: path === "/" ? "weekly" : "daily", priority: path === "/" ? 1 : 0.7 }));
}
