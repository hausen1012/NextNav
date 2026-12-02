import type { GroupDTO } from './types'

export interface HomeCache {
  fetchedAt: number
  baseUrl: string
  groups: GroupDTO[]
}

// 仅接受与当前站点一致的缓存，旧版本数据与跨站点数据一律丢弃。
export function parseHomeCache(value: unknown, baseUrl: string): HomeCache | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as Partial<HomeCache>
  if (candidate.baseUrl !== baseUrl) return null
  if (typeof candidate.fetchedAt !== 'number') return null
  if (!Array.isArray(candidate.groups)) return null
  return { fetchedAt: candidate.fetchedAt, baseUrl, groups: candidate.groups }
}
