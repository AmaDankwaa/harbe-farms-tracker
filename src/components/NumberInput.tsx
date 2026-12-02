import { useEffect, useRef, useState } from "react";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

type NumberInputProps = {
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  id?: string;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  /** Allow a decimal point for money and percentages. */
  decimal?: boolean;
};

export default function NumberInput({
  value,
  onChange,
  ariaLabel,
  id,
  min = 0,
  max = 999999,
  placeholder,
  className,
  decimal = false,
}: NumberInputProps) {
  const [text, setText] = useState(String(value));
  const editing = useRef(false);

  useEffect(() => {
    if (!editing.current) setText(String(value));
  }, [value]);

  function parse(next: string): number {
    const parsed = decimal ? Number.parseFloat(next) : Number.parseInt(next, 10);
    return Number.isFinite(parsed) ? clamp(parsed, min, max) : min;
  }

  return (
    <input
      id={id}
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      autoComplete="off"
      pattern={decimal ? "[0-9]*[.]?[0-9]*" : "[0-9]*"}
      className={className ? `number-input ${className}` : "number-input"}
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={() => {
        editing.current = true;
      }}
      onChange={(event) => {
        if (decimal) {
          const cleaned = event.target.value
            .replace(/[^0-9.]/g, "")
            .replace(/(\..*)\./g, "$1")
            .slice(0, 10);
          setText(cleaned);
          onChange(cleaned === "" || cleaned === "." ? 0 : parse(cleaned));
          return;
        }
        const digits = event.target.value.replace(/\D/g, "").slice(0, 7);
        setText(digits);
        onChange(digits === "" ? 0 : clamp(parseInt(digits, 10), min, max));
      }}
      onBlur={() => {
        editing.current = false;
        const next = parse(text);
        setText(String(next));
        onChange(next);
      }}
    />
  );
}

type StepperProps = {
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  min?: number;
  max?: number;
  step?: number;
};

export function Stepper({ value, onChange, ariaLabel, min = 0, max = 999999, step = 1 }: StepperProps) {
  return (
    <div className="stepper">
      <button
        type="button"
        className="stepper-button"
        aria-label={`Decrease ${ariaLabel}`}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - step, min, max))}
      >
        −
      </button>
      <NumberInput value={value} onChange={onChange} ariaLabel={ariaLabel} min={min} max={max} />
      <button
        type="button"
        className="stepper-button"
        aria-label={`Increase ${ariaLabel}`}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + step, min, max))}
      >
        +
      </button>
    </div>
  );
}
