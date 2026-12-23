"use client";
import { Button, Card } from "@/components/ui";
import { AlertCircle } from "lucide-react";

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
        <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
          <AlertCircle className="h-7 w-7 text-red-500" />
        </div>
        <h2 className="mb-2 text-lg font-semibold text-slate-900">Something went wrong</h2>
        <p className="mb-5 text-sm text-slate-500">{error.digest ?? error.message}</p>
        <Button onClick={reset} variant="secondary">Try again</Button>
      </Card>
    </div>
  );
}
