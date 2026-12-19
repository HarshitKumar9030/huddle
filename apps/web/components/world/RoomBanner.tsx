'use client'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Users, Volume2, VolumeX } from 'lucide-react'
import { DUR, EASE, DIST, BLUR, STAGGER } from '@huddle/ui/motion'
import type { CampusEngine } from '@/lib/engine/engine'
import { useStore, type Store, type WorldUI } from '@/lib/store'
import { ROOM_LINES, AUDIO_LABEL } from '@/lib/campus-copy'

const HOLD_MS = 3200

/**
 * Title card when you walk into a room. The name rises word by word, the line follows,
 * then the facts pop in. It leaves like a toast. Screen readers get the room from the place pill.
 */
export function RoomBanner({ store, engine }: { store: Store<WorldUI>; engine: CampusEngine }) {
  const roomId = useStore(store, (s) => s.roomId)
  const [shown, setShown] = useState<string | null>(null)
  const first = useRef(true)
  useEffect(() => {
    // no card for the room you spawn in
    if (first.current) { first.current = false; return }
    if (!roomId) { setShown(null); return }
    setShown(roomId)
    const t = setTimeout(() => setShown((v) => (v === roomId ? null : v)), HOLD_MS)
    return () => clearTimeout(t)
  }, [roomId])
  const room = shown ? engine.map.roomsById.get(shown) : null
  const words = room ? room.name.split(' ') : []
  const reveal = (delay: number) => ({
    initial: { opacity: 0, y: DIST.reveal, filter: `blur(${BLUR.reveal}px)` },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: DUR.reveal, ease: EASE.inOut, delay } },
  })
  const chip = (i: number) => ({
    initial: { opacity: 0, scale: 0.8 },
    animate: { opacity: 1, scale: 1, transition: { duration: DUR.reveal, ease: EASE.bounce, delay: 0.32 + i * STAGGER } },
  })
  return (
    <div className="room-banner-wrap" aria-hidden="true">
      <AnimatePresence>
        {room && (
          <motion.div
            key={room.id}
            className="room-banner"
            data-testid="room-banner"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
            exit={{ opacity: 0, y: -DIST.base, transition: { duration: DUR.toastClose, ease: EASE.smoothOut } }}
          >
            <span className="room-banner-name">
              {words.map((w, i) => (
                <motion.span key={i} style={{ display: 'inline-block', whiteSpace: 'pre' }} {...reveal(i * STAGGER * 2)}>
                  {w}{i < words.length - 1 ? ' ' : ''}
                </motion.span>
              ))}
            </span>
            <motion.span className="room-banner-line" {...reveal(0.16)}>{ROOM_LINES[room.id] ?? room.activity}</motion.span>
            <span className="room-banner-facts">
              <motion.span className="room-fact" {...chip(0)}>
                {room.audio === 'quiet' ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                {AUDIO_LABEL[room.audio] ?? 'Room audio'}
              </motion.span>
              {room.capacity != null && (
                <motion.span className="room-fact" {...chip(1)}>
                  <Users size={14} aria-hidden="true" />Up to {room.capacity}
                </motion.span>
              )}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
