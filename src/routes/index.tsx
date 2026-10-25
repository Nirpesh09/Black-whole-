import { createFileRoute } from "@tanstack/react-router";
import { PixelHero } from "@/components/home/PixelHero";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return <PixelHero />;
}
