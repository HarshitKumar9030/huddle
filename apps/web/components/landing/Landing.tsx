'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react'
import { Map as MapIcon, Phone, MessageSquare, MapPin, Lock, Music2, Mic, FolderGit2 as Github, ArrowRight, Copy, Check } from 'lucide-react'
import BlurText from '@/components/vendor/reactbits/BlurText'
import Grainient from '@/components/vendor/reactbits/Grainient/Grainient'
import Magnet from '@/components/vendor/reactbits/Magnet/Magnet'
import ClickSpark from '@/components/vendor/reactbits/ClickSpark/ClickSpark'
import CountUp from '@/components/vendor/reactbits/CountUp/CountUp'
import RotatingText from '@/components/vendor/reactbits/RotatingText/RotatingText'
import { DUR, EASE, DIST, STAGGER } from '@huddle/ui/motion'
import { useDark } from '@/lib/theme'
import { ThemeToggle } from '@/components/ThemeToggle'
import { site } from '@/lib/site'
import s from './landing.module.css'

export interface LandingStats { rooms: number; seats: number; pods: number }
type Scene = 'campus' | 'meetings' | 'chat'

const REPO = 'https://github.com/HarshitKumar9030/huddle'
const SKY = ['#f7f3ec', '#e1e8fd', '#9fb4f6', '#2f5bea', '#1f1d3d']
const SKY_DARK = ['#0e0d1c', '#17162a', '#263063', '#3b63f0', '#8aa2ff']
const SCENES: { id: Scene; label: string; icon: React.ReactNode }[] = [
  { id: 'campus', label: 'Campus', icon: <MapIcon size={18} /> },
  { id: 'meetings', label: 'Meetings', icon: <Phone size={18} /> },
  { id: 'chat', label: 'Chat', icon: <MessageSquare size={18} /> },
]
const SCENE_MS = 6000
const sheet = (n: number) => `/avatars/v2/sheets/${n}.png`

// synthetic people only
const WALKERS = [
  { sheet: 12, row: 2, route: 'route-east', dur: '15s', delay: '-3s', name: 'Priya' },
  { sheet: 45, row: 1, route: 'route-west', dur: '19s', delay: '-11s', name: 'Tomás' },
  { sheet: 101, row: 3, route: 'route-north', dur: '13s', delay: '-6s', name: 'Mei' },
  { sheet: 230, row: 0, route: 'route-south', dur: '16s', delay: '-1s', name: 'Jonah' },
]
const CALL = [{ name: 'Priya', sheet: 12, speaking: true }, { name: 'Tomás', sheet: 45 }, { name: 'Mei', sheet: 101 }, { name: 'Ade', sheet: 6 }]
const CHAT = [
  { name: 'Mei', sheet: 101, text: 'anyone in the LeCun lab? need a second pair of eyes' },
  { name: 'Jonah', sheet: 230, text: 'walking over now' },
  { name: 'Priya', sheet: 12, text: 'saved you a desk by the window' },
]

const Face = ({ n, size }: { n: number; size: number }) => (
  <span aria-hidden="true" className={s.face} style={{ width: size, height: size, backgroundImage: `url(${sheet(n)})`, backgroundSize: `${(128 * size) / 34}px auto`, backgroundPosition: `${size / 34}px ${-size / 34}px` }} />
)

function CampusScene({ version }: { version: string }) {
  return (
    <>
      {WALKERS.map((w) => (
        <span key={w.name} className="walker" data-row={w.row} style={{ backgroundImage: `url(${sheet(w.sheet)})`, ['--route' as string]: w.route, ['--dur' as string]: w.dur, ['--delay' as string]: w.delay }}>
          <span className={s.tag}><i />{w.name}</span>
        </span>
      ))}
      <motion.div className={s.roomCard} initial={{ opacity: 0, y: DIST.base }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut, delay: 0.2 } }}>
        <MapPin size={14} aria-hidden="true" /> Main Gate · {version ? 'open now' : ''}
      </motion.div>
    </>
  )
}

