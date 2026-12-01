import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  defaultCollapsedCategoryIds,
  flattenCategoryTree,
  getVisibleCategoryRows,
  type CategoryTreeNode,
} from '@/lib/category-tree'

export interface CategoryTreeSelectProps {
  value: number | 'all'
  onChange: (value: number | 'all') => void
  options: CategoryTreeNode[]
  id?: string
  placeholder?: string
  allowAll?: boolean
  size?: 'sm' | 'md'
  className?: string
  'aria-label'?: string
}

/** 单选分类树：父级可直接选中，也可展开后选择子级。 */
export function CategoryTreeSelect({
  value,
  onChange,
  options,
  id,
  placeholder = '请选择分类',
  allowAll = false,
  size = 'md',
  className,
  'aria-label': ariaLabel = '分类选择',
}: CategoryTreeSelectProps) {
  const [open, setOpen] = useState(false)
  const [collapsedOverride, setCollapsedOverride] = useState<Set<number> | null>(null)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())

  const selectedId = typeof value === 'number' ? value : 0
  const defaultCollapsed = useMemo(
    () => defaultCollapsedCategoryIds(options, selectedId),
    [options, selectedId],
  )
  const collapsedIds = collapsedOverride ?? defaultCollapsed

  const labels = useMemo(() => {
    const map = new Map<number, string>()
    for (const item of flattenCategoryTree(options)) {
      map.set(item.id, item.label)
    }
    return map
  }, [options])

  const visibleRows = useMemo(
    () => getVisibleCategoryRows(options, collapsedIds, { allowAll, placeholder }),
    [options, collapsedIds, allowAll, placeholder],
  )

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open])

  useEffect(() => {
    if (!open) return
    const selectedKey = value === 'all' && allowAll ? 'all' : String(value)
    const key = visibleRows.some((row) => row.key === selectedKey)
      ? selectedKey
      : visibleRows[0]?.key
    if (key) {
      setActiveKey(key)
      requestAnimationFrame(() => rowRefs.current.get(key)?.focus())
    }
    // 仅在展开时定位焦点，展开/折叠过程中不打断当前行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  function focusRow(key: string) {
    setActiveKey(key)
    rowRefs.current.get(key)?.focus()
  }

  function toggle(nodeId: number) {
    setCollapsedOverride((prev) => {
      const next = new Set(prev ?? collapsedIds)
      if (next.has(nodeId)) next.delete(nodeId)
      else next.add(nodeId)
      return next
    })
  }

  function select(rowId: number | 'all') {
    onChange(rowId)
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
      return
    }

    const index = visibleRows.findIndex((row) => row.key === activeKey)
    const current = visibleRows[index]

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const nextIndex = Math.min(
        Math.max(index + (event.key === 'ArrowDown' ? 1 : -1), 0),
        visibleRows.length - 1,
      )
      const next = visibleRows[nextIndex]
      if (next) focusRow(next.key)
      return
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const target = event.key === 'Home' ? visibleRows[0] : visibleRows[visibleRows.length - 1]
      if (target) focusRow(target.key)
      return
    }

    if (!current) return

    if (event.key === 'ArrowRight' && current.node) {
      event.preventDefault()
      if (!current.expanded) {
        toggle(current.id as number)
      } else {
        const child = visibleRows[index + 1]
        if (child && child.level === current.level + 1) focusRow(child.key)
      }
    } else if (event.key === 'ArrowLeft' && current.node) {
      event.preventDefault()
      if (current.expanded) {
        toggle(current.id as number)
      } else if (current.parentKey) {
        focusRow(current.parentKey)
      }
    }
  }

  const selectedLabel = value === 'all' ? placeholder : labels.get(value) ?? placeholder

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        id={id}
        type='button'
        aria-label={ariaLabel}
        aria-haspopup='tree'
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-md border border-input bg-background text-left shadow-xs transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring',
          size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 py-1 text-sm',
          open && 'ring-1 ring-ring',
        )}
      >
        <span className={cn('truncate', value === 'all' && 'text-muted-foreground')}>{selectedLabel}</span>
        <ChevronDown className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div
          role='tree'
          aria-label={ariaLabel}
          onKeyDown={handleKeyDown}
          className='absolute left-0 top-full z-50 mt-1 max-h-64 w-full min-w-48 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md'
        >
          {visibleRows.map((row) => {
            const selected = value === row.id
            return (
              <Fragment key={row.key}>
                <div
                  role='treeitem'
                  aria-level={row.level}
                  aria-expanded={row.hasChildren ? row.expanded : undefined}
                  aria-selected={selected}
                  className={cn(
                    'flex items-center rounded-sm pr-1 hover:bg-accent hover:text-accent-foreground focus-within:bg-accent focus-within:text-accent-foreground',
                    selected && 'bg-accent/60 text-accent-foreground',
                  )}
                  style={{ paddingLeft: (row.level - 1) * 14 }}
                >
                  {row.node ? (
                    <button
                      type='button'
                      tabIndex={-1}
                      aria-label={`${row.expanded ? '折叠' : '展开'}${row.name}`}
                      onClick={() => toggle(row.id as number)}
                      className='flex size-6 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground'
                    >
                      {row.hasChildren ? (
                        <ChevronRight className={cn('size-3.5 transition-transform', row.expanded && 'rotate-90')} />
                      ) : null}
                    </button>
                  ) : (
                    <span className='size-6 shrink-0' />
                  )}
                  <button
                    ref={(element) => {
                      if (element) rowRefs.current.set(row.key, element)
                      else rowRefs.current.delete(row.key)
                    }}
                    type='button'
                    onClick={() => select(row.id)}
                    onFocus={() => setActiveKey(row.key)}
                    className={cn(
                      'flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left text-xs',
                      row.hasChildren && 'font-medium',
                      selected && 'text-primary',
                    )}
                  >
                    <span className='flex size-3.5 shrink-0 items-center justify-center'>
                      {selected ? <Check className='size-3.5' /> : null}
                    </span>
                    <span className='truncate'>{row.name}</span>
                  </button>
                </div>
                {row.key === 'all' && <div role='presentation' className='mx-1 my-1 border-t border-border' />}
              </Fragment>
            )
          })}
        </div>
      )}
    </div>
  )
}
