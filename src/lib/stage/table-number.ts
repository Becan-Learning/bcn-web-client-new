const WESTERN_NUMBER = /^([0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.([0-9]+))?$/;

export function isTableNumber(value: string): boolean {
  return WESTERN_NUMBER.test(value);
}

/** A count in the new cell's format. Fixed-point arithmetic preserves all digits a cell can hold. */
export function tableCount(from: string, to: string): ((progress: number) => string) | null {
  const oldNumber = WESTERN_NUMBER.exec(from);
  const newNumber = WESTERN_NUMBER.exec(to);
  if (!oldNumber || !newNumber) return null;

  const decimals = newNumber[2]?.length ?? 0;
  const precision = Math.max(decimals, oldNumber[2]?.length ?? 0);
  const units = (match: RegExpExecArray) =>
    BigInt(match[1]!.replaceAll(",", "") + (match[2] ?? "").padEnd(precision, "0"));
  const start = units(oldNumber);
  const change = units(newNumber) - start;
  const grouped = newNumber[1]!.includes(",");
  const divisor = BigInt(10) ** BigInt(precision - decimals);
  const frames = 1_000_000;

  return (progress) => {
    if (progress >= 1) return to;
    const value = start + change * BigInt(Math.round(progress * frames)) / BigInt(frames);
    const rounded = (value + divisor / BigInt(2)) / divisor;
    const digits = rounded.toString().padStart(decimals + 1, "0");
    const whole = digits.slice(0, digits.length - decimals);
    const integer = grouped ? whole.replace(/\B(?=([0-9]{3})+(?![0-9]))/g, ",") : whole;
    return decimals === 0 ? integer : `${integer}.${digits.slice(-decimals)}`;
  };
}
