import { useEffect, useState, type FormEvent } from "react";
import NumberInput from "./NumberInput";
import { fetchPickupFacilities, submitBoxPickup } from "../pickups";

/**
 * Standalone supplier page: a facility reports how many boxes are ready for
 * collection. It renders without the app shell — no navigation, dashboard or
 * financial data — because it is opened from a shared public link.
 */
export default function BoxPickupPage() {
  const [facilities, setFacilities] = useState<string[]>([]);
  const [facilityName, setFacilityName] = useState("");
  const [quantity, setQuantity] = useState(0);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ facilityName: string; quantity: number } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void fetchPickupFacilities().then((names) => {
      if (!cancelled) setFacilities(names);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = facilityName.trim();
    if (!name || quantity < 1) return;
    setSaving(true);
    setError(null);
    try {
      const pickup = await submitBoxPickup({ facilityName: name, quantity, notes: notes.trim() });
      setSubmitted({ facilityName: pickup.facilityName, quantity: pickup.quantity });
      setFacilityName("");
      setQuantity(0);
      setNotes("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="pickup-page">
      <section className="pickup-card" aria-labelledby="pickup-title">
        <p className="eyebrow">Box pick-up</p>
        <h1 id="pickup-title">Submit boxes available for pick-up</h1>
        <p className="pickup-intro">
          Tell the farm how many boxes are ready at your facility. No account is needed.
        </p>

        {submitted ? (
          <div className="pickup-confirmation" role="status">
            <h2>Availability submitted</h2>
            <p>
              {submitted.quantity} {submitted.quantity === 1 ? "box" : "boxes"} from{" "}
              <strong>{submitted.facilityName}</strong> is now on the farm&apos;s pick-up list.
            </p>
            <button
              type="button"
              className="button-ghost"
              onClick={() => setSubmitted(null)}
            >
              Submit another facility
            </button>
          </div>
        ) : (
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="pickup-facility">Facility name</label>
              </div>
              <input
                id="pickup-facility"
                type="text"
                className="text-input"
                list="pickup-facilities"
                value={facilityName}
                maxLength={80}
                placeholder="Select a saved facility or type a new one"
                autoComplete="off"
                onChange={(event) => setFacilityName(event.target.value)}
              />
              <datalist id="pickup-facilities">
                {facilities.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="pickup-quantity">Quantity of boxes available for pick-up</label>
              </div>
              <NumberInput
                id="pickup-quantity"
                value={quantity}
                onChange={setQuantity}
                min={0}
                max={100000}
                ariaLabel="Quantity of boxes available for pick-up"
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="pickup-notes">Notes / contact</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="pickup-notes"
                className="text-input text-area"
                rows={3}
                maxLength={500}
                value={notes}
                placeholder="Who should the driver ask for, best time, gate directions…"
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>

            {error ? (
              <p className="field-hint pickup-error" role="alert">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={saving || !facilityName.trim() || quantity < 1}
            >
              {saving ? "Submitting…" : "Submit availability"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
