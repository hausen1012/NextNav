import type { ExtensionSettings } from './settings'

export interface AddDraft {
  url: string
  title: string
  description: string
  categoryId: number | null
  isPrivate: boolean
  // 草稿生成时自动带入的页面信息，用于判断用户是否改过内容。
  prefillUrl: string
  prefillTitle: string
}

// 草稿保存用户原始输入，不做地址归一化，否则边输入边被改写。
export function parseSettingsDraft(raw: unknown): ExtensionSettings | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const categoryId = Number(value.defaultCategoryId)
  return {
    baseUrl: typeof value.baseUrl === 'string' ? value.baseUrl : '',
    token: typeof value.token === 'string' ? value.token : '',
    defaultCategoryId: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
  }
}

export function isEmptySettingsDraft(draft: ExtensionSettings): boolean {
  return draft.baseUrl.trim() === '' && draft.token.trim() === '' && draft.defaultCategoryId === null
}

export function parseAddDraft(raw: unknown): AddDraft | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const categoryId = Number(value.categoryId)
  return {
    url: typeof value.url === 'string' ? value.url : '',
    title: typeof value.title === 'string' ? value.title : '',
    description: typeof value.description === 'string' ? value.description : '',
    categoryId: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
    isPrivate: value.isPrivate === true,
    prefillUrl: typeof value.prefillUrl === 'string' ? value.prefillUrl : '',
    prefillTitle: typeof value.prefillTitle === 'string' ? value.prefillTitle : '',
  }
}

export function isEmptyAddDraft(draft: AddDraft): boolean {
  return (
    draft.url.trim() === '' &&
    draft.title.trim() === '' &&
    draft.description.trim() === '' &&
    draft.categoryId === null &&
    !draft.isPrivate
  )
}

// 换了页面时：只有自动带入的地址与标题未被改动，才用新页面信息覆盖草稿。
export function restoreAddDraft(draft: AddDraft, pageUrl: string): 'restore' | 'refresh' {
  if (draft.prefillUrl === pageUrl) return 'restore'
  const untouched = draft.url === draft.prefillUrl && draft.title === draft.prefillTitle
  return untouched ? 'refresh' : 'restore'
}
