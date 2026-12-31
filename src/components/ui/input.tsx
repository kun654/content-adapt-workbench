import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-[4px] border border-border bg-card px-3 py-2 text-sm text-foreground transition-[border-color,background-color] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-standard)] outline-none file:inline-flex file:h-7 file:items-center file:rounded-[3px] file:border-0 file:bg-secondary file:px-3 file:text-sm file:font-medium file:text-foreground placeholder:text-[var(--color-placeholder)] focus-visible:border-[var(--color-ink)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
