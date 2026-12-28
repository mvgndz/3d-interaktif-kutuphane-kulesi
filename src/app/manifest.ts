import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name, short_name: SITE.name, description: SITE.description, lang: "tr", start_url: "/", display: "standalone",
    background_color: "#fbf6ec", theme_color: "#fbf6ec", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
