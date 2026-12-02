import {
  MARKET_TABS,
  whatsappHref,
  type MarketListing,
  type MarketListingKind,
} from "../monetization";

type Props = {
  listings: MarketListing[];
  onClose: () => void;
};

function actionFor(listing: MarketListing): { label: string; href: string } | null {
  if (listing.kind === "buyer") {
    if (listing.phone) {
      return {
        label: "Contact Buyer",
        href: whatsappHref(
          listing.phone,
          `Hello ${listing.title}, I saw your buying board listing in Harbe Farms. I can supply ${
            listing.crop || "produce"
          }.`,
        ),
      };
    }
    return listing.orderLink ? { label: "Contact Buyer", href: listing.orderLink } : null;
  }
  if (listing.kind === "sponsor") {
    if (listing.orderLink) return { label: "View Offer", href: listing.orderLink };
    if (listing.phone) {
      return {
        label: "View Offer",
        href: whatsappHref(listing.phone, `Hello ${listing.title}, I am interested in your offer.`),
      };
    }
    return null;
  }
  if (listing.orderLink) return { label: "Order Now", href: listing.orderLink };
  if (listing.phone) {
    return {
      label: "Order Now",
      href: whatsappHref(
        listing.phone,
        `Hello ${listing.title}, I would like to order ${listing.title}.`,
      ),
    };
  }
  return null;
}

function ListingCard({ listing }: { listing: MarketListing }) {
  const action = actionFor(listing);
  return (
    <article className="market-card">
      {listing.imageUrl ? (
        <img
          className="market-card-image"
          src={listing.imageUrl}
          alt=""
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      ) : null}
      <div className="market-card-body">
        <div className="market-card-head">
          <h3>{listing.title}</h3>
          {listing.promoCode ? (
            <span className="market-promo">Code {listing.promoCode}</span>
          ) : null}
        </div>
        {listing.category || listing.region ? (
          <p className="market-meta">
            {[listing.category, listing.region].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {listing.description ? <p className="market-copy">{listing.description}</p> : null}
        {listing.kind === "buyer" ? (
          <p className="market-meta">
            {[listing.crop && `Needs ${listing.crop}`, listing.weeklyQuantity && `Weekly ${listing.weeklyQuantity}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
        {action ? (
          <a
            className="button-primary button-primary--small market-action"
            href={action.href}
            target="_blank"
            rel="noreferrer noopener"
          >
            {action.label}
          </a>
        ) : null}
      </div>
    </article>
  );
}

/** Public Supplies & Market tab, fed live by the owner's admin listings. */
export default function MarketPanel({ listings, onClose }: Props) {
  const active = listings.filter((listing) => listing.active);
  return (
    <div className="overlay-page" role="dialog" aria-modal="true" aria-label="Supplies and market">
      <div className="overlay-page-inner">
        <header className="overlay-head">
          <div>
            <p className="eyebrow">Farm supplies &amp; market</p>
            <h1>Supplies &amp; Market</h1>
            <p className="overlay-sub">
              Recommended inputs, local agro-suppliers and bulk buyers — managed by the farm owner
              and shared with every farm on Harbe.
            </p>
          </div>
          <button type="button" className="button-ghost" onClick={onClose}>
            Close
          </button>
        </header>

        {active.length === 0 ? (
          <p className="log-empty">
            No listings are live yet. The farm owner can add inputs, sponsors and buyers from Admin
            Settings → Manage Supplies, Sponsors &amp; Buyers.
          </p>
        ) : (
          MARKET_TABS.map((tab) => {
            const items = active.filter((listing) => listing.kind === tab.id);
            if (items.length === 0) return null;
            return (
              <section key={tab.id} className="market-section" aria-label={tab.label}>
                <div className="market-section-head">
                  <h2>{tab.label}</h2>
                  <span className="chip">
                    {items.length} {items.length === 1 ? "listing" : "listings"}
                  </span>
                </div>
                <div className="market-grid">
                  {items.map((listing) => (
                    <ListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              </section>
            );
          })
        )}

        <p className="field-hint">
          Listings are managed by the farm owner. Harbe Farms does not process these orders — use
          the order or contact button to reach the supplier or buyer directly.
        </p>
      </div>
    </div>
  );
}

export type { MarketListingKind };
