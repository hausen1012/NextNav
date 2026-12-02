import { apiUrl } from './settings'
import type { CreateLinkInput, GroupDTO, LinkDTO, MetaResult } from './types'

export interface CategoryOption {
  id: number
  name: string
  groupId: number
  groupName: string
}

// 分类树转扁平选项：一级分组自身也能存放链接，因此排在各自子分类之前。
export function categoryOptions(groups: GroupDTO[]): CategoryOption[] {
  const out: CategoryOption[] = []
  for (const group of groups) {
    out.push({ id: group.id, name: group.name, groupId: group.id, groupName: group.name })
    for (const category of group.categories) {
      out.push({ id: category.id, name: category.name, groupId: group.id, groupName: group.name })
    }
  }
  return out
}

export interface CategoryOptionGroup {
  id: number
  name: string
  items: CategoryOption[]
}

// 按一级分组聚合，直接用于 select 的 optgroup 渲染；按分组 id 归并，避免同名分组被合并。
export function groupCategoryOptions(options: CategoryOption[]): CategoryOptionGroup[] {
  const groups: CategoryOptionGroup[] = []
  const index = new Map<number, CategoryOptionGroup>()
  for (const option of options) {
    let group = index.get(option.groupId)
    if (!group) {
      group = { id: option.groupId, name: option.groupName, items: [] }
      index.set(option.groupId, group)
      groups.push(group)
    }
    group.items.push(option)
  }
  return groups
}

// 在分类树中按 id 查找链接，供编辑面板回填。
export function findLink(groups: GroupDTO[], id: number): LinkDTO | null {
  for (const group of groups) {
    const direct = group.links.find(link => link.id === id)
    if (direct) return direct
    for (const category of group.categories) {
      const nested = category.links.find(link => link.id === id)
      if (nested) return nested
    }
  }
  return null
}

export interface CategoryTarget {
  id: number
  name: string
  isPrivate: boolean
  isRoot: boolean
  familyIds: number[]
  linkCount: number
}

// 查找分类自身与子分类的 id 和链接数，供编辑与删除使用。
export function findCategoryTarget(groups: GroupDTO[], id: number): CategoryTarget | null {
  for (const group of groups) {
    if (group.id === id) {
      return {
        id,
        name: group.name,
        isPrivate: group.isPrivate,
        isRoot: true,
        familyIds: [group.id, ...group.categories.map(category => category.id)],
        linkCount:
          group.links.length + group.categories.reduce((sum, category) => sum + category.links.length, 0),
      }
    }
    const category = group.categories.find(item => item.id === id)
    if (category) {
      return {
        id,
        name: category.name,
        isPrivate: category.isPrivate,
        isRoot: false,
        familyIds: [category.id],
        linkCount: category.links.length,
      }
    }
  }
  return null
}

// 删除分类时的链接迁移目标：排除被删分类自身与其子分类。
export function categoryMoveOptions(groups: GroupDTO[], target: CategoryTarget): CategoryOption[] {
  return categoryOptions(groups).filter(option => !target.familyIds.includes(option.id))
}

export interface LinkHit {
  link: LinkDTO
  categoryName: string
}

// 在标题、网址与描述中检索；空关键词返回空数组，由调用方回退到分类浏览。
export function searchLinks(groups: GroupDTO[], keyword: string, limit = 20): LinkHit[] {
  const query = keyword.trim().toLowerCase()
  if (!query) return []

  const hits: LinkHit[] = []
  for (const group of groups) {
    const buckets = [
      { links: group.links, categoryName: group.name },
      ...group.categories.map(category => ({ links: category.links, categoryName: category.name })),
    ]
    for (const bucket of buckets) {
      for (const link of bucket.links) {
        if (!matches(link, query)) continue
        hits.push({ link, categoryName: bucket.categoryName })
        if (hits.length >= limit) return hits
      }
    }
  }
  return hits
}

function matches(link: LinkDTO, query: string): boolean {
  return (
    link.title.toLowerCase().includes(query) ||
    link.url.toLowerCase().includes(query) ||
    (link.description ?? '').toLowerCase().includes(query)
  )
}

// 仅 http/https 页面可收藏，浏览器内部页与扩展页一律排除。
export function isSavableUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false
  try {
    const { protocol } = new URL(raw)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

function hostOf(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./i, '')
  } catch {
    return ''
  }
}

// 无标题时用域名兜底，与管理端新建链接的默认命名一致。
export function titleFromUrl(raw: string): string {
  return hostOf(raw) || raw
}

export interface LinkDraft {
  categoryId: number
  url: string
  title?: string
  description?: string
  iconPath?: string | null
  isPrivate?: boolean
}

// 合并手填内容与抓取结果：手填优先，抓取失败时图标留空。
export function buildLinkInput(draft: LinkDraft, meta?: MetaResult | null): CreateLinkInput {
  const target = meta?.resolvedUrl || draft.url
  return {
    categoryId: draft.categoryId,
    title: draft.title?.trim() || meta?.title?.trim() || titleFromUrl(target),
    url: target,
    description: draft.description?.trim() || meta?.description?.trim() || null,
    iconPath: draft.iconPath ?? meta?.iconPath ?? null,
    isPrivate: Boolean(draft.isPrivate),
  }
}

interface IconView {
  kind: 'image' | 'text'
  value: string
}

// iconUrl 可能是站内相对路径、绝对地址，或单个字符的占位文字。
export function resolveIcon(baseUrl: string, iconUrl: string | null | undefined): IconView | null {
  if (!iconUrl) return null
  if (/^(https?:)?\/\//i.test(iconUrl) || iconUrl.startsWith('data:')) {
    return { kind: 'image', value: iconUrl }
  }
  if (iconUrl.startsWith('/')) {
    return { kind: 'image', value: apiUrl(baseUrl, iconUrl) }
  }
  const first = Array.from(iconUrl.trim())[0]
  return first ? { kind: 'text', value: first } : null
}
