// A friend's invite from the Affiliate page, carrying their own invite link.
import {
  AffiliateInviteEmail,
  affiliateInviteCopy,
  fillName,
} from '../email-templates/affiliate-invite.tsx'
import type { TemplateEntry } from './registry.ts'

export const template = {
  component: AffiliateInviteEmail,
  subject: (data: Record<string, any>) => {
    const copy = affiliateInviteCopy(data.lang)
    return fillName(copy.subject, data.senderName || copy.friend)
  },
  displayName: 'Affiliate invite',
  previewData: {
    senderName: 'Nick',
    inviteUrl: 'https://riftn.com/r/ABCD2345?sub=email-invite',
    lang: 'en',
  },
} satisfies TemplateEntry
