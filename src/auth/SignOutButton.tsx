import { queryClient } from '../api/queryClient';
import { Icon } from '../components/Icon';
import { player } from '../player/controller';
import { clearSession, useAuthStore } from './session';

/** Hidden when the account comes from the server's configuration. */
export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const user = useAuthStore((state) => state.session?.user);
  const managed = useAuthStore((state) => state.managed);
  if (managed || !user) return null;

  const signOut = () => {
    player.clearQueue();
    clearSession();
    queryClient.clear();
  };

  return (
    <button
      type="button"
      onClick={signOut}
      className={`flex items-center gap-2 text-xs text-muted transition hover:text-ink ${compact ? 'rounded-full p-2' : 'mt-3 max-w-full'}`}
      aria-label={`Sign out ${user}`}
      title={`Signed in as ${user}`}
    >
      <Icon name="signOut" className="size-4 shrink-0" />
      {!compact && <span className="truncate">Sign out {user}</span>}
    </button>
  );
}
