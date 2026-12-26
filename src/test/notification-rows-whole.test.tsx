import { QueryClient, QueryClientProvider, useQueries } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { DeHubNotification } from '@/lib/api/dehub/notifications';

const asked = vi.hoisted(() => [] as string[]);
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        in: async (_column: string, ids: string[]) => {
          asked.push(`${table}:${ids.join(',')}`);
          return { data: ids.map(id => ({ id, wallet_address: '0xA', content: 'hi', title: 't' })), error: null };
        },
      }),
    }),
  },
}));

import { requestCardQueries } from '@/lib/notification-request';

const row = (type: string, extra: object) => ({ id: type, type, ...extra }) as unknown as DeHubNotification;
const rows = [
  row('like', {}),
  row('feature_request_comment', { _customCommentId: 'c1' }),
  row('feature_request_reply', { _customCommentId: 'c2' }),
  row('feature_request_new', { _customReferenceId: 'r1' }),
  row('feature_request_like', { _customReferenceId: 'r2' }),
];

beforeEach(() => { asked.length = 0; });

it('asks once for every card the first rows show, and only for those', async () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useQueries({
    queries: requestCardQueries(rows, '0xme'),
    combine: results => results.some(r => r.isLoading),
  }), { wrapper });
  expect(result.current).toBe(true);
  await waitFor(() => expect(result.current).toBe(false));
  expect(asked).toContain('feature_request_comments:c1,c2');
  expect(asked).toContain('feature_requests:r1');
  expect(asked.some(line => line.includes('r2'))).toBe(false);
  // The cards read the same answers.
  expect(client.getQueryData(['notification-request-comment', 'c1', '0xme'])).toMatchObject({ id: 'c1', content: 'hi' });
});
