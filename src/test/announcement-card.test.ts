import { describe, expect, it } from 'vitest'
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
