const IMGBB_IMAGE_HOSTS = new Set(['i.ibb.co', 'i.ibb.co.com']);

function isImgbbHost(hostname: string): boolean {
  return IMGBB_IMAGE_HOSTS.has(hostname.toLowerCase());
}

/**
 * Builds an ordered list of resilient image URL candidates so ImgBB images
 * remain viewable even on networks/ISPs (e.g. Indonesia) that block `i.ibb.co`.
 *
 * Order for ImgBB URLs:
 * 1. Cloudflare image proxy (`wsrv.nl`) — globally accessible, bypasses `i.ibb.co` ISP DNS blocks
 * 2. Official ImgBB alternative CDN (`i.ibb.co.com`)
 * 3. Original ImgBB URL (`i.ibb.co`)
 * 4. Optional local fallback asset (e.g. `/assets/aistudio/background_3e119cdf.png`)
 */
export function buildResilientImageCandidates(
  rawUrl: string | undefined | null,
  fallbackUrl?: string
): string[] {
  const candidates: string[] = [];
  const pushUnique = (value: string | undefined) => {
    if (!value) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    if (!candidates.includes(trimmed)) {
      candidates.push(trimmed);
    }
  };

  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';

  if (trimmed.startsWith('/assets/') || trimmed.startsWith('blob:')) {
    pushUnique(trimmed);
    pushUnique(fallbackUrl);
    return candidates;
  }

  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && parsed.hostname) {
        if (isImgbbHost(parsed.hostname)) {
          const canonicalIbb = `https://i.ibb.co${parsed.pathname}${parsed.search}`;
          const mirrorIbb = `https://i.ibb.co.com${parsed.pathname}${parsed.search}`;
          const wsrvProxy = `https://wsrv.nl/?url=${encodeURIComponent(canonicalIbb)}&we`;

          pushUnique(wsrvProxy);
          pushUnique(mirrorIbb);
          pushUnique(trimmed);
          pushUnique(canonicalIbb);
        } else {
          pushUnique(trimmed);
          pushUnique(`https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&we`);
        }
      }
    } catch {
      // Malformed URL falls through to fallbackUrl below
    }
  }

  pushUnique(fallbackUrl);
  return candidates;
}

/**
 * Returns the primary network-resilient URL for opening an uploaded image in a new tab.
 */
export function getAccessibleImageUrl(rawUrl: string | undefined | null): string {
  const candidates = buildResilientImageCandidates(rawUrl);
  return candidates[0] ?? '';
}
