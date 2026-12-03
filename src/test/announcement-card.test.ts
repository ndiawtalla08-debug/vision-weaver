import { stepPhoto } from '@/components/photo-lightbox'
import { describe, expect, it } from 'vitest'
import { sortAnnouncements } from '@/components/announcements'
import { announcementAge, parseAnnouncementDate } from '@/components/announcement-card'

describe('announcement card dates', () => {
  const now = new Date('2026-12-02T12:00:00Z')
  it('reads D1 UTC timestamps', () => {
    expect(parseAnnouncementDate('2026-12-01 08:30:00')?.toISOString()).toBe('2026-12-01T08:30:00.000Z')
    expect(parseAnnouncementDate('pas une date')).toBeNull()
    expect(parseAnnouncementDate(null)).toBeNull()
  })
  it('labels the age like a classifieds site', () => {
    expect(announcementAge(new Date('2026-12-02T09:00:00Z'), now)).toBe('Aujourd’hui')
    expect(announcementAge(new Date('2026-12-01T09:00:00Z'), now)).toBe('Hier')
    expect(announcementAge(new Date('2026-11-29T09:00:00Z'), now)).toBe('Il y a 3 jours')
    expect(announcementAge(new Date('2026-11-10T09:00:00Z'), now)).toMatch(/^10 nov/)
  })
})

describe('announcement sorting', () => {
  const items = [{ id: 'a', price: 500, created_at: '2026-11-01 10:00:00' }, { id: 'b', price: null, created_at: '2026-12-01 10:00:00' }, { id: 'c', price: 100, created_at: '2026-11-15 10:00:00' }]
  const ids = (sort: Parameters<typeof sortAnnouncements>[1]) => sortAnnouncements(items, sort).map(i => i.id)
  it('shows the newest announcements first', () => expect(ids('recent')).toEqual(['b', 'c', 'a']))
  it('sorts by price and keeps announcements without a price last', () => {
    expect(ids('price-asc')).toEqual(['c', 'a', 'b'])
    expect(ids('price-desc')).toEqual(['a', 'c', 'b'])
  })
})

describe('photo gallery navigation', () => {
  it('wraps around at both ends', () => {
    expect(stepPhoto(0, 5, -1)).toBe(4)
    expect(stepPhoto(4, 5, 1)).toBe(0)
    expect(stepPhoto(2, 5, 1)).toBe(3)
    expect(stepPhoto(0, 0, 1)).toBe(0)
  })
})
