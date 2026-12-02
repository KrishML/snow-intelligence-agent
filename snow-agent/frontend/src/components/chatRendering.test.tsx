import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown, safeUrl } from "./Markdown";
import { SourceChips, chipText } from "./SourceChips";

describe("Markdown sanitising", () => {
  it("renders hostile strings as inert text", () => {
    const { container } = render(
      <Markdown>
        {[
          "<script>alert(1)</script>",
          '<img src=x onerror="alert(1)">',
          "[click](javascript:alert(1))",
          "![track](https://evil.example/pixel.png)",
          "<a href=\"javascript:alert(1)\">raw</a>",
        ].join("\n\n")}
      </Markdown>,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();
    for (const a of container.querySelectorAll("a")) {
      expect(a.getAttribute("href")).not.toMatch(/^javascript:/i);
    }
    expect(container.innerHTML).not.toContain("evil.example/pixel.png\"");
  });

  it("keeps safe links, opens them safely, and renders formatting", () => {
    render(<Markdown>{"**Bold** and [site](https://example.com) plus\n\n- one\n- two"}</Markdown>);
    const link = screen.getByRole("link", { name: "site" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByText("Bold").tagName).toBe("STRONG");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("only allows http, https and mailto", () => {
    expect(safeUrl("https://a.b")).toBe("https://a.b");
    expect(safeUrl("mailto:x@y.z")).toBe("mailto:x@y.z");
    expect(safeUrl("javascript:alert(1)")).toBe("");
    expect(safeUrl("data:text/html,x")).toBe("");
    expect(safeUrl("JaVaScRiPt:alert(1)")).toBe("");
  });
});

describe("SourceChips", () => {
  const now = Date.parse("2026-12-02T10:00:00Z");

  it("describes source and age", () => {
    expect(chipText({ name: "fetch_live_snow", source: "live", as_of: "2026-12-02T09:55:00Z" }, now)).toBe(
      "snow: Live · 5 min ago",
    );
    expect(chipText({ name: "filter_results", source: "weekly_run", as_of: "2026-11-29T10:00:00Z" }, now)).toBe(
      "rankings: Weekly run · 3 days ago",
    );
    expect(chipText({ name: "fetch_live_snow", source: "unavailable", as_of: null }, now)).toBe(
      "snow: Not available",
    );
  });

  it("collapses repeated identical sources", () => {
    const chip = { name: "fetch_live_snow", source: "live" as const, as_of: "2026-12-02T09:55:00Z" };
    render(<SourceChips sources={[chip, chip, { ...chip, name: "fetch_webcam", source: "webcam" }]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
