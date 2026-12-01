import type { GroupDTO } from './api'

export interface CategoryTreeNode {
  id: number
  name: string
  children?: CategoryTreeNode[]
}

export interface FlatCategoryOption {
  id: number
  name: string
  label: string
  level: number
  parentId?: number
}

export interface CategoryVisibleRow {
  key: string
  id: number | 'all'
  name: string
  level: number
  hasChildren: boolean
  expanded: boolean
  parentKey?: string
  node?: CategoryTreeNode
}

/** 将导航分组与子分类转换为递归树节点。 */
export function buildCategoryTree(groups: GroupDTO[]): CategoryTreeNode[] {
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    children: (group.categories ?? []).map((category) => ({
      id: category.id,
      name: category.name,
    })),
  }))
}

/** 深度优先展开树节点，label 为完整层级路径。 */
export function flattenCategoryTree(nodes: CategoryTreeNode[]): FlatCategoryOption[] {
  const result: FlatCategoryOption[] = []

  function visit(items: CategoryTreeNode[], level: number, path: string[], parentId?: number) {
    for (const node of items) {
      const nextPath = [...path, node.name]
      result.push({
        id: node.id,
        name: node.name,
        label: nextPath.join(' / '),
        level,
        parentId,
      })
      if (node.children?.length) {
        visit(node.children, level + 1, nextPath, node.id)
      }
    }
  }

  visit(nodes, 1, [])
  return result
}

/** 默认折叠未处于选中路径上的父节点，让面板只展示相关层级。 */
export function defaultCollapsedCategoryIds(
  nodes: CategoryTreeNode[],
  selectedId: number,
): Set<number> {
  const parentIds = new Set<number>()
  const ancestorIds = new Set<number>()

  function collectParents(items: CategoryTreeNode[]) {
    for (const node of items) {
      if (node.children?.length) {
        parentIds.add(node.id)
        collectParents(node.children)
      }
    }
  }

  function findAncestors(items: CategoryTreeNode[], ancestors: number[]): boolean {
    for (const node of items) {
      if (node.id === selectedId) {
        for (const id of ancestors) ancestorIds.add(id)
        return true
      }
      if (node.children?.length && findAncestors(node.children, [...ancestors, node.id])) {
        return true
      }
    }
    return false
  }

  collectParents(nodes)
  findAncestors(nodes, [])
  return new Set([...parentIds].filter((id) => !ancestorIds.has(id)))
}

/** 按折叠状态生成可见行，供树形选择器渲染与键盘导航共用。 */
export function getVisibleCategoryRows(
  nodes: CategoryTreeNode[],
  collapsedIds: ReadonlySet<number>,
  config: { allowAll?: boolean; placeholder?: string } = {},
): CategoryVisibleRow[] {
  const rows: CategoryVisibleRow[] = []
  if (config.allowAll) {
    rows.push({
      key: 'all',
      id: 'all',
      name: config.placeholder ?? '请选择分类',
      level: 1,
      hasChildren: false,
      expanded: false,
    })
  }

  function visit(items: CategoryTreeNode[], level: number, parentKey?: string) {
    for (const node of items) {
      const hasChildren = Boolean(node.children?.length)
      const expanded = hasChildren && !collapsedIds.has(node.id)
      const key = String(node.id)
      rows.push({
        key,
        id: node.id,
        name: node.name,
        level,
        hasChildren,
        expanded,
        parentKey,
        node,
      })
      if (expanded && node.children) {
        visit(node.children, level + 1, key)
      }
    }
  }

  visit(nodes, 1)
  return rows
}
