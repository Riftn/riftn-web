import { useTranslation as _useCopy } from 'react-i18next';
import { CharCount } from '@/components/ui/CharCount';
import { StitchPolicyPostSelect } from '@/components/app/settings/StitchPolicySetting';
import { useDraftState } from '@/hooks/use-draft-state';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Edit Post Modal
 * ===============
 * Drawer for editing post title, description, and categories.
 * Only visible to the post creator (minter).
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { PostTextContextMenu, postStyleShortcut } from '@/features/post/components/PostTextContextMenu';
import { postTextRuns, togglePostTextStyle, type PostTextStyle } from '@/lib/post-text-format';
import { renderTextWithLinks } from '@/components/app/TranslatableText';
import { Loader2, ShoppingBag } from "lucide-react";
import Pencil from "@/components/ui/cut-icons/edit";
import Upload from "@/components/ui/cut-icons/upload";

import X from "@/components/ui/cut-icons/close";

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { editPost, replaceVideoFile, getPostQuota } from '@/lib/api/dehub';
import { BASE_POST_TEXT_CHARS, postTextLimit } from '@/lib/post-text-limit';
import { ARTICLE_BODY_MIN, ARTICLE_IMAGE_MAX, ARTICLE_SUMMARY_MAX, articleImages, articleTextLength } from '@/lib/article';
import type { ContentRating, ShopLink } from '@/lib/api/dehub/types';
import { ShopSheetLazy, type ShopBoardDraft } from '@/features/post/components/ShopSheetLazy';
import { useStreamProducts, useStreamProductActions } from '@/hooks/use-stream-shopping';
import { useShopLinkAllowance } from '@/hooks/use-shop-links';
import { usePostDiscussionSettings, useSetCommonGround } from '@/hooks/use-post-discussion-settings';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { EditPostImages } from './EditPostImages';
import { EditPostCover } from './EditPostCover';
import { useEditMention } from './useEditMention';
import { EditPostSheet } from './EditPostSheet';
import { usePhonePill } from '@/components/app/page-kit/PageKit';
import { useTranslation } from 'react-i18next';
import { normalizeCategoryName } from '@/lib/category-names';
import { CONTENT_WARNING_MAX } from '@/components/app/cards/ContentWarningGate';
import type { PostVisibility, QuotePolicy, ReplyPolicy } from '@/lib/api/dehub/types';
import { CC_LICENSE_NAMES, POST_LICENSES, parsePostLicense, type PostLicense } from '@/lib/post-license';
import { PostAllowReactions } from '@/components/app/remix/AllowReactionsSwitch';

export interface EditPostResult {
  name: string;
  description: string;
  articleBody?: string;
  categories: string[];
  commentsDisabled: boolean;
  contentRating: ContentRating;
  forKids: boolean;
  shopLinks: ShopLink[];
  shopListingCount: number;
  spoilerText: string;
  /** Set when the edit opened a followers-only or mentioned-only post up to everyone. */
  visibility?: PostVisibility;
  /** Set when the edit changed the license. */
  license?: PostLicense;
}

interface EditPostModalProps {
  /** Who may see the post; absent means everyone. Only a narrower one shows a row. */
  currentVisibility?: PostVisibility | null;
  /** The post's content warning, if it has one. */
  currentSpoilerText?: string;
  /** Who may quote the post; absent means anyone. */
  currentQuotePolicy?: QuotePolicy;
  /** Who may reply; absent means anyone. */
  currentReplyPolicy?: ReplyPolicy;
  /** The post's license id; absent means all rights reserved. */
  currentLicense?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tokenId: number | string;
  currentTitle?: string;
  currentDescription?: string;
  currentArticleBody?: string;
  currentCategories?: string[];
  currentCommentsDisabled?: boolean;
  currentContentRating?: ContentRating;
  /** Whether this post is published for children — see models/Token. */
  currentForKids?: boolean;
  /** The Shop board already on the post. Empty means the toggle is off. */
  currentShopLinks?: ShopLink[];
  /** The post has a video file to swap. False for text and image posts, which have none. */
  canReplaceVideo?: boolean;
  onSuccess?: (edited: EditPostResult) => void;
}

