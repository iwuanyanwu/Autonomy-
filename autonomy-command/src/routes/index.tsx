import { createFileRoute } from "@tanstack/react-router";
import { Game } from "@/components/Game";

const TITLE = "AUTONOMY COMMAND — Tactical Campaign Game";
const DESCRIPTION =
  "Pick a faction and command drones, subs, rovers and troops through five unique missions. Every mission has its own phases, its own map and its own final objective. Losses are permanent and support is finite.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <Game />;
}
