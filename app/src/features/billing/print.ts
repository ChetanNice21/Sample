/** Opens the print dialog with a readable file name ("Save as PDF" in the browser). */
export function printBill(fileName: string) {
  const old = document.title;
  document.title = fileName;
  const restore = () => {
    document.title = old;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.print();
}
