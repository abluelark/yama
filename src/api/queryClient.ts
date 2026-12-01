import { QueryClient } from '@tanstack/react-query';

/** Shared with the player engine, which refreshes play history outside React. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
