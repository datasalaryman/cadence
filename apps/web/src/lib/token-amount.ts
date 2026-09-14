const MAX_U64 = 18_446_744_073_709_551_615n

export type TokenAmountResult =
  | { baseUnits: bigint; error?: never }
  | { baseUnits?: never; error: string }

export function parseTokenAmount(
  value: string,
  decimals: number | undefined,
): TokenAmountResult {
  const amount = value.trim()

  if (decimals === undefined) {
    return { error: 'Select a funding token first' }
  }
  if (!amount) return { error: 'Enter an amount' }
  if (amount.length > 300 || !/^\d+(?:\.\d+)?$/.test(amount)) {
    return { error: 'Enter a valid positive amount' }
  }

  const [whole, fraction = ''] = amount.split('.')
  if (fraction.length > decimals) {
    return {
      error: `This token supports up to ${decimals} decimal place${decimals === 1 ? '' : 's'}`,
    }
  }

  const scale = 10n ** BigInt(decimals)
  const fractionalBaseUnits = fraction
    ? BigInt(fraction.padEnd(decimals, '0'))
    : 0n
  const baseUnits = BigInt(whole) * scale + fractionalBaseUnits

  if (baseUnits === 0n) return { error: 'Amount must be greater than zero' }
  if (baseUnits > MAX_U64) return { error: 'Amount exceeds the token limit' }

  return { baseUnits }
}
