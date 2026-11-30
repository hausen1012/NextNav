import { useEffect, useRef, useState } from 'react'
import { Megaphone } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AnnouncementBarProps {
  text: string
}

/** 首页公告：仅在文本超出可视宽度时无缝横向滚动，悬停暂停。 */
export function AnnouncementBar({ text }: AnnouncementBarProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)

  useEffect(() => {
    const viewport = viewportRef.current
    const track = trackRef.current
    if (!viewport || !track) return
    const measure = () => {
      const copy = track.firstElementChild as HTMLElement | null
      setOverflow((copy?.offsetWidth ?? 0) > viewport.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [text])

  const textClass = 'whitespace-nowrap pr-8 text-xs text-zinc-600 dark:text-zinc-300'

  return (
    <div className='flex items-center gap-2.5 rounded-full border border-black/[0.06] bg-white/70 px-3.5 py-2 shadow-2xs dark:border-white/[0.08] dark:bg-[#181a1f]/70'>
      <Megaphone className='size-3.5 shrink-0 text-amber-500' />
      <div ref={viewportRef} className='min-w-0 flex-1 overflow-hidden'>
        <div
          ref={trackRef}
          className={cn(
            'flex w-max',
            overflow && 'animate-announcement hover:[animation-play-state:paused] motion-reduce:animate-none'
          )}
          style={overflow ? { animationDuration: `${Math.max(14, Math.round(text.length * 0.6))}s` } : undefined}
        >
          <span className={textClass}>{text}</span>
          {overflow && (
            <span aria-hidden className={textClass}>
              {text}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