function MeetingScene() {
  return (
    <>
      <motion.div className={s.dim} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: DUR.open } }} />
      <div className={s.tiles}>
        {CALL.map((p, i) => (
          <motion.figure key={p.name} className={s.tile} data-speaking={p.speaking || undefined}
            initial={{ opacity: 0, y: -DIST.base, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut, delay: 0.1 + i * STAGGER } }}>
            <Face n={p.sheet} size={44} />
            <figcaption>{p.speaking ? <span className="speak-bars" aria-hidden="true"><i /><i /><i /></span> : <Mic size={11} aria-hidden="true" />}{p.name}</figcaption>
          </motion.figure>
        ))}
      </div>
      <motion.div className={s.callPill} initial={{ opacity: 0, y: DIST.base }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut, delay: 0.3 } }}>
        <span className={s.faces}>{CALL.slice(0, 3).map((p) => <Face key={p.name} n={p.sheet} size={24} />)}</span>
        <span className={s.pillText}><b>4 on the call</b><small>Seminar room · you can hear it</small></span>
        <span className={s.join}><Phone size={13} aria-hidden="true" /> Join</span>
      </motion.div>
      <motion.div className={s.lockNote} initial={{ opacity: 0, x: DIST.base }} animate={{ opacity: 1, x: 0, transition: { duration: DUR.open, ease: EASE.smoothOut, delay: 0.5 } }}>
        <Lock size={13} aria-hidden="true" /> Staff meeting next door · invite only
      </motion.div>
    </>
  )
}

function ChatScene() {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setShown((n) => Math.min(CHAT.length, n + 1)), 900)
    return () => clearInterval(t)
  }, [])
  return (
    <>
      <motion.div className={s.dim} initial={{ opacity: 0 }} animate={{ opacity: 0.6, transition: { duration: DUR.open } }} />
      <motion.div className={s.chat} initial={{ opacity: 0, x: -DIST.panel }} animate={{ opacity: 1, x: 0, transition: { duration: DUR.panel, ease: EASE.smoothOut } }}>
        <div className={s.chatTabs}><span data-on>LeCun lab</span><span>Everyone</span></div>
        <ol>
          <AnimatePresence initial={false}>
            {CHAT.slice(0, shown).map((m) => (
              <motion.li key={m.text} initial={{ opacity: 0, y: DIST.swap }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}>
                <Face n={m.sheet} size={26} />
                <p><b>{m.name}</b>{m.text}</p>
              </motion.li>
            ))}
          </AnimatePresence>
          {shown < CHAT.length && <li className={s.typing} aria-hidden="true"><i /><i /><i /></li>}
        </ol>
      </motion.div>
      <motion.div className={s.musicChip} initial={{ opacity: 0, y: DIST.base }} animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut, delay: 0.4 } }}>
        <Music2 size={14} aria-hidden="true" /> Lo-fi in the lounge
      </motion.div>
    </>
  )
}

