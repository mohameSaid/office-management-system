"use client";
import { Button, Card } from "@/components/ui";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex items-center justify-center py-20">
      <Card className="max-w-md text-center">
        <h2 className="mb-2 text-lg font-semibold text-red-700">Something went wrong</h2>
        <p className="mb-4 text-sm text-slate-500">{error.digest ?? error.message}</p>
        <Button onClick={reset} variant="secondary">Try again</Button>
      </Card>
    </div>
  );
}
