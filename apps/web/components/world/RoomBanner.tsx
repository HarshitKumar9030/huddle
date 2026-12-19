'use client'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { DUR, EASE, DIST, BLUR, STAGGER } from '@huddle/ui/motion'
import type { CampusEngine } from '@/lib/engine/engine'
import { useStore, type Store, type WorldUI } from '@/lib/store'

const AUDIO: Record<string, string> = { room: 'Room audio', quiet: 'Quiet room', open: 'Open area' }

/** Title card when you walk into a room: text reveal in, toast-style close out. */
export function RoomBanner({ store, engine }: { store: Store<WorldUI>; engine: CampusEngine }) {
  const roomId = useStore(store, (s) => s.roomId)
  const [shown, setShown] = useState<string | null>(null)
  const first = useRef(true)
  useEffect(() => {
    // no banner for the room you spawn in
    if (first.current) { first.current = false; return }
    if (!roomId) { setShown(null); return }
    setShown(roomId)
    const t = setTimeout(() => setShown((v) => (v === roomId ? null : v)), 2400)
    return () => clearTimeout(t)
  }, [roomId])
  const room = shown ? engine.map.roomsById.get(shown) : null
  const line = (i: number) => ({
    initial: { opacity: 0, y: DIST.reveal, filter: `blur(${BLUR.reveal}px)` },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: DUR.reveal, ease: EASE.inOut, delay: i * STAGGER * 2 } },
  })
  return (
    <div className="room-banner-wrap" aria-hidden="true">
      <AnimatePresence>
        {room && (
          <motion.div
            key={room.id}
            className="room-banner"
            data-testid="room-banner"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1, transition: { duration: DUR.open, ease: EASE.smoothOut } }}
            exit={{ opacity: 0, y: -DIST.base, transition: { duration: DUR.toastClose, ease: EASE.smoothOut } }}
          >
            <motion.span className="room-banner-name" {...line(0)}>{room.name}</motion.span>
            <motion.span className="room-banner-meta" {...line(1)}>
              {room.activity} · {AUDIO[room.audio]}{room.capacity ? ` · up to ${room.capacity}` : ''}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
