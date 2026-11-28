export type GstMode = 'add' | 'remove'

function finiteNonNegative(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(label + ' must be a finite non-negative number.')
  return value
}

export function percentageOf(percent: number, amount: number): number {
  finiteNonNegative(percent, 'Percentage')
  finiteNonNegative(amount, 'Amount')
  return amount * percent / 100
}

export function calculateGst(amount: number, ratePercent: number, mode: GstMode) {
  finiteNonNegative(amount, 'Amount')
  finiteNonNegative(ratePercent, 'GST rate')
  if (ratePercent > 1000) throw new Error('GST rate is outside the supported range.')
  const rate = ratePercent / 100
  const base = mode === 'add' ? amount : amount / (1 + rate)
  const gst = mode === 'add' ? amount * rate : amount - base
  return { base, gst, total: mode === 'add' ? amount + gst : amount }
}

export function calculateEmi(principal: number, annualRatePercent: number, tenureMonths: number) {
  finiteNonNegative(principal, 'Principal')
  finiteNonNegative(annualRatePercent, 'Interest rate')
  if (principal === 0 || !Number.isInteger(tenureMonths) || tenureMonths <= 0) {
    throw new Error('Principal and tenure must be greater than zero; tenure must be whole months.')
  }
  if (annualRatePercent > 1000) throw new Error('Interest rate is outside the supported range.')
  const monthlyRate = annualRatePercent / 1200
  const emi = monthlyRate === 0
    ? principal / tenureMonths
    : principal * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths) /
      (Math.pow(1 + monthlyRate, tenureMonths) - 1)
  return { emi, totalPayment: emi * tenureMonths, totalInterest: emi * tenureMonths - principal }
}

export function calculateAge(dateOfBirth: Date, today = new Date()) {
  if (Number.isNaN(dateOfBirth.getTime()) || Number.isNaN(today.getTime())) throw new Error('A valid date is required.')
  if (dateOfBirth.getTime() > today.getTime()) throw new Error('Date of birth cannot be in the future.')
  let years = today.getFullYear() - dateOfBirth.getFullYear()
  let months = today.getMonth() - dateOfBirth.getMonth()
  let days = today.getDate() - dateOfBirth.getDate()
  if (days < 0) {
    months--
    days += new Date(today.getFullYear(), today.getMonth(), 0).getDate()
  }
  if (months < 0) { years--; months += 12 }
  return { years, months, days }
}
