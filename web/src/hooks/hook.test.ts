// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCopyFeedback } from './useCopyFeedback'
import { useDebouncedValue } from './useDebouncedValue'
import { useLongPress } from './useLongPress'

describe('useCopyFeedback', () => {
  const writeText = vi.fn<(text: string) => Promise<void>>()

  beforeEach(() => {
    vi.useFakeTimers()
    writeText.mockReset()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('复制成功后进入 copied 态并在超时后复原', async () => {
    writeText.mockResolvedValue(undefined)
    const { result } = renderHook(() => useCopyFeedback(1000))

    await act(async () => {
      const ok = await result.current.copy('https://example.com')
      expect(ok).toBe(true)
    })

    expect(writeText).toHaveBeenCalledWith('https://example.com')
    expect(result.current.state).toBe('copied')

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current.state).toBe('idle')
  })

  it('写入失败时进入 failed 态并返回 false', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    const { result } = renderHook(() => useCopyFeedback(1000, 1500))

    await act(async () => {
      const ok = await result.current.copy('text')
      expect(ok).toBe(false)
    })

    expect(result.current.state).toBe('failed')

    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(result.current.state).toBe('idle')
  })

  it('卸载时清理计时器，避免对已卸载组件更新状态', async () => {
    writeText.mockResolvedValue(undefined)
    const { result, unmount } = renderHook(() => useCopyFeedback(1000))

    await act(async () => {
      await result.current.copy('text')
    })

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('连续复制以最后一次结果为准', async () => {
    writeText.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
    const { result } = renderHook(() => useCopyFeedback(1000))

    await act(async () => {
      await result.current.copy('a')
    })
    expect(result.current.state).toBe('copied')

    await act(async () => {
      await result.current.copy('b')
    })
    expect(result.current.state).toBe('failed')

    // 失败态时长为默认 2000ms，需推进到足以复原。
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(result.current.state).toBe('idle')
  })

  it('较早的计时器不会清除较新的反馈', async () => {
    writeText.mockResolvedValue(undefined)
    const { result } = renderHook(() => useCopyFeedback(1000))

    await act(async () => {
      await result.current.copy('a')
    })
    // 距第一次成功还剩 500ms 时发生第二次复制，旧计时器本会先触发。
    act(() => {
      vi.advanceTimersByTime(500)
    })
    await act(async () => {
      await result.current.copy('b')
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(result.current.state).toBe('copied')

    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(result.current.state).toBe('idle')
  })
})

describe('useDebouncedValue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('延迟期内保持旧值，到期后更新', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 150),
      { initialProps: { value: 'a' } },
    )

    expect(result.current).toBe('a')
    rerender({ value: 'ab' })
    expect(result.current).toBe('a')

    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(result.current).toBe('ab')
  })

  it('连续输入只应用最后一次', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 150),
      { initialProps: { value: '' } },
    )

    for (const value of ['a', 'ab', 'abc']) {
      rerender({ value })
      act(() => {
        vi.advanceTimersByTime(50)
      })
    }
    expect(result.current).toBe('')

    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(result.current).toBe('abc')
  })

  it('延迟为 0 时立即同步', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 0),
      { initialProps: { value: 'a' } },
    )

    rerender({ value: 'b' })
    expect(result.current).toBe('b')
  })
})

describe('useLongPress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('触摸按住满 450ms 后触发回调，并支持消费长按标记', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress))

    act(() => {
      result.current.onPointerDown({
        pointerType: 'touch',
        isPrimary: true,
        clientX: 100,
        clientY: 200,
      } as React.PointerEvent)
    })

    act(() => {
      vi.advanceTimersByTime(449)
    })
    expect(onLongPress).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onLongPress).toHaveBeenCalledWith({ x: 100, y: 200 })
    expect(result.current.consumeLongPress()).toBe(true)
    expect(result.current.consumeLongPress()).toBe(false)
  })

  it('鼠标按下不触发长按计时', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress))

    act(() => {
      result.current.onPointerDown({
        pointerType: 'mouse',
        isPrimary: true,
        clientX: 10,
        clientY: 20,
      } as React.PointerEvent)
      vi.advanceTimersByTime(1000)
    })
    expect(onLongPress).not.toHaveBeenCalled()
  })
})
