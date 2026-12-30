import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { getAccountSummariesByUsernames } from '@/lib/api/dehub';
import { parseCommunityMentions } from './community-mentions';

/** Only a confirmed public request is safe to share with arbitrary handles.
 * Being able to read a private thread proves nothing about its recipients. */
export async function notifyBuildMentions(params: {
  featureRequestId: string;
  isPrivate: boolean;
  featureTitle: string | null;
  content: string;
  actorAddress: string;
  actorUsername: string | null;
  actorAvatar: string | null;
  skipAddresses?: string[];
}) {
  if (params.isPrivate || !params.featureRequestId) return;
  try {
    const handles = parseCommunityMentions(params.content).usernames.slice(0, 5);
    if (!handles.length) return;

    const skip = new Set([params.actorAddress, ...(params.skipAddresses ?? [])].map(a => a.toLowerCase()));
    const accounts = await getAccountSummariesByUsernames(handles);
    const recipients = new Set(accounts.map(account => account.address.toLowerCase()));
    for (const address of skip) recipients.delete(address);
    recipients.delete('');
    if (!recipients.size) return;

    // Visibility may have changed since the composer opened. Fail closed on
    // missing rows, older schemas and read errors.
    const request = supabase.from('feature_requests').select('id').eq('id', params.featureRequestId);
    // The deployed visibility column is newer than the generated row type.
    const { data, error } = await request.filter('is_private', 'eq', false).maybeSingle();
    if (error || !data) return;

    await withWalletHeader(
      supabase.from('custom_notifications').insert(
        [...recipients].map(address => ({
          recipient_address: address,
          actor_address: params.actorAddress,
          actor_username: params.actorUsername,
          actor_avatar: params.actorAvatar,
          type: 'feature_request_mention',
          content: params.content.slice(0, 100),
          reference_id: params.featureRequestId,
          reference_title: params.featureTitle,
        })),
      ),
      params.actorAddress,
    );
  } catch {
    // Notification failure must never turn a saved report or reply into a retry.
  }
}
