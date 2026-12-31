import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button touch-hit inline-flex shrink-0 items-center justify-center rounded-[4px] border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-[transform,background-color,color,border-color,opacity] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-spring)] outline-none select-none active:scale-[var(--motion-press-scale)] active:opacity-85 disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/30 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-[color-mix(in_oklab,var(--color-brand-fill)_88%,var(--color-canvas))]",
        outline:
          "border-border bg-card text-foreground hover:border-[var(--color-separator-strong)] hover:bg-[var(--color-fill-2)]",
        secondary:
          "bg-[var(--color-fill-2)] text-foreground hover:bg-[var(--color-fill)]",
        ghost:
          "hover:bg-[var(--color-fill-2)] hover:text-foreground",
        destructive:
          "bg-[var(--color-danger-soft)] text-destructive hover:bg-destructive/15 focus-visible:border-destructive/30 dark:hover:bg-destructive/25",
        link: "rounded-none text-[var(--color-brand-ink)] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 gap-1.5 px-4",
        xs: "h-6 gap-1 rounded-[4px] px-2.5 text-xs",
        sm: "h-8 gap-1 px-3 text-[13px]",
        lg: "h-11 gap-2 px-5",
        icon: "size-9",
        "icon-xs": "size-7",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
