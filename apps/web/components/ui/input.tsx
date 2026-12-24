import * as React from "react"

import { cn } from "@/lib/utils"

// Design system §8.2: 40px tall, 1px border, hover border darkens, focus uses the global 2px ring outline.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-body transition-colors duration-fast ease-standard selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-small file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive pointer-coarse:h-11",
        className
      )}
      {...props}
    />
  )
}

export { Input }
