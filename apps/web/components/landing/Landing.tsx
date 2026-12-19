'use client'
import { useId, useMemo, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, MotionConfig, useScroll, useTransform } from 'motion/react'
import { PikaIcon } from '@pikaicons/react'
import {
  MapIcon,
  VideoCallIcon,
  ChatIcon,
  MapPinIcon,
  LockCloseIcon,
  MusicBeamNoteIcon,
  MicOnIcon,
  GithubIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ExternalLinkSquareIcon,
  MultipleCrossCancelIcon,
  SunIcon,
  MoonIcon,
  PlusIcon,
} from '@pikaicons/core-free'
import { switchTheme } from '@/lib/theme-wipe'
import StarBorder from '@/components/vendor/reactbits/StarBorder/StarBorder'
import PixelTransition from '@/components/vendor/reactbits/PixelTransition/PixelTransition'
import PixelCard from '@/components/vendor/reactbits/PixelCard/PixelCard'
import dynamic from 'next/dynamic'
import BlurText from '@/components/vendor/reactbits/BlurText'
import ClickSpark from '@/components/vendor/reactbits/ClickSpark/ClickSpark'
import CountUp from '@/components/vendor/reactbits/CountUp/CountUp'
import { DUR, EASE, DIST, STAGGER } from '@huddle/ui/motion'
import { useDark } from '@/lib/theme'

import { site } from '@/lib/site'
import s from './landing.module.css'

export interface LandingStats {
  rooms: number
  seats: number
  pods: number
}
type Scene = 'campus' | 'meetings' | 'chat'

const PixelSnow = dynamic(() => import('@/components/vendor/reactbits/PixelSnow/PixelSnow'), { ssr: false })
const LiquidDrag = dynamic(() => import('@/components/vendor/reactbits/LiquidDrag/LiquidDrag'))
const REPO = 'https://github.com/HarshitKumar9030/huddle'
const SCENES: { id: Scene; label: string; icon: React.ReactNode }[] = [
  { id: 'campus', label: 'Campus', icon: <PikaIcon icon={MapIcon} size={18} /> },
  { id: 'meetings', label: 'Meetings', icon: <PikaIcon icon={VideoCallIcon} size={18} /> },
  { id: 'chat', label: 'Chat', icon: <PikaIcon icon={ChatIcon} size={18} /> },
]
const sheet = (n: number) => `/avatars/v2/sheets/${n}.png`

// synthetic people only
const CALL = [
  { name: 'Priya', sheet: 12, speaking: true },
  { name: 'Tomás', sheet: 45 },
  { name: 'Mei', sheet: 101 },
  { name: 'Ade', sheet: 6 },
]
const CHAT = [
  { name: 'Mei', sheet: 101, text: 'Anyone in LeCun? I could use a second pair of eyes.' },
  { name: 'Jonah', sheet: 230, text: 'Walking over now.' },
  { name: 'Priya', sheet: 12, text: 'Saved you a desk by the window.' },
]

const Face = ({ n, size }: { n: number; size: number }) => (
  <span
    aria-hidden="true"
    className={s.face}
    style={{
      width: size,
      height: size,
      backgroundImage: `url(${sheet(n)})`,
      backgroundSize: `${(128 * size) / 34}px auto`,
      backgroundPosition: `${size / 34}px ${-size / 34}px`,
    }}
  />
)

function MeetingScene() {
  return (
    <>
      <motion.div
        className={s.dim}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: DUR.open } }}
      />
      <div className={s.tiles}>
        {CALL.map((p, i) => (
          <motion.figure
            key={p.name}
            className={s.tile}
            data-speaking={p.speaking || undefined}
            initial={{ opacity: 0, y: -DIST.base, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: DUR.open, ease: EASE.smoothOut, delay: i * STAGGER },
            }}
          >
            <Face n={p.sheet} size={44} />
            <figcaption>
              {p.speaking ? (
                <span className="speak-bars" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <PikaIcon icon={MicOnIcon} size={11} aria-hidden="true" />
              )}
              {p.name}
            </figcaption>
          </motion.figure>
        ))}
      </div>
      <motion.div
        className={s.callPill}
        initial={{ opacity: 0, y: DIST.base }}
        animate={{
          opacity: 1,
          y: 0,
          transition: { duration: DUR.open, ease: EASE.smoothOut, delay: 4 * STAGGER },
        }}
      >
        <span className={s.faces}>
          {CALL.slice(0, 3).map((p) => (
            <Face key={p.name} n={p.sheet} size={24} />
          ))}
        </span>
        <span className={s.pillText}>
          <b>4 on the call</b>
          <small>LeCun · Room call</small>
        </span>
        <span className={s.join}>
          <PikaIcon icon={VideoCallIcon} size={13} aria-hidden="true" /> Live
        </span>
      </motion.div>
      <motion.div
        className={s.lockNote}
        initial={{ opacity: 0, x: DIST.base }}
        animate={{
          opacity: 1,
          x: 0,
          transition: { duration: DUR.open, ease: EASE.smoothOut, delay: 5 * STAGGER },
        }}
      >
        <PikaIcon icon={LockCloseIcon} size={13} aria-hidden="true" /> Staff meeting next door · invite only
      </motion.div>
    </>
  )
}

