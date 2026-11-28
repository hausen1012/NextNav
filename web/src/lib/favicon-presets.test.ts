import { describe, expect, it } from 'vitest'
import {
  BUILTIN_FAVICON_PRESETS,
  MAX_FAVICON_PRESETS,
  hasFaviconPreset,
  normalizeFaviconPreset,
  parseFaviconPresets,
} from './favicon-presets'

describe('favicon presets', () => {
  it('归一化名称与地址并拒绝非法输入', () => {
    expect(normalizeFaviconPreset({ name: ' 测试 ', url: ' https://example.com/{domain} ' })).toEqual({
      name: '测试',
      url: 'https://example.com/{domain}',
    })
    expect(normalizeFaviconPreset({ name: '', url: 'https://example.com' })).toBeNull()
    expect(normalizeFaviconPreset({ name: '测试', url: ' ' })).toBeNull()
    expect(normalizeFaviconPreset({ name: 'a'.repeat(25), url: 'https://example.com' })).toBeNull()
    expect(normalizeFaviconPreset({ name: '测试', url: 'https://a.com\nhttps://b.com' })).toBeNull()
  })

  it('解析存储内容时跳过无效项与重复地址', () => {
    const raw = JSON.stringify([
      { name: 'A', url: 'https://a.com/{domain}' },
      null,
      { name: 1, url: 'https://bad.com' },
      { name: 'B', url: ' https://a.com/{domain} ' },
      { name: 'C', url: 'https://c.com/{domain}' },
    ])
    expect(parseFaviconPresets(raw)).toEqual([
      { name: 'A', url: 'https://a.com/{domain}' },
      { name: 'C', url: 'https://c.com/{domain}' },
    ])
    expect(parseFaviconPresets('{broken')).toEqual([])
    expect(parseFaviconPresets('{}')).toEqual([])
  })

  it('按数量上限截断预设列表', () => {
    const raw = JSON.stringify(
      Array.from({ length: MAX_FAVICON_PRESETS + 5 }, (_, index) => ({
        name: `预设${index}`,
        url: `https://example.com/${index}`,
      })),
    )
    expect(parseFaviconPresets(raw)).toHaveLength(MAX_FAVICON_PRESETS)
  })

  it('按地址判重时忽略大小写与首尾空格', () => {
    expect(hasFaviconPreset(BUILTIN_FAVICON_PRESETS, ' HTTPS://A.FAVICON.IM/{domain} ')).toBe(true)
    expect(hasFaviconPreset(BUILTIN_FAVICON_PRESETS, 'https://example.com')).toBe(false)
  })

  it('内置预设均有效且地址不重复', () => {
    const urls = BUILTIN_FAVICON_PRESETS.map((preset) => preset.url)
    expect(new Set(urls).size).toBe(urls.length)
    expect(BUILTIN_FAVICON_PRESETS.every((preset) => normalizeFaviconPreset(preset) !== null)).toBe(true)
  })
})
