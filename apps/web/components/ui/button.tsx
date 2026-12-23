import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

// Design system §8.1. Heights: sm 32, md 40, lg 48. Under pointer: coarse the hit area is at least 44px.
const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-[color,background-color,border-color,transform] duration-fast ease-standard active:scale-[0.98] active:duration-[80ms] disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100 aria-busy:cursor-progress aria-busy:[&>svg:not([data-slot=spinner])]:hidden [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
        secondary:
          "border border-input bg-transparent text-foreground hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
        link: "text-primary underline-offset-4 hover:underline",
        destructive: "bg-destructive text-white hover:bg-destructive/90 dark:text-primary-foreground",
      },
      size: {
        sm: "h-8 px-3 text-small pointer-coarse:min-h-11",
        md: "h-10 px-4 text-body pointer-coarse:min-h-11",
        lg: "h-12 px-6 text-body pointer-coarse:min-h-11",
        "icon-sm": "size-8 pointer-coarse:size-11",
        "icon-md": "size-10 pointer-coarse:size-11",
        "icon-lg": "size-12 pointer-coarse:size-12",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
)

function Button({
  className,
  variant = "primary",
  size = "md",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"
  const isIcon = size?.startsWith("icon") ?? false

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? (
        children
      ) : loading && !isIcon ? (
        <>
          {/* Keep the label (and any icon) in the layout so the button does not change width. opacity-0, not invisible: the button must keep its accessible name. */}
          <span className="inline-flex items-center justify-center gap-2 opacity-0">{children}</span>
          <Loader2
            aria-hidden
            data-slot="spinner"
            className="absolute inset-0 m-auto motion-safe:animate-spin"
          />
        </>
      ) : (
        <>
          {loading ? (
            <Loader2 aria-hidden data-slot="spinner" className="motion-safe:animate-spin" />
          ) : null}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
