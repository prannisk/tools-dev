import { describe, expect, it } from 'vitest'
import { extractInstagramShortcode } from './instagram'

describe('extractInstagramShortcode', () => {
  it('extracts a Reel shortcode and ignores query parameters', () => {
    expect(extractInstagramShortcode('https://www.instagram.com/reel/ABC_123/?igsh=abc')).toBe('ABC_123')
  })
  it('accepts legacy post URLs', () => {
    expect(extractInstagramShortcode('https://instagram.com/p/xyz987/')).toBe('xyz987')
  })
  it('rejects non-Instagram hosts and malformed paths', () => {
    expect(() => extractInstagramShortcode('https://example.com/reel/abc')).toThrow()
    expect(() => extractInstagramShortcode('https://instagram.com/accounts/login/')).toThrow()
    expect(() => extractInstagramShortcode('http://instagram.com/reel/abc')).toThrow()
  })
})
