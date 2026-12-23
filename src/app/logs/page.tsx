import Link from "next/link";
import { EmptyState, Page } from "@/components/ui";

export default function LogsPage() {
  return (
    <Page title="Logs">
      <EmptyState
        title="No wears yet"
        description="Your daily scents and how long they lasted will appear here."
        action={<Link href="/wardrobe" className="button">Open Wardrobe</Link>}
      />
    </Page>
  );
}
