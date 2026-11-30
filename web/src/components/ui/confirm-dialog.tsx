'use client'

import * as React from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface ConfirmOptions {
  title: string
  description?: string
  confirmText?: string
  cancelText?: string
}

type ConfirmRequest = ConfirmOptions & {
  resolve: (confirmed: boolean) => void
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>

const ConfirmContext = React.createContext<ConfirmFn | null>(null)

export function ConfirmDialogProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = React.useState<ConfirmRequest | null>(null)
  const pendingRef = React.useRef<ConfirmRequest | null>(null)

  const confirm = React.useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      const next = typeof options === 'string' ? { title: options } : options
      const pending = { ...next, resolve }
      pendingRef.current = pending
      setRequest(pending)
    })
  }, [])

  const settle = React.useCallback((confirmed: boolean) => {
    const pending = pendingRef.current
    if (!pending) return
    pendingRef.current = null
    setRequest(null)
    pending.resolve(confirmed)
  }, [])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={request !== null}
        onOpenChange={(open) => {
          if (!open) settle(false)
        }}
      >
        {request && (
          <DialogContent showCloseButton={false} className='sm:max-w-sm'>
            <DialogHeader>
              <DialogTitle>{request.title}</DialogTitle>
              {request.description && (
                <DialogDescription>{request.description}</DialogDescription>
              )}
            </DialogHeader>
            <DialogFooter>
              <Button variant='outline' onClick={() => settle(false)}>
                {request.cancelText ?? '取消'}
              </Button>
              <Button variant='destructive' onClick={() => settle(true)}>
                {request.confirmText ?? '确认'}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): ConfirmFn {
  const confirm = React.useContext(ConfirmContext)
  if (!confirm) throw new Error('useConfirm 必须在 ConfirmDialogProvider 内使用')
  return confirm
}
