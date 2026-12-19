'use client'
import { useState } from 'react'
import styles from './welcome.module.css'
import Link from 'next/link'
import BlurText from '@/components/vendor/reactbits/BlurText'
import Grainient from '@/components/vendor/reactbits/Grainient/Grainient'
import RotatingText from '@/components/vendor/reactbits/RotatingText/RotatingText'
import Magnet from '@/components/vendor/reactbits/Magnet/Magnet'
import ShinyText from '@/components/vendor/reactbits/ShinyText/ShinyText'
import ClickSpark from '@/components/vendor/reactbits/ClickSpark/ClickSpark'
import CountUp from '@/components/vendor/reactbits/CountUp/CountUp'
import { DUR } from '@huddle/ui/motion'
import { useDark } from '@/lib/theme'
import { ThemeToggle } from '@/components/ThemeToggle'
import { site } from '@/lib/site'

// one accent: paper → soft blue → accent blue → ink
const SKY = ['#f7f3ec', '#e1e8fd', '#9fb4f6', '#2f5bea', '#1f1d3d']
// night: ink → deep blue → accent blue → soft periwinkle
const SKY_DARK = ['#0e0d1c', '#17162a', '#263063', '#3b63f0', '#8aa2ff']

// synthetic students strolling the gate plaza: they keep to the paved paths
const WALKERS = [
  { sheet: 12, row: 2, route: 'route-east', dur: '15s', delay: '-3s', say: 'hi!', sayDelay: '0s' },
  { sheet: 45, row: 1, route: 'route-west', dur: '19s', delay: '-11s', say: 'lecture in 5', sayDelay: '-2.4s' },
  { sheet: 101, row: 3, route: 'route-north', dur: '13s', delay: '-6s', say: 'pod 2?', sayDelay: '-4.8s' },
  { sheet: 230, row: 0, route: 'route-south', dur: '16s', delay: '-1s', say: 'brb, coffee', sayDelay: '-1.2s' },
]

const GREETINGS = ['Hey, you made it!', 'Saved you a seat!', 'Meet at the fountain?', 'Coffee first?']

function WelcomeCrew() {
  const [turn, setTurn] = useState(0)
  return (
    <button type="button" className={styles.crew} onClick={() => setTurn(t => t + 1)} aria-label="Say hi to the campus crew">
      {[6, 4, 5].map((sheet, i) => (
        <span key={sheet} className={styles.student} aria-hidden="true" data-speaking={turn % 3 === i}
          style={{ backgroundImage: `url(/avatars/v2/sheets/${sheet}.png)` }} />
      ))}
      <span className={styles.reply} key={turn} aria-live="polite">{GREETINGS[turn % GREETINGS.length]}</span>
    </button>
  )
}

export interface ArrivalStats { rooms: number; seats: number; pods: number }

export function ArrivalHero({ dev, version, stats }: { dev: boolean; version: string | null; stats: ArrivalStats | null }) {
  const dark = useDark()
  return (
    <ClickSpark sparkColor={dark ? '#8aa2ff' : '#2f5bea'} sparkSize={9} sparkRadius={22} sparkCount={7} sparkWidth={1.6} duration={420} className="arrival-spark">
      <div className="arrival-theme"><ThemeToggle /></div>
      <main className="arrival">
        <section className="arrival-copy">
          {version && <WelcomeCrew />}
          <h1 className={`arrival-title ${styles.heading}`} aria-label={site.org}>
            <BlurText text={site.org} animateBy="words" direction="bottom" delay={80} stepDuration={0.25} trigger="load" className="arrival-title-text" />
          </h1>
          <p className="arrival-rotate" aria-label="Walk into a lecture, a conversation, a focus pod or a study group.">
            <span aria-hidden="true">Walk into a</span>
            <RotatingText
              aria-hidden="true"
              texts={['conversation', 'lecture', 'focus pod', 'study group', 'lounge']}
              effect="blur"
              blur={2}
              rotationInterval={2400}
              staggerDuration={0.02}
              staggerFrom="first"
              splitBy="characters"
              transition={{ duration: DUR.open, ease: [0.22, 1, 0.36, 1] }}
              mainClassName="arrival-rotate-word"
            />
          </p>
          <p className="arrival-lede">
            Grab a desk, find your friends, or take the scenic route to class. There’s a ping-pong table in the lounge.
          </p>
          <div className="arrival-actions">
            {dev ? (
              <Magnet magnetStrength={4} maxOffset={10} padding={60}>
                <Link href="/campus" className="btn btn-accent arrival-cta" data-testid="enter-campus" data-sfx="open">
                  Enter campus
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </Link>
              </Magnet>
            ) : (
              <span className="btn" aria-disabled="true">Sign-in is not set up yet</span>
            )}
            {dev && (
              <ShinyText color={dark ? '#aeabc9' : '#5d5a78'} shineColor={dark ? '#8aa2ff' : '#2f5bea'} speed={3.2} delay={1.5} className="arrival-note">
                Local preview · No account needed
              </ShinyText>
            )}
          </div>
          {stats && (
            <ul className="arrival-stats" aria-label="Campus at a glance">
              {[
                { n: stats.rooms, label: 'rooms' },
                { n: stats.seats, label: 'seats' },
                { n: stats.pods, label: 'focus pods' },
              ].map((s, i) => (
                <li key={s.label}>
                  <CountUp to={s.n} from={0} duration={1.1} delay={0.3 + i * 0.08} trigger="view" className="arrival-stat-n" />
                  <span className="arrival-stat-l">{s.label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <figure className="arrival-art" aria-hidden="true">
          <Grainient key={dark ? 'night' : 'day'} colors={dark ? SKY_DARK : SKY} lightMode={!dark} type="linear" angle={135} bands={1} speed={0.4} flow={0.7} silk={0.55} softness={1} grainAmount={0.04} className="arrival-sky" />
          <div className="arrival-stage">
            {version && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/campus/${version}/arrival.png`} alt="" className="arrival-img" />
            )}
            {version && WALKERS.map((w, i) => (
              <span
                key={i}
                className="walker"
                data-row={w.row}
                style={{ backgroundImage: `url(/avatars/v2/sheets/${w.sheet}.png)`, ['--route' as string]: w.route, ['--dur' as string]: w.dur, ['--delay' as string]: w.delay }}
              >
                <span className="walker-say" style={{ ['--say-delay' as string]: w.sayDelay }}>{w.say}</span>
              </span>
            ))}
          </div>
        </figure>

      </main>
    </ClickSpark>
  )
}