function ChatScene() {
  const [shown, setShown] = useState(1)
  useEffect(() => {
    if (shown >= CHAT.length) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(CHAT.length)
      return
    }
    const timer = setTimeout(() => setShown(shown + 1), 750)
    return () => clearTimeout(timer)
  }, [shown])
  return (
    <>
      <motion.div
        className={s.dim}
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.6, transition: { duration: DUR.open } }}
      />
      <motion.div
        className={s.chat}
        initial={{ opacity: 0, x: -DIST.panel }}
        animate={{ opacity: 1, x: 0, transition: { duration: DUR.panel, ease: EASE.smoothOut } }}
      >
        <div className={s.chatTabs}>
          <span data-on>LeCun</span>
          <span>Campus</span>
        </div>
        <ol>
          <AnimatePresence initial={false}>
            {CHAT.slice(0, shown).map((m) => (
              <motion.li
                key={m.text}
                initial={{ opacity: 0, y: DIST.swap }}
                animate={{ opacity: 1, y: 0, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
              >
                <Face n={m.sheet} size={26} />
                <p>
                  <b>{m.name}</b>
                  {m.text}
                </p>
              </motion.li>
            ))}
          </AnimatePresence>
          {shown < CHAT.length && (
            <li className={s.typing} aria-hidden="true">
              <i />
              <i />
              <i />
            </li>
          )}
        </ol>
      </motion.div>
    </>
  )
}

