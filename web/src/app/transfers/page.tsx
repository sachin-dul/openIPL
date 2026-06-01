import { Suspense } from "react";
import { TransfersContent } from "./transfers-content";

export default function TransfersPage() {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-12 text-zinc-500 text-sm text-center">
          Loading…
        </div>
      }
    >
      <TransfersContent />
    </Suspense>
  );
}
