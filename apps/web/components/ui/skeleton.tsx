import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("motion-safe:animate-pulse motion-safe:[animation-duration:1.5s] rounded-sm bg-placeholder", className)}
      {...props}
    />
  )
}

export { Skeleton }
