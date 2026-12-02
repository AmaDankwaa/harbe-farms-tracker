/**
 * Fixed 50px AdMob banner container for the free tier. The app shell reserves
 * matching bottom padding, so it never covers a button or an input.
 */
export default function AdBannerSlot({ onRemoveAds }: { onRemoveAds: () => void }) {
  return (
    <div className="ad-banner-slot" role="complementary" aria-label="Advertisements">
      <button type="button" className="ad-banner-remove" onClick={onRemoveAds}>
        Remove Ads &amp; Unlock Pro
      </button>
      <div className="ad-banner-frame">
        <span className="ad-banner-label">Ad space · AdMob banner</span>
        <span className="ad-banner-size">320 × 50</span>
      </div>
    </div>
  );
}
