type Props = {
  icon: string;
  title: string;
  description: string;
  /** What the unlocked feature gives, one line each. */
  benefits?: string[];
  actionLabel?: string;
  onUnlock: () => void;
};

/** A locked preview shown in place of a Pro feature on the free tier. */
export default function ProLockCard({
  icon,
  title,
  description,
  benefits,
  actionLabel = "Unlock Pro Forever",
  onUnlock,
}: Props) {
  return (
    <article className="pro-lock-card">
      <div className="pro-lock-head">
        <span className="pro-lock-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="pro-lock-badge">PRO</span>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {benefits && benefits.length > 0 ? (
        <ul className="pro-lock-benefits">
          {benefits.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>
      ) : null}
      <button type="button" className="button-primary button-primary--block" onClick={onUnlock}>
        {actionLabel}
      </button>
    </article>
  );
}
