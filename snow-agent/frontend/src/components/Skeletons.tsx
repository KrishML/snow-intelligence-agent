export function ResortCardSkeleton() {
  return (
    <div
      data-testid="resort-skeleton"
      className="flex animate-pulse flex-col gap-3 rounded-lg border border-line bg-surface p-4"
    >
      <div className="aspect-video w-full rounded bg-surface-sunken" />
      <div className="h-5 w-2/3 rounded bg-surface-sunken" />
      <div className="h-4 w-1/2 rounded bg-surface-sunken" />
      <div className="h-12 rounded bg-surface-sunken" />
    </div>
  );
}

export function ResortGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading weekly results" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, index) => (
        <ResortCardSkeleton key={index} />
      ))}
    </div>
  );
}
