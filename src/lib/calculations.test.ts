import { describe, expect, it } from 'vitest'
import { calculateAge, calculateEmi, calculateGst, percentageOf } from './calculations'

describe('percentageOf', () => {
  it('calculates a percentage', () => expect(percentageOf(15, 1200)).toBe(180))
  it('rejects negative and non-finite input', () => {
    expect(() => percentageOf(-1, 20)).toThrow()
    expect(() => percentageOf(Infinity, 20)).toThrow()
  })
})

describe('calculateGst', () => {
  it('adds GST to a base amount', () => expect(calculateGst(1000, 18, 'add')).toEqual({ base: 1000, gst: 180, total: 1180 }))
  it('extracts GST from an inclusive amount', () => {
    const result = calculateGst(1180, 18, 'remove')
    expect(result.base).toBeCloseTo(1000)
    expect(result.gst).toBeCloseTo(180)
    expect(result.total).toBe(1180)
  })
})

describe('calculateEmi', () => {
  it('calculates EMI for an interest-bearing loan', () => {
    const result = calculateEmi(500000, 9, 60)
    expect(result.emi).toBeCloseTo(10379.18, 1)
    expect(result.totalPayment).toBeCloseTo(result.emi * 60)
  })
  it('handles zero interest', () => expect(calculateEmi(1200, 0, 12).emi).toBe(100))
  it('rejects invalid tenure', () => expect(() => calculateEmi(1000, 5, 0)).toThrow())
})

describe('calculateAge', () => {
  it('calculates years, months and days using a fixed reference date', () => {
    expect(calculateAge(new Date(2000, 0, 15), new Date(2026, 2, 20))).toEqual({ years: 26, months: 2, days: 5 })
    })
  it('rejects future dates', () => expect(() => calculateAge(new Date(2030, 0, 1), new Date(2026, 0, 1))).toThrow())
})
