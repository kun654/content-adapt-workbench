import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-[14px] border border-transparent bg-[var(--color-fill-2)] px-4 py-2.5 text-[15px] leading-relaxed text-foreground transition-[border-color,background-color] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-standard)] outline-none placeholder:text-[var(--color-placeholder)] focus-visible:border-[var(--color-brand)] focus-visible:bg-card disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