function Showcase() {
  const [scene, setScene] = useState<Scene>('campus')
  const [wipe, setWipe] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const preview = (large: boolean) => (
    <div className={s.showcase}>
      <div className={s.tabs}>
        <div className={s.segment} role="group" aria-label="Campus previews">
          {SCENES.map((x) => (
            <button
              type="button"
              key={x.id}
              aria-pressed={scene === x.id}
              className={s.tab}
              onClick={() => {
                if (scene !== x.id) {
                  setScene(x.id)
                  setWipe((value) => !value)
                }
              }}
              data-sfx="switch"
            >
              {scene === x.id && (
                <motion.span
                  layoutId={large ? 'expanded-tab' : 'preview-tab'}
                  className={s.tabPill}
                  transition={{ duration: DUR.open, ease: EASE.smoothOut }}
                />
              )}
              <span className={s.tabLabel}>
                {x.icon}
                {x.label}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className={s.expand}
          aria-label={large ? 'Close preview' : 'Expand preview'}
          onClick={() => (large ? dialog.current?.close() : dialog.current?.showModal())}
        >
          {large ? (
            <PikaIcon icon={MultipleCrossCancelIcon} size={19} />
          ) : (
            <PikaIcon icon={ExternalLinkSquareIcon} size={18} />
          )}
        </button>
      </div>
      <div className={s.screen}>
        <picture>
          <source media="(max-width:600px)" srcSet="/landing/scene-358.webp" />
          <img
            src="/landing/scene-1280.webp"
            alt="Illustration of students meeting by the lotus fountain"
            fetchPriority="high"
          />
        </picture>
        <AnimatePresence mode="wait">
          <motion.div key={scene} className={s.layer} exit={{ opacity: 0, transition: { duration: DUR.close } }}>
            {scene === 'meetings' && <MeetingScene />}
            {scene === 'chat' && <ChatScene />}
          </motion.div>
        </AnimatePresence>
        <div aria-hidden="true" className={s.wipe}>
          <PixelTransition
            active={wipe}
            firstContent={null}
            secondContent={null}
            pattern="wipe"
            pixelAnimation="fade"
            pixelColor="#8eb5ff"
            animationStepDuration={DUR.close}
            gridSize={38}
            aspectRatio="auto"
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </div>
    </div>
  )
  return (
    <MotionConfig reducedMotion="user">
      {preview(false)}
      <dialog
        ref={dialog}
        aria-label="Expanded campus preview"
        className={s.dialog}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        {preview(true)}
      </dialog>
    </MotionConfig>
  )
}

const FEATURES = [
  {
    icon: <PikaIcon icon={MapPinIcon} size={20} />,
    title: 'Start where you left off',
    text: 'Pick a desk once and Huddle seats you there every time. If someone beat you to it, you get the nearest free seat in the same room.',
  },
  {
    icon: <PikaIcon icon={VideoCallIcon} size={20} />,
    title: 'Every room has its own call',
    text: 'Start a call in any room, or hear the one already running as you walk in. Leave the room and you leave the call.',
  },
  {
    icon: <PikaIcon icon={LockCloseIcon} size={20} />,
    title: 'Private when it needs to be',
    text: 'Staff can hold invite-only meetings. Everyone else in the room sees one is on, and hears nothing.',
  },
  {
    icon: <PikaIcon icon={MusicBeamNoteIcon} size={20} />,
    title: 'Music when it’s quiet',
    text: 'Admins give a room a soundtrack from YouTube or Spotify. It steps aside the moment a meeting starts.',
  },
  {
    icon: <PikaIcon icon={ChatIcon} size={20} />,
    title: 'Chat that keeps up',
    text: 'Talk to your room, your call or the whole campus. Messages land instantly, never on a refresh.',
  },
  {
    icon: <PikaIcon icon={MicOnIcon} size={20} />,
    title: 'Nothing on until you say so',
    text: 'Microphone and camera stay off until you click them, and one stray key never unmutes you.',
  },
]

function Reveal({ children, i = 0, className }: { children: React.ReactNode; i?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: DIST.reveal }}
      whileInView={{
        opacity: 1,
        y: 0,
        transition: { duration: DUR.reveal, ease: EASE.smoothOut, delay: Math.min(i * STAGGER, 0.24) },
      }}
      viewport={{ once: true, amount: 0.3 }}
    >
      {children}
    </motion.div>
  )
}

const spaces = [
  {
    title: 'Innovation Lab',
    slug: 'innovation-lab',
    background: '#bad8ff',
    headline: 'Meet between classes.',
    alt: 'Sofas and a ping-pong table in the student lounge.',
    description:
      'Take a break in the lounge. Meet friends by the ping-pong table or settle into a sofa and catch up over a room call.',
  },
  {
    title: 'LeCun',
    slug: 'leighton',
    background: '#ffdbad',
    headline: 'Build alongside your cohort.',
    alt: 'Rows of workstations in LeCun.',
    description:
      'Pick a desk in LeCun, Bengio or Hinton. Each builder room seats 100 students, so the whole class can work together.',
  },
  {
    title: 'Focus Pod',
    slug: 'focus-pod-1',
    background: '#c2e7d9',
    headline: 'Find a quieter desk.',
    alt: 'A small study room with individual desks.',
    description:
      'Choose one of four 30-seat pods for a study session. Use room chat for quick questions while your microphone stays off.',
  },
  {
    title: 'Neural Lab',
    slug: 'neural-lab',
    background: '#d9cefc',
    headline: 'Compare experiment results.',
    alt: 'Computer stations in the Neural Lab.',
    description:
      'Gather your project group around the lab desks. Talk through a training run and leave your notes in room chat.',
  },
  {
    title: 'Makers Lab',
    slug: 'makers-lab',
    background: '#ffcfc5',
    headline: 'Show your working prototype.',
    alt: 'Workbenches in the Makers Lab.',
    description:
      'Bring your team to a workbench, post a demo link in the room and collect feedback as you walk through the build.',
  },
]
function Tour({ version }: { version: string }) {
  const [index, setIndex] = useState(0)
  const items = useMemo(
    () =>
      spaces.map((space) => ({ ...space, image: `/campus/${version}/rooms/${space.slug}.png`, color: '#142448' })),
    [version],
  )
  const space = spaces[index]
  return (
    <section className={s.tour} id="tour" aria-labelledby="tour-title">
      <div>
        <h2 id="tour-title" className={s.h2}>
          Explore campus
        </h2>
        <div className={s.caption} key={space.slug}>
          <span>
            0{index + 1} / 0{spaces.length} · {space.title}
          </span>
          <h3>{space.headline}</h3>
          <p>{space.description}</p>
        </div>
      </div>
      <div className={s.slider}>
        <LiquidDrag
          items={items}
          onIndexChange={setIndex}
          duration={0.58}
          distortion={0.7}
          dispersion={0.35}
          titleSize={0.76}
          fontFamily="Nunito, sans-serif"
          fontWeight={900}
          ariaLabel="Campus rooms"
        />
      </div>
    </section>
  )
}
const questions = [
  [
    'How do I get around?',
    'Use the arrow keys or WASD to walk. Open the map to see where you are and find the next room.',
  ],
  [
    'Can people hear me when I walk in?',
    'Your microphone and camera start off. Join a room call and turn on the devices you want to use.',
  ],
  [
    'Who can read my messages?',
    'Room chat is for people in that room. Call messages reach the participants in your current call. Choose Campus to post to everyone.',
  ],
  [
    'Can I host Huddle for my school?',
    'Yes. The setup guide on GitHub covers the local services and app. Set NEXT_PUBLIC_HUDDLE_ORG_NAME to your school’s name and use the included Zenith campus to get started.',
  ],
]
function Question({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={s.question}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {question}
        <PikaIcon icon={PlusIcon} size={20} />
      </button>
      <div id={id} className={s.answer} aria-hidden={!open}>
        <div>
          <p>{answer}</p>
        </div>
      </div>
    </div>
  )
}

function ThemeSwitch({ dark }: { dark: boolean }) {
  return (
    <button
      type="button"
      className={`icon-btn ${s.themeBtn}`}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={switchTheme}
    >
      <span>
        <PikaIcon icon={SunIcon} size={20} />
        <PikaIcon icon={MoonIcon} size={20} />
      </span>
    </button>
  )
}
export function Landing({
  dev,
  stats,
  version,
}: {
  dev: boolean
  version: string | null
  stats: LandingStats | null
}) {
  const dark = useDark()
  const { scrollY } = useScroll()
  const starsY = useTransform(scrollY, [0, 540], [0, 86])
  const previewScale = useTransform(scrollY, [0, 440], [0.97, 1])
  const crewY = useTransform(scrollY, [0, 170], [0, -24])
  const cta = dev ? (
    <StarBorder
      as={Link}
      href="/campus"
      radius={27}
      color="#568dff"
      thickness={2}
      className={s.cta}
      data-testid="enter-campus"
      data-sfx="open"
    >
      Enter campus <PikaIcon icon={ArrowRightIcon} size={18} aria-hidden="true" />
    </StarBorder>
  ) : (
    <span className={`btn ${s.cta}`} aria-disabled="true">
      Sign-in opens soon
    </span>
  )
  return (
    <ClickSpark
      sparkColor={dark ? '#8aa2ff' : '#2f5bea'}
      sparkSize={9}
      sparkRadius={22}
      sparkCount={7}
      sparkWidth={1.6}
      duration={420}
      className={s.page}
    >
      <header id="top" className={s.nav}>
        <Link href="/" className={s.brand} aria-label="Huddle home">
          <span className={s.mark} aria-hidden="true">
            <Face n={2} size={46} />
          </span>
          huddle
        </Link>
        <nav className={s.links} aria-label="Sections">
          {version && <a href="#tour">Tour</a>}
          <a href="#features">Features</a>
          <a href="#faq">FAQ</a>
          <a href={REPO} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
        <div className={s.navEnd}>
          <ThemeSwitch dark={dark} />
          {dev && (
            <Link href="/campus" className={`btn btn-accent ${s.navCta}`} data-sfx="open">
              Enter campus
            </Link>
          )}
        </div>
      </header>

      <main>
        <section className={s.hero}>
          <div className={s.copyCol}>
            <div className={s.sky} aria-hidden="true">
              <PixelSnow
                className={s.snow}
                density={0.16}
                variant="square"
                speed={0.32}
                opacity={0.44}
                pixelSize={2}
                wind={0.1}
                dpr={1}
                mouseInteraction={false}
              />
              <motion.div className={s.stars} style={{ y: starsY }}>
                {Array.from({ length: 8 }, (_, i) => (
                  <i key={i} />
                ))}
              </motion.div>
            </div>
            <div className={s.lights} aria-hidden="true">
              {[0, 1].map((side) => (
                <svg key={side} viewBox="0 0 320 84">
                  <path d="M-4 7 Q160 99 324 7" fill="none" stroke="#627697" strokeWidth="2" />
                  {Array.from({ length: 10 }, (_, i) => {
                    const t = (i + 0.5) / 10
                    const color = ['#ff645c', '#ffd26a', '#65e1a7', '#ffdf95'][(i + side) % 4]
                    return (
                      <g
                        key={i}
                        transform={`translate(${-4 + 328 * t} ${7 + 184 * t * (1 - t)}) rotate(${(t - 0.5) * 42})`}
                      >
                        <path fill="#405477" d="M-3 0h6v6h-6z" />
                        <path style={{ color }} fill="currentColor" d="M-4 5h8v3h2v7H4v3h-8v-3h-2V8h2z" />
                        <path fill="#fffbd8" d="M-3 8h3v5h-3z" />
                      </g>
                    )
                  })}
                </svg>
              ))}
            </div>
            <motion.div style={{ y: crewY }} className={s.crew} aria-hidden="true">
              {[5, 2, 6].map((n) => (
                <span key={n} style={{ backgroundImage: `url(${sheet(n)})` }} />
              ))}
            </motion.div>
            <h1 className={s.title} aria-label="Your campus, one click away.">
              <BlurText
                text="Your campus,"
                animateBy="words"
                direction="bottom"
                delay={40}
                stepDuration={DUR.open}
                trigger="load"
                className={s.titleText}
              />
              <BlurText
                text="one click away."
                animateBy="words"
                direction="bottom"
                delay={40}
                stepDuration={DUR.open}
                trigger="load"
                className={s.titleText}
              />
            </h1>
            <p className={s.lede}>
              Meet classmates, join a room call, or find a quiet desk on a shared virtual campus.
            </p>
            <div className={s.actions}>
              {cta}
              <StarBorder
                as="a"
                color="#ffffff"
                borderColor="#ffffff26"
                thickness={2}
                radius={27}
                className={s.ghost}
                href={REPO}
                target="_blank"
                rel="noreferrer"
              >
                <PikaIcon icon={GithubIcon} size={18} aria-hidden="true" /> GitHub
              </StarBorder>
            </div>
          </div>
          <motion.div className={s.previewZoom} style={{ scale: previewScale }}>
            <Showcase />
          </motion.div>
          {stats && (
            <ul className={s.stats} aria-label={`${site.org} campus at a glance`}>
              {[
                { n: stats.rooms, l: 'rooms' },
                { n: stats.seats, l: 'seats' },
                { n: stats.pods, l: 'focus pods' },
              ].map((x, i) => (
                <motion.li
                  key={x.l}
                  initial={{ opacity: 0, y: DIST.base }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: DUR.panel, delay: i * DUR.micro, ease: EASE.smoothOut }}
                >
                  <CountUp
                    to={x.n}
                    from={0}
                    duration={1.1}
                    delay={i * DUR.micro}
                    trigger="view"
                    className={s.statN}
                  />
                  <span>{x.l}</span>
                </motion.li>
              ))}
              <li className={s.statNote}>
                <span>MIT licensed</span>
                <span>Runs on your own servers</span>
              </li>
            </ul>
          )}
        </section>

        {version && (
          <Reveal>
            <Tour version={version} />
          </Reveal>
        )}
        <section id="features" className={s.features} aria-labelledby="features-title">
          <Reveal>
            <h2 id="features-title" className={s.h2}>
              Inside Huddle
            </h2>
          </Reveal>
          <div className={s.grid}>
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} i={i}>
                <PixelCard
                  className={s.card}
                  theme={dark ? 'dark' : 'light'}
                  variant="blue"
                  intro={false}
                  noFocus
                  origin="pointer"
                  opacity={0.32}
                  gap={8}
                  clickPulse={false}
                >
                  <span className={s.cardIcon} aria-hidden="true">
                    {f.icon}
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </PixelCard>
              </Reveal>
            ))}
          </div>
        </section>
        <section id="faq" className={s.faq} aria-labelledby="faq-title">
          <Reveal>
            <h2 className={s.h2} id="faq-title">
              Common questions
            </h2>
          </Reveal>
          <div>
            {questions.map(([q, a], i) => (
              <Reveal key={q} i={i}>
                <Question question={q} answer={a} />
              </Reveal>
            ))}
          </div>
        </section>
      </main>
      <footer className={s.footer} id="open-source">
        <Reveal className={s.footRow}>
          <div>
            <a className={s.brand} href="#top">
              <Face n={2} size={38} />
              huddle
            </a>
            <p>Open-source virtual campus for {site.org}.</p>
          </div>
          <nav aria-label="Open source">
            <a href={REPO}>
              GitHub <PikaIcon icon={ExternalLinkSquareIcon} size={15} />
            </a>
            <a href={REPO + '#run-it'}>Setup guide</a>
            <a href={REPO + '/issues'}>Report an issue</a>
          </nav>
        </Reveal>
        <div className={s.credits}>
          <a href="https://harshit.page">
            <span className={s.maker} aria-hidden="true" />
            Made by Harshit
          </a>
          <a href="#top">
            Back to top <PikaIcon icon={ArrowUpIcon} size={15} />
          </a>
        </div>
      </footer>
    </ClickSpark>
  )
}
