/** @type {import('tailwindcss').Config} */
// Colours come from CSS variables in src/index.css so a theme can swap them in one place.
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const names = ["canvas", "surface", "surface-muted", "surface-sunken", "line", "line-strong", "ink", "ink-soft", "muted", "on-primary", "primary", "primary-hover", "accent", "link", "focus", "info-soft", "info-line", "info-edge", "info-ink", "danger-soft", "danger-line", "danger-ink", "danger-ink-strong", "danger", "danger-hover", "warning-soft", "warning-soft-strong", "warning-line", "warning-ink", "warning-ink-soft", "success-soft", "success-ink", "chart-snow", "chart-temp", "overlay"];

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: Object.fromEntries(names.map((name) => [name, token(name)])),
    },
  },
  plugins: [],
};
