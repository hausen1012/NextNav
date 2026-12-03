import type { GroupDTO, LinkDTO, MobileLayout, MobileSearchPosition } from './api'

// 移动端展示配置：解析后各字段均有确定值，兼容旧缓存缺失字段。
export interface MobileDisplay {
  layout: MobileLayout
  tileColumns: number
  searchEnabled: boolean
  searchPosition: MobileSearchPosition
  announcementEnabled: boolean
  hiddenCategoryIds: number[]
}

// 站点配置中与移动端展示相关的原始字段。
export interface MobileDisplaySource {
  mobileLayout?: string
  mobileTileColumns?: number
  mobileSearchEnabled?: boolean
  mobileSearchPosition?: string
  mobileAnnouncementEnabled?: boolean
  mobileHiddenCategoryIds?: number[]
}

const MOBILE_LAYOUTS: MobileLayout[] = ['cards', 'tiles']
const SEARCH_POSITIONS: MobileSearchPosition[] = ['hero', 'top', 'bare']
const DEFAULT_SEARCH_POSITION: MobileSearchPosition = 'hero'
const TILE_COLUMNS = [4, 5]

export const DEFAULT_MOBILE_TILE_COLUMNS = 5

const TILE_GRID: Record<number, string> = {
  4: 'grid-cols-4',
  5: 'grid-cols-5',
}

// 解析站点配置，丢弃非法枚举与非正整数分类 ID。
export function resolveMobileDisplay(source?: MobileDisplaySource): MobileDisplay {
  const layout = MOBILE_LAYOUTS.includes(source?.mobileLayout as MobileLayout)
    ? (source?.mobileLayout as MobileLayout)
    : 'cards'
  const tileColumns =
    source?.mobileTileColumns !== undefined && TILE_COLUMNS.includes(source.mobileTileColumns)
      ? source.mobileTileColumns
      : DEFAULT_MOBILE_TILE_COLUMNS
  const searchEnabled = typeof source?.mobileSearchEnabled === 'boolean' ? source.mobileSearchEnabled : true
  const searchPosition = SEARCH_POSITIONS.includes(source?.mobileSearchPosition as MobileSearchPosition)
    ? (source?.mobileSearchPosition as MobileSearchPosition)
    : DEFAULT_SEARCH_POSITION
  // 公告在小屏默认不展示，需在后台显式开启。
  const announcementEnabled =
    typeof source?.mobileAnnouncementEnabled === 'boolean' ? source.mobileAnnouncementEnabled : false
  const hiddenCategoryIds = Array.isArray(source?.mobileHiddenCategoryIds)
    ? source.mobileHiddenCategoryIds.filter((id) => Number.isInteger(id) && id > 0)
    : []

  return { layout, tileColumns, searchEnabled, searchPosition, announcementEnabled, hiddenCategoryIds }
}

// 按隐藏清单裁剪分类；父级隐藏时其下二级分类一并移除。
export function filterGroupsForMobile(
  groups: GroupDTO[],
  hiddenCategoryIds: readonly number[],
): GroupDTO[] {
  if (hiddenCategoryIds.length === 0) return groups
  const hidden = new Set(hiddenCategoryIds)
  const visible: GroupDTO[] = []
  for (const group of groups) {
    if (hidden.has(group.id)) continue
    const categories = group.categories.filter((category) => !hidden.has(category.id))
    visible.push(categories.length === group.categories.length ? group : { ...group, categories })
  }
  return visible
}

// 图标网格列数对应的 Tailwind 类名。
export function mobileTileGridClass(columns: number): string {
  return TILE_GRID[columns] ?? TILE_GRID[DEFAULT_MOBILE_TILE_COLUMNS]
}

// 图标模式不分分类，按分组顺序把直属链接与二级分类链接拍平成一个序列。
export function flattenGroupLinks(groups: GroupDTO[]): LinkDTO[] {
  return groups.flatMap((group) => [
    ...group.links,
    ...group.categories.flatMap((category) => category.links),
  ])
}
