import React, { useState } from 'react';
import { fillsFrame, PRISM_BANNER } from '@/lib/article-top';
import { firstPictureDecoding } from '@/lib/first-picture';
import { mediaImage, mediaImageSrcSet } from '@/lib/media-url';

const FIT_CLASSES = {
  cover: 'object-cover',
  contain: 'object-contain',
  // Keep the full wordmark and prism split in the crop of the 3:1 artwork.
  prism: 'object-cover object-[36%_center]',
};

interface BlogBannerProps {
  src: string;
  alt: string;
  width: number;
  widths: number[];
  sizes: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  className?: string;
  imgClassName?: string;
}

export const BlogBanner: React.FC<BlogBannerProps> = ({
  src,
  alt,
  width,
  widths,
  sizes,
  loading = 'lazy',
  fetchPriority,
  className = '',
  imgClassName = '',
}) => {
  const [automaticFit, setAutomaticFit] = useState<'cover' | 'contain'>('cover');
  const fit = src === PRISM_BANNER ? 'prism' : automaticFit;
  const url = mediaImage(src, { width });
  const srcSet = mediaImageSrcSet(src, widths);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    setAutomaticFit(fillsFrame(naturalWidth, naturalHeight) ? 'cover' : 'contain');
  };

  return (
    <div className={`relative w-full aspect-[40/21] overflow-hidden bg-muted ${className}`}>
      {fit === 'contain' && (
        <img
          src={url}
          srcSet={srcSet}
          sizes={sizes}
          decoding="async"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl opacity-60"
        />
      )}
      <img
        src={url}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        width={1200}
        height={630}
        loading={loading}
        decoding={loading === 'eager' ? firstPictureDecoding() : 'async'}
        fetchPriority={fetchPriority}
        onLoad={fit === 'prism' ? undefined : handleLoad}
        className={`absolute inset-0 h-full w-full ${FIT_CLASSES[fit]} ${imgClassName}`}
      />
    </div>
  );
};
