/** Pure helpers for floating tab bar scroll condensing and active capsule index. Import-free for Node tests. */

export type NavScrollInput = {
  scrollY: number;
  prevScrollY: number;
  viewportHeight: number;
  documentHeight: number;
  currentlyCondensed: boolean;
  reducedMotion: boolean;
};

/**
 * Determine whether the floating nav should be condensed based on scroll direction,
 * position bounds, and motion preference. Restores near top, near bottom, and on short pages.
 */
export function nextNavCondensedState(input: NavScrollInput): boolean {
  if (input.reducedMotion) return false;

  const scrollY = Math.max(0, input.scrollY);
  const maxScroll = Math.max(0, input.documentHeight - input.viewportHeight);

  if (maxScroll < 80 || scrollY <= 24) return false;
  if (scrollY >= maxScroll - 32) return false;

  const delta = scrollY - Math.max(0, input.prevScrollY);
  if (delta >= 12 && scrollY > 48) return true;
  if (delta <= -10) return false;

  return input.currentlyCondensed;
}

export function activeTabIndex(
  pathname: string | null | undefined,
  hrefs: readonly string[]
): number {
  if (!pathname) return -1;
  return hrefs.indexOf(pathname);
}
