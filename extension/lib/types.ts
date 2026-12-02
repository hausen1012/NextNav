// 与 docs-site/api.md 对应的最小 DTO 子集，只声明扩展真正读取的字段。

export interface LinkDTO {
  id: number
  title: string
  url: string
  description: string | null
  iconUrl: string | null
  categoryId: number
  isPrivate: boolean
}

export interface CategoryDTO {
  id: number
  name: string
  isPrivate: boolean
  links: LinkDTO[]
}

export interface GroupDTO {
  id: number
  name: string
  isPrivate: boolean
  links: LinkDTO[]
  categories: CategoryDTO[]
}

export interface SiteDTO {
  name: string
}

export interface HomeResponse {
  site: SiteDTO
  groups: GroupDTO[]
}

export interface MeResponse {
  auth: 'guest' | 'admin'
  authMethod?: string
  username?: string
}

export interface MetaResult {
  resolvedUrl: string
  host: string
  title: string
  description: string
  iconUrl?: string | null
  iconPath?: string | null
}

export interface CreateLinkInput {
  categoryId: number
  title: string
  url: string
  description?: string | null
  iconPath?: string | null
  iconUrl?: string | null
  isPrivate?: boolean
}
