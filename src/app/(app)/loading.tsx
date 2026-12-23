import { SkeletonCard, SkeletonTable } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="animate-fade-in space-y-6">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200/60" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <SkeletonTable rows={5} cols={4} />
    </div>
  );
}
