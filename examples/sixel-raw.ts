// Sends a small Sixel image straight to the terminal, without OpenTUI.
// Usage: bun examples/sixel-raw.ts
// You should see an orange square under the line below. If not, this terminal does not display Sixel.
const color = "#0;2;94;66;24"; // orange, in Sixel percent RGB
const row = "#0!160~"; // 160 pixels wide, 6 pixels tall
const rows = Array.from({ length: 16 }, () => row).join("-"); // 96 pixels tall
process.stdout.write("Raw Sixel test (an orange square should appear below):\n");
process.stdout.write(`\x1bPq${color}${rows}\x1b\\`);
process.stdout.write("\n\n\n\n\n\n\nEnd of test.\n");
