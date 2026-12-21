import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useTheme } from "@/lib/theme"

/** Sonner styled as the DS toast: inverted colours, radius 14, 52 high, toast shadow. */
function Toaster(props: ToasterProps) {
  const { theme } = useTheme()
  return (
    <Sonner
      theme={theme}
      position="bottom-center"
      offset={{ bottom: 88 }}
      mobileOffset={{ bottom: 88 }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex min-h-13 w-[calc(100vw-32px)] max-w-[420px] items-center gap-3 rounded-[14px] bg-foreground py-1.5 pr-1.5 pl-4 text-background shadow-toast font-sans text-label font-semibold",
          title: "flex-1",
          icon: "[&_svg]:size-5 [&_svg]:stroke-3",
          actionButton:
            "ml-auto h-11 rounded-[10px] px-3 text-label font-bold underline underline-offset-2",
          cancelButton: "h-11 px-3 text-label",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
