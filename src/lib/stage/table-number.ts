const WESTERN_NUMBER = /^([0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.([0-9]+))?$/;
const SIGNED_NUMBER = /^(-?)([0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.([0-9]+))?$/;

export function isTableNumber(value: string): boolean {
  return WESTERN_NUMBER.test(value);
}

/**
 * A count in the new text's format. Fixed-point arithmetic preserves all digits. `signed` also
 * accepts a leading minus (a counter can be negative); a table cell never counts a signed number.
 */
function count(from: string, to: string, signed: boolean): ((progress: number) => string) | null {
  const parse = (text: string) => {
    const match = (signed ? SIGNED_NUMBER : WESTERN_NUMBER).exec(text);
    if (!match) return null;
    const [negative, whole, decimals] = signed ? [match[1] === "-", match[2]!, match[3]] : [false, match[1]!, match[2]];
    return { negative, whole, decimals };
  };
  const oldNumber = parse(from);
  const newNumber = parse(to);
  if (!oldNumber || !newNumber) return null;

  const decimals = newNumber.decimals?.length ?? 0;
  const precision = Math.max(decimals, oldNumber.decimals?.length ?? 0);
  const units = ({ negative, whole, decimals }: NonNullable<typeof oldNumber>) => {
    const magnitude = BigInt(whole.replaceAll(",", "") + (decimals ?? "").padEnd(precision, "0"));
    return negative ? -magnitude : magnitude;
  };
  const start = units(oldNumber);
  const change = units(newNumber) - start;
  const grouped = newNumber.whole.includes(",");
  const divisor = BigInt(10) ** BigInt(precision - decimals);
  const frames = 1_000_000;

  return (progress) => {
    if (progress >= 1) return to;
    const value = start + change * BigInt(Math.round(progress * frames)) / BigInt(frames);
    const magnitude = value < BigInt(0) ? -value : value;
    const rounded = (magnitude + divisor / BigInt(2)) / divisor;
    const digits = rounded.toString().padStart(decimals + 1, "0");
    const whole = digits.slice(0, digits.length - decimals);
    const integer = grouped ? whole.replace(/\B(?=([0-9]{3})+(?![0-9]))/g, ",") : whole;
    const text = decimals === 0 ? integer : `${integer}.${digits.slice(-decimals)}`;
    return value < BigInt(0) && rounded !== BigInt(0) ? `-${text}` : text;
  };
}

/** A count between two table cell numbers, in the new cell's format. */
export function tableCount(from: string, to: string): ((progress: number) => string) | null {
  return count(from, to, false);
}

/** A count between two counter values (`formatCounter` text), which may be negative. */
export function counterCount(from: string, to: string): ((progress: number) => string) | null {
  return count(from, to, true);
}
