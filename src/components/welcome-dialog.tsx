'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Sparkles, Users, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const DISMISSED_KEY = 'funnybone-welcome-dismissed-v1'

export function WelcomeDialog() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (pathname !== '/') return
    const frame = window.requestAnimationFrame(() => {
      try {
        if (!window.localStorage.getItem(DISMISSED_KEY)) setOpen(true)
      } catch {
        setOpen(true)
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [pathname])

  const dismiss = (nextOpen: boolean) => {
    if (!nextOpen) {
      try { window.localStorage.setItem(DISMISSED_KEY, 'true') } catch {}
    }
    setOpen(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={dismiss}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl border-border/80
        bg-card p-6 text-card-foreground shadow-2xl sm:max-w-lg sm:p-8">
        <DialogHeader className="items-center text-center">
          <div className="mb-2 grid h-14 w-14 place-items-center rounded-2xl
            bg-primary/15 text-primary ring-1 ring-primary/20">
            <Sparkles className="h-7 w-7" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Welcome to FunnyBone
          </p>
          <DialogTitle className="text-3xl font-bold tracking-tight sm:text-4xl">
            Where your pictures get a sense of humor.
          </DialogTitle>
          <DialogDescription className="max-w-md text-base leading-7">
            Turn photos into witty captions, discover the community’s funniest takes, and vote
            for the ones that make you laugh.
          </DialogDescription>
        </DialogHeader>
        <div className="my-2 grid gap-3 sm:grid-cols-3">
          {[
            { icon: Zap, label: 'Make a meme', detail: 'Upload a photo and get caption ideas.' },
            { icon: Sparkles, label: 'Find a favorite',
              detail: 'Explore what is trending or brand new.' },
            { icon: Users, label: 'Join the fun',
              detail: 'Vote, save, and share with the community.' },
          ].map(({ icon: Icon, label, detail }) => (
            <div key={label} className="rounded-xl border border-border bg-background/70
              p-3 text-center">
              <Icon className="mx-auto mb-2 h-5 w-5 text-primary" />
              <p className="text-sm font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {detail}
              </p>
            </div>
          ))}
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
          <Button asChild className="w-full rounded-xl" onClick={() => dismiss(false)}>
            <Link href="/new">Create your first meme</Link>
          </Button>
          <Button variant="ghost" className="w-full rounded-xl" onClick={() => dismiss(false)}>
            Take me to the feed
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
