import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { nextPath } from '../auth/nextPath.js'
import { InkwellScrollComic } from '@/components/ui/inkwell-scroll-comic'
import { ScrambleText } from '@/components/ui/scramble-text'
import { WavyMarquee } from '@/components/ui/wavy-marquee'
import { GlassButton, glassClass } from '@/components/ui/glass-button'
import './landing.css'

const SLOGAN = 'Powerful tools for bold creators'
const YEAR = new Date().getFullYear()

// The ribbons carry the whole kit, not just the name.
const RIBBONS = [
  { words: ['CreatorKit', 'Hooks', 'Scripts', '7 days', 'Captions'], direction: 'up', duration: 30, left: '7%', rotate: -4 },
  { words: ['Repurpose', 'Hashtags', 'CreatorKit', 'Calendar', 'Reels'], direction: 'down', duration: 38, left: '27%', rotate: 3 },
  { words: ['Ideas', 'Shorts', 'CreatorKit', 'Brand voice', 'Posts'], direction: 'up', duration: 27, left: '71%', rotate: -3 },
  { words: ['Thumbnails', 'CreatorKit', 'Hooks', 'Weekly review', 'Scripts'], direction: 'down', duration: 34, left: '92%', rotate: 4 },
]

// Ribbon colours: soft, light vintage mustard cutouts (#B58B4D blended 40% into the parchment #F2E8D5)
// with deep charcoal type, matching the comic's palette.
const RIBBON_COLOR = '#CDB083'
const RIBBON_TEXT = '#17130F'

const FINAL_RIBBONS = [
  { words: ['Plan', 'Write', 'Caption', 'Schedule', 'Post'], direction: 'up', duration: 24, left: '6%', rotate: -5 },
  { words: ['CreatorKit', 'Bold', 'Every', 'Week'], direction: 'down', duration: 28, left: '94%', rotate: 5 },
]

// Module-level so the comic's effect is not restarted on every render.
const CAPTIONS = [
  'Chapter I. Every creator starts the same way: a blank feed and a Monday deadline.',
  'So you grab your phone and start walking.',
  'Then the idea turns up, usually from the side.',
  'CreatorKit turns that one idea into hooks, scripts and captions for the whole week.',
  'Step by step, the calendar fills itself. Even at night.',
  'Until one small red dot is all you can see. Hit record.',
]

const COMIC_IMAGES = {
  walk: '/comic/panel-walk.svg',
  face: '/comic/panel-face.svg',
  steps: '/comic/panel-steps.svg',
  moon: '/comic/moon.svg',
  hand: '/comic/inset-hand.svg',
  boot: '/comic/inset-boot.svg',
}

const KIT = [
  { n: '01', title: 'Weekly plan', text: 'Seven post ideas from your niche and goal, each with a hook, a short script and a call to action.' },
  { n: '02', title: 'Repurpose', text: 'Paste a video transcript or a blog post and get several ready posts cut from it.' },
  { n: '03', title: 'Captions & hashtags', text: 'Every post arrives with a caption and hashtags written for its platform.' },
  { n: '04', title: 'Calendar & reminders', text: 'Drop the week onto your calendar and get a nudge before each post goes out.' },
]

function Ribbons({ items, size }) {
  return items.map((r) => (
    <WavyMarquee
      key={r.left}
      words={r.words}
      direction={r.direction}
      duration={r.duration}
      size={size}
      color={RIBBON_COLOR}
      textColor={RIBBON_TEXT}
      className="lp-ribbon"
      style={{ left: r.left, ['--rot']: r.rotate + 'deg' }}
    />
  ))
}

export function LandingPage() {
  const { token, user } = useAuth()
  const studio = token ? nextPath(user) : null

  const primary = studio ? (
    <GlassButton as={Link} to={studio} variant="accent">Open your studio</GlassButton>
  ) : (
    <GlassButton as={Link} to="/register" variant="accent">Start creating</GlassButton>
  )

  return (
    <div className="lp">
      <section className="lp-hero" aria-labelledby="lp-title">
        <header className="lp-nav">
          <span className="lp-brand"><span className="lp-dot" aria-hidden="true" />CreatorKit</span>
          {studio ? (
            <GlassButton as={Link} to={studio} variant="ink" size="sm">Open app</GlassButton>
          ) : (
            <GlassButton as={Link} to="/login" variant="ink" size="sm">Log in</GlassButton>
          )}
        </header>

        <div className="lp-ribbons">
          <Ribbons items={RIBBONS} size={22} />
        </div>

        <div className="lp-card">
          <p className="lp-eyebrow">AI content studio</p>
          <h1 id="lp-title" className="lp-logo">
            <ScrambleText text="CreatorKit" loop delay={250} stagger={90} hold={3200} />
          </h1>
          <p className="lp-slogan">
            <ScrambleText text={SLOGAN} delay={1300} stagger={28} scramble={420} />
          </p>
          <p className="lp-sub">One idea in. A week of hooks, scripts, captions and a content calendar out.</p>
          <div className="lp-actions">
            {primary}
            <a className={glassClass('clear')} href="#story">See how it works</a>
          </div>
        </div>

        <a className="lp-hint" href="#story">
          <span>Scroll for the story</span>
          <span className="lp-hint-arrow" aria-hidden="true">↓</span>
        </a>
      </section>

      <section id="story" className="lp-story" aria-label="The CreatorKit story">
        <InkwellScrollComic
          scrollMode="page"
          height="100svh"
          name="CreatorKit"
          captions={CAPTIONS}
          images={COMIC_IMAGES}
          outro="Your whole week, before Monday."
          outroSub="CreatorKit · powerful tools for bold creators"
          cta={studio ? { label: 'Open your studio', href: studio } : { label: 'Start creating', href: '/register' }}
          ctaClassName={glassClass('ink', 'sm')}
        />
      </section>

      <section className="lp-kit" aria-labelledby="lp-kit-title">
        <p className="lp-eyebrow lp-eyebrow--ink">What's in the kit</p>
        <h2 id="lp-kit-title">Four tools. One week of content.</h2>
        <ul className="lp-kit-grid">
          {KIT.map((k) => (
            <li key={k.n} className="lp-kit-card">
              <span className="lp-kit-n">{k.n}</span>
              <h3>{k.title}</h3>
              <p>{k.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="lp-final" aria-label="Get started">
        <div className="lp-ribbons">
          <Ribbons items={FINAL_RIBBONS} size={20} />
        </div>
        <div className="lp-final-inner">
          <h2 className="lp-logo lp-logo--sm">
            <ScrambleText text="CreatorKit" loop stagger={90} hold={3600} />
          </h2>
          <p className="lp-slogan">{SLOGAN}</p>
          <div className="lp-actions">
            {primary}
            {!studio && <GlassButton as={Link} to="/login">Log in</GlassButton>}
          </div>
        </div>
        <footer className="lp-footer">© {YEAR} CreatorKit</footer>
      </section>
    </div>
  )
}
