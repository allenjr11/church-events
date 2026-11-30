import { CalendarX2 } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";

export default function EventNotFound() {
  return (
    <EmptyState
      icon={<CalendarX2 className="size-5" />}
      title="Event not found"
      description="It may have been deleted, or it belongs to a different church."
      action={
        <Button asChild>
          <Link href="/events">Back to events</Link>
        </Button>
      }
    />
  );
}
