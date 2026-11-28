// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SiteIcon } from './SiteIcon'

const { cachedImages } = vi.hoisted(() => ({ cachedImages: new Set<string>() }))

vi.mock('@/lib/image-loader', () => ({
  isImageCached: (url: string) => cachedImages.has(url),
  markImageCached: (url: string) => cachedImages.add(url),
  preloadImage: (url: string) => {
    cachedImages.add(url)
    return Promise.resolve(url)
  },
}))

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = []
  targets: Element[] = []
  private callback: IntersectionObserverCallback

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    MockIntersectionObserver.instances.push(this)
  }

  observe(target: Element) {
    this.targets.push(target)
  }

  unobserve(target: Element) {
    this.targets = this.targets.filter((item) => item !== target)
  }

  disconnect() {
    this.targets = []
  }

  intersect(target: Element) {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    )
  }
}

describe('SiteIcon 图标地址变化', () => {
  beforeEach(() => {
    cachedImages.clear()
    MockIntersectionObserver.instances = []
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('iconUrl 变化后继续加载新图标，不卡在空白占位', async () => {
    const { container, rerender } = render(<SiteIcon name='阿里云' iconUrl='/icons/old.png' />)
    const initialNode = container.firstElementChild as Element

    MockIntersectionObserver.instances[0].intersect(initialNode)
    await waitFor(() => {
      expect(container.querySelector('img[src="/icons/old.png"]')).not.toBeNull()
    })

    await act(async () => {
      rerender(<SiteIcon name='阿里云' iconUrl='/icons/new.png' />)
    })

    const currentNode = container.firstElementChild as Element
    expect(currentNode.getAttribute('aria-hidden')).toBe('true')

    const observer = MockIntersectionObserver.instances.find((item) => item.targets.includes(currentNode))
    expect(observer).toBeDefined()

    observer!.intersect(currentNode)
    await waitFor(() => {
      expect(container.querySelector('img[src="/icons/new.png"]')).not.toBeNull()
    })
  })
})
