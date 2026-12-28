import { useTranslation as _useCopy } from 'react-i18next';

import React from 'react';
import { Twitter, Facebook, Linkedin } from "lucide-react";
import Copy from "@/components/ui/cut-icons/copy";
import Send from "@/components/ui/cut-icons/send";

import { toast } from 'sonner';
import { useAffiliateShareUrl } from '@/lib/useAffiliateShareUrl';

interface ShareButtonsProps {
  shareUrl: string;
  postTitle: string;
}

export const ShareButtons: React.FC<ShareButtonsProps> = ({ shareUrl: articleUrl, postTitle }) => {
  const { t: _copy } = _useCopy();
  const shareUrl = useAffiliateShareUrl(articleUrl);
  const title = encodeURIComponent(postTitle);
  const url = encodeURIComponent(shareUrl);
  const open = (address: string) => () => { window.open(address, '_blank', 'width=600,height=400'); };

  const buttons = [
    { Icon: Twitter, label: _copy("copy.db704af914e9", { defaultValue: "Share on Twitter" }), onClick: open(`https://twitter.com/intent/tweet?text=${title}&url=${url}`) },
    { Icon: Facebook, label: _copy("copy.27065eecbccd", { defaultValue: "Share on Facebook" }), onClick: open(`https://www.facebook.com/sharer/sharer.php?u=${url}`) },
    { Icon: Linkedin, label: _copy("copy.ab87c050148b", { defaultValue: "Share on LinkedIn" }), onClick: open(`https://www.linkedin.com/sharing/share-offsite/?url=${url}`) },
    { Icon: Send, label: _copy("copy.13564bc87b1e", { defaultValue: "Share on Telegram" }), onClick: open(`https://t.me/share/url?url=${url}&text=${title}`) },
    {
      Icon: Copy,
      label: _copy("copy.dbf362d4f210", { defaultValue: "Copy link" }),
      onClick: () => {
        navigator.clipboard.writeText(shareUrl);
        toast.success(_copy("copy.93f102a54ec8", { defaultValue: "Link copied" }));
      },
    },
  ];

  return (
    // The first icon, not its 44px touch area, starts where the words do.
    <div className="-ms-3.5 flex items-center">
      {buttons.map(({ Icon, label, onClick }) => (
        <button key={label} type="button" onClick={onClick} aria-label={label} title={label}
          className="grid size-11 place-items-center text-royal-blue/80 transition-colors duration-200 hover:text-royal-blue">
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
};