export function EditPostModal({
  open,
  onOpenChange,
  tokenId,
  currentTitle = '',
  currentDescription = '',
  currentArticleBody,
  currentCategories = [],
  currentCommentsDisabled = false,
  currentContentRating,
  currentForKids,
  currentShopLinks,
  currentSpoilerText = '',
  currentQuotePolicy = 'public',
  currentReplyPolicy = 'public',
  currentLicense,
  currentVisibility,
  canReplaceVideo = false,
  onSuccess,
}: EditPostModalProps) {
  const { t: _copy } = _useCopy();
  // Only the Kids Mode rows below go through t() — the rest of this modal is
  // still hardcoded English and wiring it is its own change, but a new string
  // should not add to that pile.
  const { t } = useTranslation();
  // Phones (and the phone layout up to lg) edit on a full page; desktop keeps the drawer.
  const phonePage = usePhonePill();
  const [name, setName] = useDraftState(`post:edit:${tokenId}` + ":name", currentTitle);
  const [description, setDescription] = useDraftState(`post:edit:${tokenId}` + ":description", currentDescription);
  const [articleBody, setArticleBody] = useDraftState(`post:edit:${tokenId}` + ":articleBody", currentArticleBody ?? '');
  const [spoilerText, setSpoilerText] = useState(currentSpoilerText);
  const [quotePolicy, setQuotePolicy] = useState<QuotePolicy>(currentQuotePolicy);
  const [replyPolicy, setReplyPolicy] = useState<ReplyPolicy>(currentReplyPolicy);
  const startLicense = parsePostLicense(currentLicense);
  const [license, setLicense] = useState<PostLicense>(startLicense);
  // Who can see it, changeable after posting: Everyone, Followers only, or
  // Only me (hides it without deleting it). Mentioned-only stays a choice for
  // new posts, so it is only listed for a post that already has it.
  const startVisibility: PostVisibility = currentVisibility === 'followers' || currentVisibility === 'direct' || currentVisibility === 'self' ? currentVisibility : 'public';
  const [visibility, setVisibility] = useState<PostVisibility>(startVisibility);
  // Text cap scales with the badge tier; only read once the modal opens,
  // because every feed card mounts this component.
  const [tierTextMax, setTierTextMax] = useState(BASE_POST_TEXT_CHARS);
  useEffect(() => {
    if (!open || currentArticleBody !== undefined) return;
    let cancelled = false;
    getPostQuota().then(q => { if (!cancelled) setTierTextMax(postTextLimit(q)); });
    return () => { cancelled = true; };
  }, [open, currentArticleBody]);
  const descriptionMax = currentArticleBody !== undefined ? ARTICLE_SUMMARY_MAX : tierTextMax;
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const titleMention = useEditMention(titleRef, setName, open);
  const descriptionMention = useEditMention(descriptionRef, setDescription, open);
  const formatDescription = (style: PostTextStyle) => {
    const field = descriptionRef.current;
    if (!field) return;
    const next = togglePostTextStyle(description, { start: field.selectionStart, end: field.selectionEnd }, style, descriptionMax);
    if (!next) return;
    setDescription(next.text);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(next.selection.start, next.selection.end);
    });
  };
  const [categoryInput, setCategoryInput] = useSurfaceDraft("components/app/modals/EditPostModal.tsx:categoryInput", '', tokenId);
  const [categories, setCategories] = useDraftState<string[]>(`post:edit:${tokenId}` + ":categories", currentCategories);
  const [commentsDisabled, setCommentsDisabled] = useState(currentCommentsDisabled);
  const [isMature, setIsMature] = useState(currentContentRating === 'mature');
  const [isForKids, setIsForKids] = useState(currentForKids === true);
  const [shopLinks, setShopLinks] = useDraftState<ShopLink[]>(`post:edit:${tokenId}` + ":shopLinks", currentShopLinks ?? []);
  const [shopSheetOpen, setShopSheetOpen] = useState(false);
  const shopAllowance = useShopLinkAllowance();
  /**
   * Common Ground mode lives in Supabase, not on the token, so it is read and
   * written beside the post edit rather than through it. Only fetched while
   * the modal is open — every feed card mounts this component. The row is
   * validated against the editor's own wallet: whoever opened this modal is
   * the minter, so that is the address the setting belongs to.
   */
  const { walletAddress } = useAuth();
  const discussion = usePostDiscussionSettings(tokenId, walletAddress, open);
  const setCommonGroundMutation = useSetCommonGround(tokenId);
  const [commonGround, setCommonGround] = useState<boolean | null>(null);
  const commonGroundOn = commonGround ?? discussion.commonGround;
  /**
   * The post exists here, so its listings are read and written directly rather
   * than deferred the way the composer has to defer them. Only fetched while
   * the modal is open — this component is mounted by every feed card.
   */
  const { products: attachedListings } = useStreamProducts(String(tokenId), open);
  const { attach, detach } = useStreamProductActions(String(tokenId));
  const attachedIds = useMemo(() => attachedListings.map(p => p.listing_id), [attachedListings]);
  const [shopListingIds, setShopListingIds] = useState<string[] | null>(null);
  // Null until the attached rows land, so an opening modal cannot momentarily
  // read as "the creator deselected everything" and detach a live rail.
  const pickedListingIds = shopListingIds ?? attachedIds;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [isReplacing, setIsReplacing] = useState(false);
  const [replaceProgress, setReplaceProgress] = useState(0);

  const handleReplaceVideo = async (file: File) => {
    setIsReplacing(true);
    setReplaceProgress(0);
    try {
      await replaceVideoFile(tokenId, file, { onProgress: setReplaceProgress });
      toast.success(_copy("copy.1971808ff075", { defaultValue: "New file uploaded. It will swap in once it finishes processing" }));
    } catch (error) {
      const message = error instanceof Error ? error.message : _copy("copy.209f88a9f342", { defaultValue: "Could not replace that file" });
      toast.error(message);
    } finally {
      setIsReplacing(false);
      setReplaceProgress(0);
    }
  };

  const editingTokenRef = useRef<string | null>(null);
  // Image replacement refreshes the post cache. Keep unsaved text edits while
  // that happens; initialize the draft only when opening a post.
  useEffect(() => {
    if (!open) { editingTokenRef.current = null; return; }
    if (editingTokenRef.current !== String(tokenId)) {
      editingTokenRef.current = String(tokenId);
      // Open on the saved post, not a leftover draft from an earlier session.
      setName(currentTitle);
      setDescription(currentDescription);
      setArticleBody(currentArticleBody ?? '');
      setCategories.initialize(currentCategories);
      setCommentsDisabled(currentCommentsDisabled);
      setIsMature(currentContentRating === 'mature');
      setIsForKids(currentForKids === true);
      setCategoryInput.initialize('');
      setCommonGround(null);
    }
  }, [open, tokenId, currentTitle, currentDescription, currentArticleBody, currentCategories, currentCommentsDisabled, currentContentRating, currentForKids, setCategoryInput, setArticleBody, setCategories, setDescription, setName]);

  const handleAddCategory = () => {
    const trimmed = normalizeCategoryName(categoryInput);
    if (trimmed && !categories.some(c => c.toLowerCase() === trimmed.toLowerCase()) && categories.length < 5) {
      setCategories(prev => [...prev, trimmed]);
      setCategoryInput.complete(categoryInput, '');
    }
  };

  const handleRemoveCategory = (cat: string) => {
    setCategories(prev => prev.filter(c => c !== cat));
  };

  const handleSubmit = async () => {
    const params: Record<string, unknown> = {};
    if (name.trim() !== currentTitle) params.name = name.trim();
    if (description.trim() !== currentDescription) params.description = description.trim();
    if (currentArticleBody !== undefined && articleBody.trim() !== currentArticleBody) params.articleBody = articleBody.trim();
    if (JSON.stringify(categories) !== JSON.stringify(currentCategories)) params.category = categories;
    if (commentsDisabled !== currentCommentsDisabled) params.commentsDisabled = commentsDisabled;
    if (spoilerText.trim() !== currentSpoilerText.trim()) params.spoilerText = spoilerText.trim();
    if (quotePolicy !== currentQuotePolicy) params.quotePolicy = quotePolicy;
    if (replyPolicy !== currentReplyPolicy) params.replyPolicy = replyPolicy;
    const licenseChanged = license !== startLicense;
    if (licenseChanged) params.license = license;
    const audienceChanged = visibility !== startVisibility && visibility !== 'direct';
    if (audienceChanged) params.visibility = visibility;
    const nextRating: ContentRating = isMature ? 'mature' : 'safe';
    // The API stores nothing for a safe post, so an unrated one arrives as
    // undefined — compare against the rating it means rather than the field.
    if (nextRating !== (currentContentRating ?? 'safe')) params.contentRating = nextRating;
    // Unlike the rating, this one is sent as a plain boolean in both directions:
    // taking the mark OFF is a real edit, and the server records who did it.
    if (isForKids !== (currentForKids === true)) params.forKids = isForKids;
    // Sent whole, including `[]` — that is the only way to clear a board, and
    // the server treats an empty array as exactly that.
    if (JSON.stringify(shopLinks) !== JSON.stringify(currentShopLinks ?? [])) {
      params.shopLinks = shopLinks;
    }

    // Listings are Supabase rows written by the stream-products function, not
    // fields on the post — so they are reconciled separately, and only the
    // count goes on the token for the cards to read.
    const toAttach = pickedListingIds.filter(id => !attachedIds.includes(id));
    const toDetach = attachedIds.filter(id => !pickedListingIds.includes(id));
    if (toAttach.length || toDetach.length) {
      params.shopListingCount = pickedListingIds.length;
    }

    // Not a field on the post — a Supabase row of its own, saved alongside.
    const commonGroundChanged = commonGround !== null && commonGround !== discussion.commonGround;

    const confirmation = t("common.changesConfirmed", { defaultValue: "Changes confirmed" });
    // File, cover and image replacements save independently of post fields.
    if (Object.keys(params).length === 0) {
      setIsSubmitting(true);
      try {
        if (commonGroundChanged) await setCommonGroundMutation.mutateAsync(commonGround === true);
        toast.success(confirmation);
        onOpenChange(false);
      } catch (error: any) {
        console.error('[EditPostModal] Discussion settings error:', error);
        toast.error(error?.message || t('conversation.commonGround.saveFailed'));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (params.name && (params.name as string).length > 140) {
      toast.error(_copy("copy.5019d50e0ac9", { defaultValue: "Title must be 140 characters or less" }));
      return;
    }
    if (params.description && (params.description as string).length > descriptionMax) {
      toast.error(_copy("copy.d8b5fc0e754c", { defaultValue: "Description must be {{value1}} characters or less", value1: descriptionMax.toLocaleString('en-US') }));
      return;
    }
    if (currentArticleBody !== undefined && articleTextLength(articleBody) < ARTICLE_BODY_MIN) {
      toast.error(t("articles.writeBody", { defaultValue: "Write some article text" }));
      return;
    }
    if (currentArticleBody !== undefined && articleImages(articleBody).length > ARTICLE_IMAGE_MAX) {
      toast.error(t('articles.imageLimit', { count: ARTICLE_IMAGE_MAX, defaultValue: 'Articles can hold up to {{count}} images' }));
      return;
    }

    setIsSubmitting(true);
    try {
      // Before the post update, so a failure to reconcile the rail is a visible
      // error rather than a count on the token that nothing backs.
      for (const id of toDetach) await detach.mutateAsync(id);
      for (const id of toAttach) await attach.mutateAsync({ listingId: id });
      if (commonGroundChanged) await setCommonGroundMutation.mutateAsync(commonGround === true);

      const result = await editPost(tokenId, params as any);
      if (result.result) {
        toast.success(confirmation);
        setName.complete(name, name);
      setDescription.complete(description, description);
      setArticleBody.complete(articleBody, articleBody);
      setCategories.complete(categories, categories);
      setShopLinks.complete(shopLinks, shopLinks);
      onSuccess?.({ name: name.trim(), description: description.trim(), articleBody: currentArticleBody !== undefined ? articleBody.trim() : undefined, categories, commentsDisabled, contentRating: nextRating, forKids: isForKids, shopLinks, shopListingCount: pickedListingIds.length, spoilerText: spoilerText.trim(), ...(audienceChanged ? { visibility } : {}), ...(licenseChanged ? { license } : {}) });
        onOpenChange(false);
      } else {
        toast.error(_copy("copy.3cd8b962fe5d", { defaultValue: "Failed to update post" }));
      }
    } catch (error: any) {
      console.error('[EditPostModal] Submit error:', error);
      toast.error(error.message || _copy("copy.3cd8b962fe5d", { defaultValue: "Failed to update post" }));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Each piece once; desktop shows them in one list, phones split them into tabs.
  const mediaPiece = (
    <>
      {open && <div data-ep-media><EditPostImages tokenId={tokenId} disabled={isSubmitting || isReplacing} onBusyChange={setIsReplacing} /></div>}
      {open && canReplaceVideo && <div data-ep-media><EditPostCover tokenId={tokenId} disabled={isSubmitting || isReplacing} onBusyChange={setIsReplacing} /></div>}
    </>
  );
  const titlePiece = (
    <>
      {/* Title */}
      <div data-ep-field className="space-y-2">
        <Label htmlFor="edit-title" className="text-sm font-medium text-zinc-300">{_copy("copy.7e8cd2056da7", { defaultValue: "Title" })}</Label>
        <Input
          ref={titleRef}
          id="edit-title"
          value={name}
          onChange={titleMention.onChange}
          onKeyDown={titleMention.onKeyDown}
          className="bg-white/5 border-white/10 text-white rounded-xl"
          maxLength={140}
          placeholder={_copy("copy.c45dcb7f09b3", { defaultValue: "Post title" })}
        />
        <p className="text-xs text-zinc-500 text-right"><CharCount length={name.length} max={140} /></p>
      </div>

    </>
  );
  const cwPiece = (
    <>
      {/* Content warning — the post opens collapsed behind it. Empty takes it off. */}
      <div data-ep-field className="space-y-2">
        <Label htmlFor="edit-content-warning" className="text-sm font-medium text-zinc-300">{t('contentWarning.label')}</Label>
        <Input
          id="edit-content-warning"
          value={spoilerText}
          onChange={(e) => setSpoilerText(e.target.value)}
          className="bg-white/5 border-white/10 text-white rounded-xl"
          maxLength={CONTENT_WARNING_MAX}
          placeholder={t('contentWarning.placeholder')}
        />
      </div>

    </>
  );
  const visibilityPiece = (
    <>
      {/* Who can see it: Everyone, Followers only or Only me. */}
      {(
        <div data-ep-row className="flex items-center justify-between gap-3">
          <Label htmlFor="edit-visibility" className="text-sm font-medium text-zinc-300">{t('postVisibility.label')}</Label>
          <select
            id="edit-visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as PostVisibility)}
            className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
          >
            <option value="public">{t('postVisibility.public')}</option>
            <option value="followers">{t('postVisibility.followers')}</option>
            {startVisibility === 'direct' && <option value="direct">{t('postVisibility.direct')}</option>}
            <option value="self">{t('postVisibility.self', 'Only me')}</option>
          </select>
        </div>
      )}

    </>
  );
  const quotePiece = (
    <>
      {/* Who may quote it from now on. Quotes already made stay. */}
      <div data-ep-row className="flex items-center justify-between gap-3">
        <Label htmlFor="edit-quote-policy" className="text-sm font-medium text-zinc-300">{t('quotePolicy.label')}</Label>
        <select
          id="edit-quote-policy"
          value={quotePolicy}
          onChange={(e) => setQuotePolicy(e.target.value as QuotePolicy)}
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
        >
          <option value="public">{t('quotePolicy.public')}</option>
          <option value="followers">{t('quotePolicy.followers')}</option>
          <option value="nobody">{t('quotePolicy.nobody')}</option>
        </select>
      </div>
      {/* How others may reuse it from now on. */}
      <div data-ep-row className="flex items-center justify-between gap-3">
        <Label htmlFor="edit-license" className="text-sm font-medium text-zinc-300">{t('postLicense.label', 'License')}</Label>
        <select
          id="edit-license"
          value={license}
          onChange={(e) => setLicense(e.target.value as PostLicense)}
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
        >
          {POST_LICENSES.map((id) => (
            <option key={id} value={id}>{id === 'all-rights-reserved' ? t('postLicense.allRightsReserved', 'All rights reserved') : CC_LICENSE_NAMES[id]}</option>
          ))}
        </select>
      </div>

    </>
  );
  const reactionsPiece = (
    <>
      {canReplaceVideo && <PostAllowReactions tokenId={tokenId} open={open} />}
      {/* Who may stitch the video from now on. Saved as soon as it changes. */}
      {canReplaceVideo && open && (
      <div data-ep-row className="flex items-center justify-between gap-3">
        <Label htmlFor={`stitch-policy-${tokenId}`} className="text-sm font-medium text-zinc-300">{t('remixLinks.stitch.allow', 'Allow stitches')}</Label>
        <StitchPolicyPostSelect tokenId={tokenId} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />
      </div>
      )}

    </>
  );
  const replyPiece = (
    <>
      {/* Who may reply from now on, while comments are on. Replies already made stay. */}
      <div data-ep-row className="flex items-center justify-between gap-3">
        <Label htmlFor="edit-reply-policy" className="text-sm font-medium text-zinc-300">{t('replyPolicy.label')}</Label>
        <select
          id="edit-reply-policy"
          value={replyPolicy}
          onChange={(e) => setReplyPolicy(e.target.value as ReplyPolicy)}
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
        >
          <option value="public">{t('replyPolicy.public')}</option>
          <option value="followers">{t('replyPolicy.followers')}</option>
          <option value="following">{t('replyPolicy.following')}</option>
          <option value="mentioned">{t('replyPolicy.mentioned')}</option>
        </select>
      </div>

    </>
  );
  const textPiece = (
    <>
      {/* Description */}
      {currentArticleBody !== undefined && <div data-ep-field className="space-y-2">
        <Label htmlFor="edit-article-body">{_copy("copy.91090fa36a44", { defaultValue: "Article body" })}</Label>
        <Textarea id="edit-article-body" value={articleBody} onChange={e => setArticleBody(e.target.value)}
          className="min-h-64 bg-white/5 border-white/10 text-white" />
        <p className="text-xs text-zinc-500 text-right">{articleTextLength(articleBody).toLocaleString('en-US')}</p>
      </div>}
      <div data-ep-field className="space-y-2">
        <Label htmlFor="edit-description" className="text-sm font-medium text-zinc-300">{_copy("copy.526e0087cc3f", { defaultValue: "Description" })}</Label>
        <PostTextContextMenu fieldRef={descriptionRef} onFormat={formatDescription}>
        <Textarea
          ref={descriptionRef}
          id="edit-description"
          value={description}
          onChange={descriptionMention.onChange}
          onKeyDown={event => {
            if (descriptionMention.onKeyDown(event)) return;
            const style = postStyleShortcut(event);
            if (!style) return;
            event.preventDefault();
            formatDescription(style);
          }}
          className="bg-white/5 border-white/10 text-white min-h-[100px] rounded-xl resize-none"
          maxLength={descriptionMax}
          placeholder={_copy("copy.7881e4a3da46", { defaultValue: "Post description" })}
        />
        </PostTextContextMenu>
        {postTextRuns(description).some(run => run.styles.length > 0) && (
          <div className="whitespace-pre-wrap break-words text-sm text-white">{renderTextWithLinks(description)}</div>
        )}
        <p className={`text-xs text-zinc-500 text-right ${description.length < descriptionMax * 0.8 ? 'invisible' : ''}`}>{description.length.toLocaleString('en-US')}/{descriptionMax.toLocaleString('en-US')}</p>
      </div>

    </>
  );
  const categoriesPiece = (
    <>
      {/* Categories */}
      <div data-ep-field className="space-y-2">
        <Label className="text-sm font-medium text-zinc-300">{_copy("copy.b8b1d894c683", { defaultValue: "Categories" })}</Label>
        <div className="flex gap-2">
          <Input
            value={categoryInput}
            onChange={(e) => setCategoryInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCategory())}
            className="bg-white/5 border-white/10 text-white rounded-xl flex-1"
            placeholder={_copy("copy.aafdf428fd02", { defaultValue: "Add category" })}
            maxLength={30}
          />
          <Button
            type="button"
            onClick={handleAddCategory}
            disabled={!categoryInput.trim() || categories.length >= 5}
            className="bg-white/10 text-white hover:bg-white/20 rounded-xl"
            size="sm"
          >{_copy("copy.9fd728c66c9a", { defaultValue: "Add" })}</Button>
        </div>
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {categories.map((cat) => (
              <span
                key={cat}
                className="flex items-center gap-1 px-3 py-1 bg-white/10 text-white text-xs rounded-lg border border-white/10"
              >
                {cat}
                <button onClick={() => handleRemoveCategory(cat)} className="hover:text-red-400">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

    </>
  );
  const kidsPiece = (
    <>
      {/* Made for kids — under the categories, and three sections clear of
          the mature switch at the bottom. Same separation as the composer,
          for the same reason: the two switches are opposites and a mis-tap
          between them is expensive in both directions. */}
      <div data-ep-switch>
        <label className="text-zinc-400 text-sm mb-2 block">{t('drawers.audience', 'Audience')}</label>
        <button
          type="button"
          role="switch"
          aria-checked={isForKids}
          disabled={isMature}
          onClick={() => setIsForKids((v) => !v)}
          className={cn(
            'w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 transition-colors text-left',
            isMature ? 'opacity-40 cursor-not-allowed' : 'hover:bg-white/[0.06]',
          )}
        >
          <span className="min-w-0">
            <span className="block text-white text-sm font-medium">
              {isForKids ? t('drawers.madeForKids', 'Made for kids') : t('drawers.markMadeForKids', 'Mark as made for kids')}
            </span>
            <span className="block text-zinc-500 text-xs mt-0.5">
              {isMature
                ? t('drawers.madeForKidsBlockedByMature', 'A post marked mature cannot also be published for children.')
                : isForKids
                  ? t('drawers.madeForKidsOnDesc', 'Shown to children in Kids Mode, and off the ordinary feeds. Only Kids Mode can comment.')
                  : t('drawers.madeForKidsOffDesc', 'Shows this post to children using Kids Mode, and takes it off the ordinary feeds.')}
            </span>
          </span>
          <span
            className={cn(
              'relative shrink-0 w-11 h-6 rounded-full transition-colors',
              isForKids ? 'bg-emerald-500/80' : 'bg-zinc-700',
            )}
          >
            <span
              data-keep-white
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform',
                isForKids ? 'translate-x-[22px]' : 'translate-x-0.5',
              )}
            />
          </span>
        </button>
      </div>

    </>
  );
  const commentsPiece = (
    <>
      {/* Comments */}
      <div data-ep-switch>
        <label className="text-zinc-400 text-sm mb-2 block">{_copy("copy.355f79f29d7d", { defaultValue: "Comments" })}</label>
        <button
          type="button"
          role="switch"
          aria-checked={!commentsDisabled}
          onClick={() => setCommentsDisabled((v) => !v)}
          className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.06] transition-colors text-left"
        >
          <span className="min-w-0">
            <span className="block text-white text-sm font-medium">
              {commentsDisabled ? _copy("copy.8a1b3113df1a", { defaultValue: "Comments are off" }) : _copy("copy.ad3aa40a2679", { defaultValue: "Allow comments" })}
            </span>
            <span className="block text-zinc-500 text-xs mt-0.5">
              {commentsDisabled
                ? _copy("copy.64225504d713", { defaultValue: "Replies already posted stay visible. Turning this back on restores them." })
                : _copy("copy.e436cb4715b8", { defaultValue: "Anyone who can see this post can reply to it." })}
            </span>
          </span>
          <span
            className={cn(
              'relative shrink-0 w-11 h-6 rounded-full transition-colors',
              commentsDisabled ? 'bg-zinc-700' : 'bg-emerald-500/80'
            )}
          >
            <span
              /* A knob, not a white badge — War's plain-white-surface net
                 dimmed it to 16% HUD cyan and it vanished into the track. */
              data-keep-white
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform',
                commentsDisabled ? 'translate-x-0.5' : 'translate-x-[22px]'
              )}
            />
          </span>
        </button>
      </div>

    </>
  );
  const commonGroundPiece = (
    <>
      {/* Common Ground mode — readers reflect before their first reply */}
      <div data-ep-switch>
        <label className="text-zinc-400 text-sm mb-2 block">{t('conversation.commonGround.sectionLabel')}</label>
        <button
          type="button"
          role="switch"
          aria-checked={commonGroundOn}
          data-common-ground-toggle
          disabled={discussion.isLoading}
          onClick={() => setCommonGround(!commonGroundOn)}
          className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.06] transition-colors text-left disabled:opacity-60"
        >
          <span className="min-w-0">
            <span className="block text-white text-sm font-medium">
              {t('conversation.commonGround.toggleLabel')}
            </span>
            <span className="block text-zinc-500 text-xs mt-0.5">
              {t('conversation.commonGround.toggleHint')}
            </span>
          </span>
          <span
            className={cn(
              'relative shrink-0 w-11 h-6 rounded-full transition-colors',
              commonGroundOn ? 'bg-emerald-500/80' : 'bg-zinc-700'
            )}
          >
            <span
              data-keep-white
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform',
                commonGroundOn ? 'translate-x-[22px]' : 'translate-x-0.5'
              )}
            />
          </span>
        </button>
      </div>

    </>
  );
  const shopPiece = (
    <>
      {/* Shop board — the creator's own listings and affiliate links */}
      <div data-ep-switch>
        <label className="text-zinc-400 text-sm mb-2 block">{_copy("copy.d00aae6b7fbf", { defaultValue: "Shop" })}</label>
        <button
          type="button"
          onClick={() => setShopSheetOpen(true)}
          className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.06] transition-colors text-left"
        >
          <span className="min-w-0">
            <span className="block text-white text-sm font-medium">
              {shopLinks.length + pickedListingIds.length
                ? _copy("copy.89fb9227db8c", { defaultValue: "{{value1}} on the Shop board", value1: shopLinks.length + pickedListingIds.length })
                : _copy("copy.9b6b30cafe48", { defaultValue: "Add to the Shop board" })}
            </span>
            <span className="block text-zinc-500 text-xs mt-0.5">{_copy("copy.66e6143db45a", { defaultValue: "Your shop listings and affiliate links, opened from the Shop button. You can add {{value1}}.", value1: shopAllowance.allowance })}
            </span>
          </span>
          <ShoppingBag className="w-4 h-4 text-zinc-400 shrink-0" />
        </button>
      </div>

    </>
  );
  const maturePiece = (
    <>
      {/* Mature content */}
      <div data-ep-switch>
        <label className="text-zinc-400 text-sm mb-2 block">{_copy("copy.8c76be60512c", { defaultValue: "Content rating" })}</label>
        <button
          type="button"
          role="switch"
          aria-checked={isMature}
          onClick={() => {
            // Marking a post mature clears the kids marking, rather than
            // letting the creator send a contradiction the server refuses
            // with an error they cannot act on.
            setIsMature((v) => {
              if (!v) setIsForKids(false);
              return !v;
            });
          }}
          className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.06] transition-colors text-left"
        >
          <span className="min-w-0">
            <span className="block text-white text-sm font-medium">
              {isMature ? _copy("copy.5d6958f97e31", { defaultValue: "Marked mature" }) : _copy("copy.95d00e2ce0a8", { defaultValue: "Mark as mature" })}
            </span>
            <span className="block text-zinc-500 text-xs mt-0.5">
              {isMature
                ? _copy("copy.9302b6a47b34", { defaultValue: "Kept off the public feed. Followers, your profile and the link still work." })
                : _copy("copy.c8c4a3a895f2", { defaultValue: "For adult or graphic posts. Turning this on takes it off the public feed." })}
            </span>
          </span>
          <span
            className={cn(
              'relative shrink-0 w-11 h-6 rounded-full transition-colors',
              isMature ? 'bg-amber-500/80' : 'bg-zinc-700'
            )}
          >
            <span
              data-keep-white
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform',
                isMature ? 'translate-x-[22px]' : 'translate-x-0.5'
              )}
            />
          </span>
        </button>
      </div>

    </>
  );
  const replacePiece = (
    <>
      {/* Replace the file. Only for posts that have one — a text or image
          post has nothing to swap, and the server refuses those anyway. */}
      {canReplaceVideo && (
        <div data-ep-field className="space-y-2">
          <Label className="text-sm font-medium text-zinc-300">{_copy("copy.74d5e1a5adca", { defaultValue: "Video file" })}</Label>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleReplaceVideo(file);
            }}
          />
          <button
            type="button"
            disabled={isReplacing || isSubmitting}
            onClick={() => videoInputRef.current?.click()}
            className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.06] transition-colors text-left disabled:opacity-60"
          >
            <span className="min-w-0">
              <span className="block text-white text-sm font-medium">
                {isReplacing ? _copy("copy.895236fb16b8", { defaultValue: "Uploading… {{value1}}%", value1: replaceProgress }) : _copy("copy.d2a55fac5489", { defaultValue: "Replace video file" })}
              </span>
              <span className="block text-zinc-500 text-xs mt-0.5">{_copy("copy.60a265f0d4de", { defaultValue: "Keeps this post's link, views and comments. The old file plays until the new one finishes processing." })}</span>
            </span>
            {isReplacing ? (
              <Loader2 className="w-5 h-5 shrink-0 text-zinc-400 animate-spin" />
            ) : (
              <Upload className="w-5 h-5 shrink-0 text-zinc-400" />
            )}
          </button>
        </div>
      )}
    </>
  );

  const fields = (
    <>
      {mediaPiece}
      {titlePiece}
      {cwPiece}
      {visibilityPiece}
      {quotePiece}
      {reactionsPiece}
      {replyPiece}
      {textPiece}
      {categoriesPiece}
      {kidsPiece}
      {commentsPiece}
      {commonGroundPiece}
      {shopPiece}
      {maturePiece}
      {replacePiece}
    </>
  );

  // Phones: who sees, replies and quotes as chips you tap, not menus.
  const choices = <T extends string>(label: string, value: T, options: { value: T; label: string }[], onChange: (value: T) => void) => (
    <div data-ep-choices role="radiogroup" aria-label={label}>
      <label>{label}</label>
      <div data-ep-chips>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            data-kit-chip
            data-active={option.value === value ? 'true' : undefined}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
  const visibilityChoices = choices<PostVisibility>(t('postVisibility.label'), visibility, [
    { value: 'public', label: t('postVisibility.public') },
    { value: 'followers', label: t('postVisibility.followers') },
    ...(startVisibility === 'direct' ? [{ value: 'direct' as PostVisibility, label: t('postVisibility.direct') }] : []),
    { value: 'self', label: t('postVisibility.self', 'Only me') },
  ], setVisibility);
  const replyChoices = choices<ReplyPolicy>(t('replyPolicy.label'), replyPolicy, [
    { value: 'public', label: t('replyPolicy.public') },
    { value: 'followers', label: t('replyPolicy.followers') },
    { value: 'following', label: t('replyPolicy.following') },
    { value: 'mentioned', label: t('replyPolicy.mentioned') },
  ], setReplyPolicy);
  const quoteChoices = choices<QuotePolicy>(t('quotePolicy.label'), quotePolicy, [
    { value: 'public', label: t('quotePolicy.public') },
    { value: 'followers', label: t('quotePolicy.followers') },
    { value: 'nobody', label: t('quotePolicy.nobody') },
  ], setQuotePolicy);
  const licenseChoices = choices<PostLicense>(t('postLicense.label', 'License'), license, POST_LICENSES.map((id) => ({
    value: id,
    label: id === 'all-rights-reserved' ? t('postLicense.allRightsReserved', 'All rights reserved') : CC_LICENSE_NAMES[id],
  })), setLicense);
  const phoneTabs = [
    { id: 'post', label: t('sidebar.post', { defaultValue: 'Post' }), content: <>{mediaPiece}{titlePiece}{textPiece}{categoriesPiece}</> },
    { id: 'audience', label: t('postStats.audience', { defaultValue: 'Audience' }), content: <>{visibilityChoices}{replyChoices}{quoteChoices}{licenseChoices}{reactionsPiece}{commentsPiece}{kidsPiece}{maturePiece}</> },
    { id: 'settings', label: t('settings.title', { defaultValue: 'Settings' }), content: <>{cwPiece}{commonGroundPiece}{shopPiece}{replacePiece}</> },
  ];

  const closeEditor = () => { if (!isReplacing && !isSubmitting) onOpenChange(false); };

  return (
    <>
    {phonePage ? (
      // Phones: a tall sheet with tabs and Save pinned under the list. The
      // vaul drawer ran its last row (Save) under the bottom edge, and moved
      // the whole sheet around while the iPhone keyboard came and went.
      <EditPostSheet
        open={open}
        onClose={closeEditor}
        onSave={handleSubmit}
        saving={isSubmitting}
        busy={isReplacing}
        title={_copy("copy.cc54b50c5162", { defaultValue: "Edit Post" })}
        saveLabel={t('common.save', { defaultValue: 'Save' })}
        cancelLabel={_copy("copy.19766ed6ccb2", { defaultValue: "Cancel" })}
        closeLabel={t('common.close', { defaultValue: 'Close' })}
        tabs={phoneTabs}
      />
    ) : (
    <Drawer open={open} onOpenChange={(next) => { if (!isReplacing && !isSubmitting) onOpenChange(next); }}>
      <DrawerContent column glass className="max-h-[90dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2 text-white">
            <Pencil className="w-5 h-5" />{_copy("copy.cc54b50c5162", { defaultValue: "Edit Post" })}</DrawerTitle>
          <DrawerDescription className="text-zinc-400">{_copy("copy.39d69f92a679", { defaultValue: "Update your post details" })}</DrawerDescription>
        </DrawerHeader>

        {/* Sized by the drawer (flex + min-h-0), not by its own cap: the old
            calc(90vh - 160px) measured the LARGE viewport, so on a phone the
            list ran past the bottom of the drawer and the Save row was cut in
            half. The bottom pad clears the home bar. */}
        <div
          className="min-h-0 flex-1 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain space-y-4"
          style={{ WebkitOverflowScrolling: 'touch' }}
          data-vaul-no-drag
        >
          {fields}
          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting || isReplacing}
              className="flex-1 text-zinc-400 hover:text-white hover:bg-white/10"
            >{_copy("copy.19766ed6ccb2", { defaultValue: "Cancel" })}</Button>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting || isReplacing}
              variant="glass"
              className="flex-1"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />{_copy("copy.dc85af8f2b1d", { defaultValue: "Saving..." })}</>
              ) : (
                _copy("copy.35322b5bb5a2", { defaultValue: "Save Changes" })
              )}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
    )}

    {/* A sibling of the edit drawer, not a child of it: a vaul root nested
        inside another root fights over the body scroll lock, and the inner
        sheet inherits the outer one's dismiss handling. */}
    {titleMention.picker}
    {descriptionMention.picker}
    <ShopSheetLazy
      draftScope={`post:edit:${tokenId}`}
      open={shopSheetOpen}
      onOpenChange={setShopSheetOpen}
      value={{ links: shopLinks, listingIds: pickedListingIds }}
      onSave={(next: ShopBoardDraft) => { setShopLinks(next.links); setShopListingIds(next.listingIds); }}
      allowance={shopAllowance.allowance}
      tier={shopAllowance.tier}
    />
    </>
  );
}
