/**
 * Your saved post drafts: a copy in this browser (instant, works signed out)
 * and the post_drafts rows that follow the account to other devices. The
 * composer and the Drafts tab on your own profile both read them from here.
 *
 * post_drafts RLS only ever returns the rows of the wallet in the
 * x-wallet-address header, so nobody else's drafts can come back.
 */
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { normalizeCategoryList } from '@/lib/category-names';
import type { Draft } from '../components/DraftsSheet';

// Storage key for drafts
export const DRAFTS_STORAGE_KEY = 'post_drafts';

// Load drafts from localStorage (sync fallback for initial render)
export const loadDraftsLocal = (key: string | null): Draft[] => {
  try {
    const stored = key ? localStorage.getItem(key) : null;
    if (stored) {
      const drafts = JSON.parse(stored);
      return drafts.map((d: any) => ({ ...d, createdAt: new Date(d.createdAt) }));
    }
  } catch (e) {
    console.error('Failed to load drafts:', e);
  }
  return [];
};

// Save drafts to localStorage (backup)
export const saveDraftsLocal = (key: string | null, drafts: Draft[]): boolean => {
  if (!key) return false;
  try {
    localStorage.setItem(key, JSON.stringify(drafts));
    return true;
  } catch (e) {
    console.error('Failed to save drafts:', e);
    return false;
  }
};

// Load drafts from Supabase
export const loadDraftsFromDb = async (walletAddress: string): Promise<Draft[]> => {
  try {
    // post_drafts RLS keys ENTIRELY off the x-wallet-address header — without
    // withWalletHeader the policy compares against NULL, SELECT returns zero
    // rows, and every write is refused. This sync was silently dead. The
    // address is lowercased to match what mobile writes.
    const { data, error } = await withWalletHeader(
      supabase
        .from('post_drafts')
        .select('*')
        .eq('wallet_address', walletAddress.toLowerCase())
        .order('created_at', { ascending: false })
        .limit(10),
      walletAddress,
    );
    if (error) throw error;
    if (data && data.length > 0) {
      return data.map((d: any) => ({
        id: d.id,
        text: d.text || '',
        createdAt: new Date(d.created_at),
        hasImage: d.has_image || false,
        hasVideo: d.has_video || false,
        hasAudio: (d.metadata as any)?.hasAudio || false,
        articleBody: (d.metadata as any)?.articleBody || undefined,
        articleTitle: (d.metadata as any)?.articleTitle || (d.metadata as any)?.titleText || undefined,
        articleImageData: (d.metadata as any)?.articleImageData || undefined,
        socialImageData: (d.metadata as any)?.socialImageData || undefined,
        // Mobile writes its settings under metadata.monetization/categories and
        // has no payload; those drafts restore as text, which is what they were
        // before this key existed.
        payload: (d.metadata as any)?.payload || undefined,
      }));
    }
  } catch (e) {
    console.error('Failed to load drafts from DB:', e);
  }
  return [];
};

// Save a single draft to Supabase
export const saveDraftToDb = async (walletAddress: string, draft: Draft): Promise<string | null> => {
  try {
    const { data, error } = await withWalletHeader(
      supabase
        .from('post_drafts')
        .insert({
          wallet_address: walletAddress.toLowerCase(),
          text: draft.text,
          has_image: draft.hasImage,
          has_video: draft.hasVideo,
          // selected_category is a real column mobile reads — a category-only
          // web draft opened on a phone came back with no category at all.
          selected_category: draft.payload?.selectedCategory || '',
          metadata: {
            hasAudio: draft.hasAudio,
            articleBody: draft.articleBody,
            articleTitle: draft.articleTitle,
            articleImageData: draft.articleImageData,
            socialImageData: draft.socialImageData,
            payload: draft.payload,
            // Read by mobile, which has no notion of `payload`.
            titleText: draft.payload?.titleText || '',
            categories: normalizeCategoryList(draft.payload?.selectedCategory ? [draft.payload.selectedCategory] : []),
            source: 'web',
            // The column is jsonb; the generated Json type won't take an
            // interface with optional keys without this.
          } as unknown as Json,
        })
        .select('id')
        .single(),
      walletAddress,
    );
    if (error) throw error;
    return data?.id || null;
  } catch (e) {
    console.error('Failed to save draft to DB:', e);
    return null;
  }
};

// Delete a draft from Supabase
export const deleteDraftFromDb = async (id: string, walletAddress: string) => {
  try {
    await withWalletHeader(
      supabase.from('post_drafts').delete().eq('id', id),
      walletAddress,
    );
  } catch (e) {
    console.error('Failed to delete draft from DB:', e);
  }
};
