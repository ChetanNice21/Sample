/** A customer's vendors are told apart by colour (tokens vendor-1..3), always next to the vendor's name. */
export const VENDOR_STYLE = [
  { dot: "bg-vendor-1", on: "border-vendor-1 bg-vendor-1 text-background", off: "border-vendor-1 text-vendor-1", text: "text-vendor-1", ring: "border-vendor-1" },
  { dot: "bg-vendor-2", on: "border-vendor-2 bg-vendor-2 text-background", off: "border-vendor-2 text-vendor-2", text: "text-vendor-2", ring: "border-vendor-2" },
  { dot: "bg-vendor-3", on: "border-vendor-3 bg-vendor-3 text-background", off: "border-vendor-3 text-vendor-3", text: "text-vendor-3", ring: "border-vendor-3" },
] as const;

export const vendorStyle = (index: number) => VENDOR_STYLE[index % VENDOR_STYLE.length]!;
