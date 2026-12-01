interface PageStateProps {
  error?: Error | null;
  empty?: string;
}

export function PageState({ error, empty }: PageStateProps) {
  if (error) {
    return (
      <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-5 text-sm" role="alert">
        <p className="font-medium text-red-200">Couldn’t load this view</p>
        <p className="mt-1 text-muted">{error.message}</p>
      </div>
    );
  }

  if (empty) return <p className="py-16 text-center text-sm text-muted">{empty}</p>;

  return (
    <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label="Loading">
      {Array.from({ length: 10 }, (_, index) => (
        <div key={index} className="animate-pulse">
          <div className="aspect-square rounded-lg bg-raised" />
          <div className="mt-3 h-4 w-4/5 rounded bg-raised" />
          <div className="mt-2 h-3 w-3/5 rounded bg-raised" />
        </div>
      ))}
    </div>
  );
}
