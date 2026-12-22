import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useIsPhone } from "@/hooks/useMediaQuery";

/** Vaul sheet on phones, centred dialog from tablet up. Same content either way. */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  footer,
  icon,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  footer?: ReactNode;
  /** Tile shown beside the title (RS_m: the warning icon). */
  icon?: ReactNode;
  children: ReactNode;
}) {
  const phone = useIsPhone();
  if (phone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          <DrawerHeader>
            {icon ? <div className="flex items-center gap-3">{icon}<DrawerTitle>{title}</DrawerTitle></div> : <DrawerTitle>{title}</DrawerTitle>}
            {description && <DrawerDescription>{description}</DrawerDescription>}
          </DrawerHeader>
          <div className="overflow-y-auto">{children}</div>
          {footer && <DrawerFooter>{footer}</DrawerFooter>}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          {icon ? <div className="flex items-center gap-3">{icon}<DialogTitle>{title}</DialogTitle></div> : <DialogTitle>{title}</DialogTitle>}
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div>{children}</div>
        {footer && <div className="flex flex-col gap-2 pt-2">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}
