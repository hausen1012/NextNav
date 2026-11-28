import { useEffect, useState, type FormEvent } from 'react'
import { Globe, ImageOff, Loader2, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Field, Notice } from '@/components/Field'
import {
  BUILTIN_FAVICON_PRESETS,
  MAX_FAVICON_PRESETS,
  hasFaviconPreset,
  loadFaviconPresets,
  normalizeFaviconPreset,
  saveFaviconPresets,
  type FaviconPreset,
} from '@/lib/favicon-presets'
import { cn, formatFaviconUrl } from '@/lib/utils'

const PREVIEW_DOMAINS = ['github.com', 'baidu.com', 'google.com'] as const

interface FaviconPresetPickerProps {
  id?: string
  value: string
  onChange: (value: string) => void
}

/** 图标服务地址输入、实时预览与预设快选控件。 */
export function FaviconPresetPicker({ id, value, onChange }: FaviconPresetPickerProps) {
  const [customPresets, setCustomPresets] = useState<FaviconPreset[]>(() => loadFaviconPresets())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  const [domainIndex, setDomainIndex] = useState(0)
  const [previewState, setPreviewState] = useState<'loading' | 'loaded' | 'error'>('loading')

  const previewDomain = PREVIEW_DOMAINS[domainIndex]
  const previewUrl = formatFaviconUrl(value, previewDomain)

  useEffect(() => {
    if (previewUrl) {
      setPreviewState('loading')
    }
  }, [previewUrl])

  const allPresets = [...BUILTIN_FAVICON_PRESETS, ...customPresets]
  const trimmedValue = value.trim()
  const isCustomInput = Boolean(trimmedValue) && !hasFaviconPreset(allPresets, trimmedValue)

  function openManageDialog(prefillUrl = '') {
    setName('')
    setUrl(prefillUrl)
    setError(null)
    setDialogOpen(true)
  }

  function addPreset(e: FormEvent) {
    e.preventDefault()
    const preset = normalizeFaviconPreset({ name, url })
    if (!preset) {
      setError('请填写名称与有效的服务地址')
      return
    }
    if (
      hasFaviconPreset(BUILTIN_FAVICON_PRESETS, preset.url) ||
      hasFaviconPreset(customPresets, preset.url)
    ) {
      setError('该地址已存在于预设中')
      return
    }
    const next = saveFaviconPresets([...customPresets, preset])
    if (next.length <= customPresets.length) {
      setError(`最多保存 ${MAX_FAVICON_PRESETS} 条自定义预设`)
      return
    }
    setCustomPresets(next)
    onChange(preset.url)
    setDialogOpen(false)
  }

  function removePreset(target: string) {
    setCustomPresets(saveFaviconPresets(customPresets.filter((preset) => preset.url !== target)))
  }

  function cyclePreviewDomain() {
    setDomainIndex((prev) => (prev + 1) % PREVIEW_DOMAINS.length)
  }

  const previewTooltip = !trimmedValue
    ? '未启用全局图标服务'
    : !previewUrl
      ? '模板格式无效，无法生成预览地址'
      : previewState === 'error'
        ? `加载失败 (${previewDomain})，点击切换测试站点`
        : `预览 ${previewDomain}，点击切换测试站点`

  return (
    <div className='space-y-3'>
      {/* 地址输入 + 实时预览 */}
      <div className='flex items-center gap-2'>
        <div className='relative flex-1'>
          <Input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder='支持 {domain} 占位符或前缀拼接，留空则不启用'
            className={trimmedValue ? 'pr-8' : undefined}
          />
          {trimmedValue && (
            <button
              type='button'
              onClick={() => onChange('')}
              aria-label='清空图标服务地址'
              className='absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground'
            >
              <X className='size-3.5' />
            </button>
          )}
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type='button'
              onClick={cyclePreviewDomain}
              disabled={!trimmedValue}
              aria-label={previewTooltip}
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted/30 shadow-2xs transition-colors',
                trimmedValue
                  ? 'cursor-pointer hover:bg-muted/60'
                  : 'cursor-default opacity-50',
                previewUrl && previewState === 'error' && 'border-destructive/40 bg-destructive/5',
              )}
            >
              {!previewUrl ? (
                <Globe className='size-4 text-muted-foreground' />
              ) : (
                <>
                  {previewState === 'loading' && (
                    <Loader2 className='size-4 animate-spin text-muted-foreground' />
                  )}
                  {previewState === 'error' && (
                    <ImageOff className='size-4 text-destructive/80' />
                  )}
                  <img
                    key={previewUrl}
                    src={previewUrl}
                    alt={`${previewDomain} 图标预览`}
                    className={cn(
                      'size-5 rounded-xs object-contain',
                      previewState !== 'loaded' && 'hidden',
                    )}
                    onLoad={() => setPreviewState('loaded')}
                    onError={() => setPreviewState('error')}
                  />
                </>
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side='top'>
            <p>{previewTooltip}</p>
          </TooltipContent>
        </Tooltip>
      </div>

      {/* 预设快选条 */}
      <div className='flex flex-wrap items-center gap-1.5'>
        {allPresets.map((preset) => {
          const active = trimmedValue === preset.url
          return (
            <button
              key={preset.url}
              type='button'
              onClick={() => onChange(active ? '' : preset.url)}
              title={preset.url}
              className={cn(
                'inline-flex h-7 items-center rounded-md border px-2.5 text-xs transition-colors',
                active
                  ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                  : 'border-border/70 bg-background text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground',
              )}
            >
              {preset.name}
            </button>
          )
        })}

        {isCustomInput ? (
          <button
            type='button'
            onClick={() => openManageDialog(trimmedValue)}
            className='inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-primary/40 bg-primary/5 px-2.5 text-xs text-primary transition-colors hover:bg-primary/10'
          >
            <Plus className='size-3' />
            <span>存为预设</span>
          </button>
        ) : (
          <button
            type='button'
            onClick={() => openManageDialog('')}
            title='管理自定义预设'
            aria-label='管理自定义预设'
            className='inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-border/80 px-2 text-xs text-muted-foreground transition-colors hover:border-border hover:bg-muted/40 hover:text-foreground'
          >
            <SlidersHorizontal className='size-3' />
            <span>自定义</span>
          </button>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>管理自定义预设</DialogTitle>
            <DialogDescription>保存常用图标服务地址，方便一键切换。</DialogDescription>
          </DialogHeader>

          <form onSubmit={addPreset} className='space-y-3'>
            <Field label='名称' htmlFor='favicon-preset-name'>
              <Input
                id='favicon-preset-name'
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setError(null)
                }}
                maxLength={24}
                placeholder='例如：私有图标服务'
              />
            </Field>
            <Field
              label='服务地址'
              htmlFor='favicon-preset-url'
              hint='支持 {domain} 占位符或前缀拼接'
            >
              <Input
                id='favicon-preset-url'
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  setError(null)
                }}
                placeholder='https://example.com/icon/{domain}'
              />
            </Field>
            {error && <Notice kind='error'>{error}</Notice>}
            <DialogFooter>
              <Button type='button' variant='ghost' onClick={() => setDialogOpen(false)}>
                取消
              </Button>
              <Button type='submit'>添加</Button>
            </DialogFooter>
          </form>

          {customPresets.length > 0 && (
            <div className='space-y-1.5 border-t pt-3'>
              <p className='text-xs text-muted-foreground'>已保存</p>
              <div className='max-h-40 space-y-1 overflow-y-auto'>
                {customPresets.map((preset) => (
                  <div key={preset.url} className='flex items-center gap-2 rounded-md border px-2 py-1.5'>
                    <button
                      type='button'
                      onClick={() => {
                        onChange(preset.url)
                        setDialogOpen(false)
                      }}
                      className='min-w-0 flex-1 text-start text-sm transition-colors hover:text-primary'
                    >
                      <span className='block truncate'>{preset.name}</span>
                      <span className='block truncate text-xs text-muted-foreground'>{preset.url}</span>
                    </button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon'
                      className='size-7 text-muted-foreground transition-colors hover:text-destructive'
                      aria-label={`删除 ${preset.name}`}
                      onClick={() => removePreset(preset.url)}
                    >
                      <Trash2 className='size-3.5' />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
