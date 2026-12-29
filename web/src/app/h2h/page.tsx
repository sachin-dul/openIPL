import { Suspense } from "react";
import { LoadingStrips, PageBody } from "@/components/poster";
import { H2HContent } from "./h2h-content";

export const metadata = { title: "Head to head" };

export default function H2HPage() {
  return (
    <Suspense
      fallback={
        <PageBody>
          <LoadingStrips />
        </PageBody>
      }
    >
      <H2HContent />
    </Suspense>
  );
}