/** The campus in a frame, with a tab for each part of the product. Plays through on its own until clicked. */
function Showcase({ version }: { version: string | null }) {
  const dark = useDark()
  const reduce = useReducedMotion()
  const [scene, setScene] = useState<Scene>('campus')
  const [auto, setAuto] = useState(true)
  const [hover, setHover] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.4 })
  const playing = auto && !hover && inView && !reduce
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setScene((c) => SCENES[(SCENES.findIndex((x) => x.id === c) + 1) % SCENES.length]!.id), SCENE_MS)
    return () => clearTimeout(t)
  }, [playing, scene])
  return (
    <div className={s.showcase} ref={ref} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <figure className={s.frame} aria-label="A preview of the campus">
        <Grainient key={dark ? 'night' : 'day'} colors={dark ? SKY_DARK : SKY} lightMode={!dark} type="linear" angle={135} bands={1} speed={0.4} flow={0.7} silk={0.55} softness={1} grainAmount={0.04} className={s.sky} />
        <div className={`arrival-stage ${s.screen}`}>
          {version && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/campus/${version}/arrival.png`} alt="" className="arrival-img" />
          )}
          <AnimatePresence mode="wait">
            <motion.div key={scene} className={s.layer} exit={{ opacity: 0, transition: { duration: DUR.close, ease: EASE.smoothOut } }}>
              {scene === 'campus' && <CampusScene version={version ?? ''} />}
              {scene === 'meetings' && <MeetingScene />}
              {scene === 'chat' && <ChatScene />}
            </motion.div>
          </AnimatePresence>
        </div>
      </figure>
      <div className={s.tabs} role="tablist" aria-label="What Huddle does">
        {SCENES.map((x) => (
          <button key={x.id} role="tab" aria-selected={scene === x.id} className={s.tab} onClick={() => { setScene(x.id); setAuto(false) }} data-sfx="switch">
            {scene === x.id && (
              <motion.span layoutId="landing-tab" className={s.tabPill} transition={{ duration: DUR.open, ease: EASE.smoothOut }}>
                {playing && <motion.span key={scene} className={s.tabTimer} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: SCENE_MS / 1000, ease: 'linear' }} />}
              </motion.span>
            )}
            <span className={s.tabLabel}>{x.icon}{x.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

const FEATURES = [
  { icon: <MapPin size={20} />, title: 'Start where you left off', text: 'Pick a desk once and Huddle seats you there every time. If someone beat you to it, you get the nearest free seat in the same room.' },
  { icon: <Phone size={20} />, title: 'Every room has its own call', text: 'Start a call in any room, or hear the one already running as you walk in. Leave the room and you leave the call.' },
  { icon: <Lock size={20} />, title: 'Private when it needs to be', text: 'Staff can hold invite-only meetings. Everyone else in the room sees one is on, and hears nothing.' },
  { icon: <Music2 size={20} />, title: 'Music when it’s quiet', text: 'Admins give a room a soundtrack from YouTube or Spotify. It steps aside the moment a meeting starts.' },
  { icon: <MessageSquare size={20} />, title: 'Chat that keeps up', text: 'Talk to your room, your call or the whole campus. Messages land instantly, never on a refresh.' },
  { icon: <Mic size={20} />, title: 'Nothing on until you say so', text: 'Microphone and camera stay off until you click them, and one stray key never unmutes you.' },
]

function Reveal({ children, i = 0, className }: { children: React.ReactNode; i?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: DIST.reveal }} whileInView={{ opacity: 1, y: 0, transition: { duration: DUR.reveal, ease: EASE.smoothOut, delay: Math.min(i * STAGGER, 0.24) } }} viewport={{ once: true, amount: 0.3 }}>
      {children}
    </motion.div>
  )
}

function CopyLine({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" className={s.copy} onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1600) }) }} data-sfx="copy" aria-label={`Copy: ${text}`}>
      <code>{text}</code>
      <span className="icon-swap" key={done ? 'y' : 'n'}>{done ? <Check size={16} /> : <Copy size={16} />}</span>
    </button>
  )
}

export function Landing({ dev, version, stats }: { dev: boolean; version: string | null; stats: LandingStats | null }) {
  const dark = useDark()
  const cta = dev ? (
    <Magnet magnetStrength={4} maxOffset={10} padding={60}>
      <Link href="/campus" className={`btn btn-accent ${s.cta}`} data-testid="enter-campus" data-sfx="open">
        Enter campus <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </Magnet>
  ) : (
    <span className={`btn ${s.cta}`} aria-disabled="true">Sign-in opens soon</span>
  )
  return (
    <ClickSpark sparkColor={dark ? '#8aa2ff' : '#2f5bea'} sparkSize={9} sparkRadius={22} sparkCount={7} sparkWidth={1.6} duration={420} className={s.page}>
      <header className={s.nav}>
        <Link href="/" className={s.brand} aria-label="Huddle home">
          <span className={s.mark} aria-hidden="true"><Face n={6} size={30} /></span>
          huddle
        </Link>
        <span className={s.org}><i aria-hidden="true" />{site.org}</span>
        <nav className={s.links} aria-label="Sections">
          <a href="#features">Features</a>
          <a href="#open-source">Open source</a>
          <a href={REPO} target="_blank" rel="noreferrer">GitHub</a>
        </nav>
        <div className={s.navEnd}>
          <ThemeToggle className={`icon-btn ${s.themeBtn}`} />
          {dev && <Link href="/campus" className={`btn btn-accent ${s.navCta}`} data-sfx="open">Enter campus</Link>}
        </div>
      </header>

      <main>
        <section className={s.hero}>
          <div className={s.copyCol}>
            <h1 className={s.title} aria-label="A campus you can walk into">
              <BlurText text="A campus you can walk into" animateBy="words" direction="bottom" delay={70} stepDuration={0.25} trigger="load" className={s.titleText} />
            </h1>
            <p className={s.rotate} aria-label="Walk into a lecture, a study group, a focus pod or a conversation.">
              <span aria-hidden="true">Walk into a</span>
              <RotatingText
                aria-hidden="true"
                texts={['lecture', 'study group', 'focus pod', 'conversation']}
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
            <p className={s.lede}>
              Huddle is an open-source virtual campus. Sit down next to someone to talk, step into a room to join its meeting, and keep the conversation going in chat. No links to send, no calendar to check.
            </p>
            <div className={s.actions}>
              {cta}
              <a className={`btn btn-ghost ${s.ghost}`} href={REPO} target="_blank" rel="noreferrer"><Github size={18} aria-hidden="true" /> Read the code</a>
            </div>
            {stats && (
              <ul className={s.stats} aria-label={`${site.org} campus at a glance`}>
                {[{ n: stats.rooms, l: 'rooms' }, { n: stats.seats, l: 'seats' }, { n: stats.pods, l: 'focus pods' }].map((x, i) => (
                  <li key={x.l}>
                    <CountUp to={x.n} from={0} duration={1.1} delay={0.3 + i * 0.08} trigger="view" className={s.statN} />
                    <span>{x.l}</span>
                  </li>
                ))}
                <li className={s.statNote}><span>MIT licensed</span><span>Runs on your own servers</span></li>
              </ul>
            )}
          </div>
          <Showcase version={version} />
        </section>

        <section id="features" className={s.features} aria-labelledby="features-title">
          <Reveal><h2 id="features-title" className={s.h2}>Everything a hallway does, minus the commute</h2></Reveal>
          <div className={s.grid}>
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} i={i} className={s.card}>
                <span className={s.cardIcon} aria-hidden="true">{f.icon}</span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="open-source" className={s.oss} aria-labelledby="oss-title">
          <Reveal className={s.ossCard}>
            <div>
              <h2 id="oss-title" className={s.h2}>Yours to run</h2>
              <p>The code is MIT licensed and the campus art is CC BY 4.0. Bring your own organisation name, rooms and people; run it on a laptop for a pilot or on your own servers for everyone.</p>
              <a className={`btn ${s.ossBtn}`} href={REPO} target="_blank" rel="noreferrer"><Github size={18} aria-hidden="true" /> HarshitKumar9030/huddle</a>
            </div>
            <div className={s.terminal} aria-label="Run it locally">
              <CopyLine text="pnpm infra:up" />
              <CopyLine text="pnpm dev" />
              <p>Then open localhost:3100. Mail goes to a local inbox, calls to a local media server, and nothing leaves your machine.</p>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className={s.footer}>
        <span>huddle · {site.org}</span>
        <span>Synthetic people in every preview.</span>
      </footer>
    </ClickSpark>
  )
}
