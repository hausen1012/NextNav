import { useCallback, useEffect, useRef, useState } from 'react'

export type CopyState = 'idle' | 'copied' | 'failed'

export interface CopyFeedback {
  state: CopyState
  copy: (text: string) => Promise<boolean>
  reset: () => void
}

/**
 * 写入剪贴板并维护短暂的成功/失败反馈状态。
 * @param successMs 成功态持续时长
 * @param failedMs 失败态持续时长
 */
export function useCopyFeedback(successMs = 2000, failedMs = 2000): CopyFeedback {
  const [state, setState] = useState<CopyState>('idle')
  const timerRef = useRef<number | null>(null)
  // 每次复制递增；计时器仅在本次反馈未被后续复制覆盖时复原。
  const seqRef = useRef(0)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const schedule = useCallback((next: CopyState, ms: number) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    const seq = ++seqRef.current
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      if (seq === seqRef.current) setState('idle')
    }, ms)
    setState(next)
  }, [])

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(text)
        schedule('copied', successMs)
        return true
      } catch {
        schedule('failed', failedMs)
        return false
      }
    },
    [schedule, successMs, failedMs],
  )

  const reset = useCallback(() => {
    seqRef.current += 1
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = null
    setState('idle')
  }, [])

  return { state, copy, reset }
}