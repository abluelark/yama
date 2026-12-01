import { usePing } from '../api/queries';

/** The compact version hides its label unless there is a connection problem to report. */
export function ConnectionStatus({ compact = false }: { compact?: boolean }) {
  const { data, isPending, isError, error } = usePing();
  const label = isPending ? 'Connecting' : isError ? 'Offline' : `Connected · ${data?.type ?? 'Subsonic'}`;
  const color = isPending ? 'bg-muted' : isError ? 'bg-red-400' : 'bg-emerald-400';

  return (
    <div className="flex shrink-0 items-center gap-2 text-xs text-muted" title={isError ? error.message : label}>
      <span className={`size-1.5 rounded-full ${color}`} aria-hidden="true" />
      <span className={compact && !isError ? 'sr-only' : ''}>{label}</span>
    </div>
  );
}
