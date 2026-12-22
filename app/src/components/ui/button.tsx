import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// DS button: 48 high, radius 12, 16/700, padding 0 18, gap 8, 20 px icons, disabled opacity .45.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-[12px] border border-transparent font-sans font-bold text-center transition-colors outline-none select-none focus-visible:border-2 focus-visible:border-ring focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2 active:translate-y-px disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "bg-surface2 text-foreground hover:bg-[color-mix(in_oklab,var(--dd-surface2),var(--dd-text)_6%)]",
        outline: "border-[1.5px] border-border bg-transparent text-foreground hover:bg-surface2",
        ghost: "bg-transparent text-primary hover:bg-surface2",
        destructive: "border-[1.5px] border-danger bg-danger-bg text-danger hover:bg-[color-mix(in_oklab,var(--dd-danger-bg),var(--dd-danger)_8%)]",
        link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-12 px-[18px] py-1.5 text-body",
        sm: "min-h-11 rounded-[10px] px-3.5 py-1 text-label [&_svg:not([class*='size-'])]:size-4",
        lg: "min-h-14 px-6 py-2 text-row",
        icon: "size-12",
        "icon-sm": "size-11 rounded-[10px]",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  block,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, block, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
