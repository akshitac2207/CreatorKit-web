import { describe, expect, test } from 'vitest'
import { screen, within } from '@testing-library/react'
import { fullUser, renderApp } from '../test/utils.jsx'
import { scrambleCharState, scrambleCycleLength } from '../components/ui/scramble-text.tsx'
import { iscPageProgress } from '../components/ui/inkwell-scroll-comic.tsx'

describe('LandingPage', () => {
  test('a visitor sees the logo, the slogan and the way in', () => {
    renderApp('/')

    expect(screen.getByRole('heading', { level: 1, name: 'CreatorKit' })).toBeTruthy()
    expect(screen.getAllByText('Powerful tools for bold creators').length).toBeGreaterThan(0)

    const hero = screen.getByRole('region', { name: 'CreatorKit' })
    expect(within(hero).getByRole('link', { name: 'Start creating' }).getAttribute('href')).toBe('/register')
    expect(within(hero).getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login')
  })

  test('the comic tells the story in readable captions', () => {
    renderApp('/')

    const story = screen.getByRole('region', { name: 'The CreatorKit story' })
    expect(within(story).getByText(/blank feed and a Monday deadline/, { selector: '.isc-sr' })).toBeTruthy()
    expect(within(story).getByRole('link', { name: 'Start creating' }).getAttribute('href')).toBe('/register')
  })

  test('a signed-in creator is offered their studio instead of sign-up', () => {
    renderApp('/', { auth: { token: 'tok', user: fullUser } })

    const hero = screen.getByRole('region', { name: 'CreatorKit' })
    expect(within(hero).getByRole('link', { name: 'Open your studio' }).getAttribute('href')).toBe('/home')
    expect(within(hero).queryByRole('link', { name: 'Start creating' })).toBeNull()
  })
})

describe('scramble timing', () => {
  const o = { stagger: 100, scramble: 300, hold: 1000, loop: true }

  test('letters decode left to right, then break up from the right', () => {
    expect(scrambleCharState(0, 3, 0, o)).toBe('glyph')
    expect(scrambleCharState(2, 3, 0, o)).toBe('blank')
    expect(scrambleCharState(0, 3, 350, o)).toBe('char')
    // all settled at 500ms; the hold lasts until 1500ms, then the last letter goes first
    expect(scrambleCharState(2, 3, 1550, o)).toBe('glyph')
    expect(scrambleCharState(0, 3, 1550, o)).toBe('char')
    expect(scrambleCharState(0, 3, 5000, o)).toBe('blank')
    expect(scrambleCycleLength(3, o)).toBeGreaterThan(1500)
  })

  test('without loop a settled letter stays', () => {
    expect(scrambleCharState(0, 3, 99999, { ...o, loop: false })).toBe('char')
  })
})

describe('comic page scroll', () => {
  test('progress runs from 0 to 1 as the track scrolls past', () => {
    expect(iscPageProgress(100, 5000, 800)).toBe(0)
    expect(iscPageProgress(-2100, 5000, 800)).toBe(0.5)
    expect(iscPageProgress(-9000, 5000, 800)).toBe(1)
  })
})
