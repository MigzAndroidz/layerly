import Link from "next/link";
import { EmptyState, Page } from "@/components/ui";

export default function NotFound() {
  return (
    <Page title="Page not found">
      <EmptyState
        title="This link doesn’t lead to a shelf."
        description="Open your wardrobe to see your collection."
        action={<Link className="button" href="/wardrobe">Open Wardrobe</Link>}
      />
    </Page>
  );
}
