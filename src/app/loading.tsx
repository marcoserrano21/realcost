export default function Loading() {
  return (
    <main id="main-content" tabIndex={-1} className="screen-shell" aria-busy="true">
      <div className="loading-skeleton w-full max-w-sm" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading RealCost</span>
        <div className="skeleton-block skeleton-title" aria-hidden="true" />
        <div className="skeleton-block skeleton-kicker" aria-hidden="true" />
        <div className="skeleton-block skeleton-input" aria-hidden="true" />
        <div className="skeleton-block skeleton-card" aria-hidden="true" />
      </div>
    </main>
  );
}
