import { createFileRoute } from "@tanstack/react-router";
import AriaApp from "@/components/aria/AriaApp";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "Aria — Your Virtual 3D Friend" },
      {
        name: "description",
        content: "Chat with Aria, a cute 3D virtual companion who speaks, gestures, and reacts in real time.",
      },
    ],
  }),
});

function Index() {
  return <AriaApp />;
}
