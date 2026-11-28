import React, { useEffect, useMemo, useState } from 'react';
import { buildResilientImageCandidates } from '../utils/imageFallback';

export interface ResilientImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | undefined | null;
  fallbackSrc?: string;
  onFallbackActive?: (usingFallback: boolean) => void;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  fallbackSrc,
  onFallbackActive,
  onError,
  onLoad,
  referrerPolicy = 'no-referrer',
  ...rest
}) => {
  const candidates = useMemo(
    () => buildResilientImageCandidates(src, fallbackSrc),
    [src, fallbackSrc]
  );
  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
    onFallbackActive?.(false);
  }, [src, fallbackSrc]);

  const currentSrc = candidates[candidateIndex] ?? fallbackSrc ?? '';

  if (!currentSrc) {
    return null;
  }

  const handleError = (event: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (candidateIndex + 1 < candidates.length) {
      const nextIdx = candidateIndex + 1;
      setCandidateIndex(nextIdx);
      const isNowFallback = Boolean(
        fallbackSrc && candidates[nextIdx] === fallbackSrc && src !== fallbackSrc
      );
      if (isNowFallback) {
        onFallbackActive?.(true);
      }
      return;
    }
    onFallbackActive?.(true);
    onError?.(event);
  };

  const handleLoad = (event: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const isFallback = Boolean(
      fallbackSrc && currentSrc === fallbackSrc && src !== fallbackSrc
    );
    onFallbackActive?.(isFallback);
    onLoad?.(event);
  };

  return (
    <img
      {...rest}
      src={currentSrc}
      referrerPolicy={referrerPolicy}
      onError={handleError}
      onLoad={handleLoad}
    />
  );
};
