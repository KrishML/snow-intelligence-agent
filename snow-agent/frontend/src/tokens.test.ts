import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(__dirname);
const css = readFileSync(join(src, "index.css"), "utf8");

const token = (name: string): [number, number, number] => {
  const match = css.match(new RegExp(`--c-${name}:\\s*(\\d+) (\\d+) (\\d+);`));
  if (!match) throw new Error(`missing token ${name}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const luminance = ([r, g, b]: [number, number, number]) => {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};
const contrast = (fg: string, bg: string) => {
  const [a, b] = [luminance(token(fg)), luminance(token(bg))].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

// Every foreground/background pair the components use for text must reach WCAG AA (4.5:1).
const PAIRS: [string, string][] = [
  ["ink", "canvas"], ["ink", "surface"], ["ink-soft", "surface"], ["muted", "surface"],
  ["muted", "canvas"], ["muted", "surface-muted"], ["muted", "surface-sunken"],
  ["on-primary", "primary"], ["on-primary", "primary-hover"], ["link", "surface"], ["link", "canvas"],
  ["info-ink", "info-soft"], ["danger-ink", "danger-soft"], ["danger-ink-strong", "danger-soft"],
  ["danger", "surface"], ["danger-ink", "danger-hover"], ["warning-ink", "warning-soft"],
  ["warning-ink", "warning-soft-strong"], ["warning-ink-soft", "surface"], ["success-ink", "success-soft"],
];

describe("design tokens", () => {
  it.each(PAIRS)("%s on %s meets WCAG AA contrast", (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps hard-coded palette colours out of components", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx$/.test(entry) && !/\.test\./.test(entry)) {
          const text = readFileSync(path, "utf8");
          const hit = text.match(/\b(?:bg|text|border|fill|stroke|divide|ring|outline)-(?:slate|gray|sky|red|amber|emerald|white|black)\b[\w/-]*/);
          if (hit) offenders.push(`${entry}: ${hit[0]}`);
          if (/#[0-9a-fA-F]{3,8}\b/.test(text)) offenders.push(`${entry}: hex colour`);
        }
      }
    };
    walk(src);
    expect(offenders).toEqual([]);
  });
});
