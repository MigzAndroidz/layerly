import Link from "next/link";
import { EmptyState, Page } from "@/components/ui";

export default function LayerLabPage() {
  return (
    <Page title="Layer Lab">
      <EmptyState
        title="Start with a pair"
        description="Add two fragrances to your wardrobe to explore your first layer."
        action={<Link href="/wardrobe" className="button">Open Wardrobe</Link>}
      />
    </Page>
  );
}
