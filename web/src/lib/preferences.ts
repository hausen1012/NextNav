import type {
  CardDensity,
  CategoryInitialState,
  ContentWidth,
  MobileLayout,
  SidebarWidth,
  SubCategoryLayout,
} from './api'

// 访客在本机覆盖的展示偏好；缺省字段表示沿用站点默认。
export interface VisitorPreferences {
  cardDensity?: CardDensity
  mobileLayout?: MobileLayout
  sidebarWidth?: SidebarWidth
  contentWidth?: ContentWidth
  subCategoryLayout?: SubCategoryLayout
  categoryInitialState?: CategoryInitialState
  categoryAccordion?: boolean
  searchEnabled?: boolean
}

export interface ResolvedAppearance {
  cardDensity: CardDensity
  mobileLayout: MobileLayout
  sidebarWidth: SidebarWidth
  contentWidth: ContentWidth
  subCategoryLayout: SubCategoryLayout
  categoryInitialState: CategoryInitialState
  categoryAccordion: boolean
  searchEnabled: boolean
}

const KEY = 'nn-preferences'
const CARD_DENSITIES: CardDensity[] = ['loose', 'comfortable', 'compact', 'dense']
const MOBILE_LAYOUTS: MobileLayout[] = ['cards', 'tiles']
const SIDEBAR_WIDTHS: SidebarWidth[] = ['narrow', 'normal', 'wide']
const CONTENT_WIDTHS: ContentWidth[] = ['narrow', 'normal', 'wide', 'full']
const SUB_CATEGORY_LAYOUTS: SubCategoryLayout[] = ['stack', 'tabs']
const CATEGORY_INITIAL_STATES: CategoryInitialState[] = ['expanded', 'collapsed']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// 解析本地存储内容，丢弃非法枚举值。
export function parsePreferences(raw: string | null): VisitorPreferences {
  if (!raw) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (!isRecord(value)) return {}

  const result: VisitorPreferences = {}
  if (CARD_DENSITIES.includes(value.cardDensity as CardDensity)) {
    result.cardDensity = value.cardDensity as CardDensity
  }
  if (MOBILE_LAYOUTS.includes(value.mobileLayout as MobileLayout)) {
    result.mobileLayout = value.mobileLayout as MobileLayout
  }
  if (SIDEBAR_WIDTHS.includes(value.sidebarWidth as SidebarWidth)) {
    result.sidebarWidth = value.sidebarWidth as SidebarWidth
  }
  if (CONTENT_WIDTHS.includes(value.contentWidth as ContentWidth)) {
    result.contentWidth = value.contentWidth as ContentWidth
  }
  if (SUB_CATEGORY_LAYOUTS.includes(value.subCategoryLayout as SubCategoryLayout)) {
    result.subCategoryLayout = value.subCategoryLayout as SubCategoryLayout
  }
  if (CATEGORY_INITIAL_STATES.includes(value.categoryInitialState as CategoryInitialState)) {
    result.categoryInitialState = value.categoryInitialState as CategoryInitialState
  }
  if (typeof value.categoryAccordion === 'boolean') {
    result.categoryAccordion = value.categoryAccordion
  }
  if (typeof value.searchEnabled === 'boolean') {
    result.searchEnabled = value.searchEnabled
  }
  return result
}

// 读取本机偏好；存储不可用时返回空对象。
export function loadPreferences(): VisitorPreferences {
  try {
    return parsePreferences(localStorage.getItem(KEY))
  } catch {
    return {}
  }
}

// 合并写入单个偏好项并返回最新结果。
export function savePreference<K extends keyof VisitorPreferences>(
  key: K,
  value: VisitorPreferences[K],
): VisitorPreferences {
  const next = { ...loadPreferences(), [key]: value }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* 隐私模式 */
  }
  return next
}

// 清除本机偏好，恢复为站点默认。
export function clearPreferences() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 隐私模式 */
  }
}

// 以站点配置为底，应用本机覆盖项。
export function resolveAppearance(
  site: ResolvedAppearance,
  preferences: VisitorPreferences = loadPreferences(),
): ResolvedAppearance {
  return {
    cardDensity: preferences.cardDensity ?? site.cardDensity,
    mobileLayout: preferences.mobileLayout ?? site.mobileLayout,
    sidebarWidth: preferences.sidebarWidth ?? site.sidebarWidth,
    contentWidth: preferences.contentWidth ?? site.contentWidth,
    subCategoryLayout: preferences.subCategoryLayout ?? site.subCategoryLayout,
    categoryInitialState: preferences.categoryInitialState ?? site.categoryInitialState,
    categoryAccordion: preferences.categoryAccordion ?? site.categoryAccordion,
    searchEnabled: preferences.searchEnabled ?? site.searchEnabled,
  }
}
