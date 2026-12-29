import { describe, expect, it } from "vitest";
import { isDemoSectionsEnabled } from "./demo-mode";

describe("isDemoSectionsEnabled", () => {
  it("enables demo sections outside production", () => {
    expect(isDemoSectionsEnabled("development")).toBe(true);
    expect(isDemoSectionsEnabled("test")).toBe(true);
    expect(isDemoSectionsEnabled(undefined)).toBe(true);
  });

  it("disables demo sections in production builds", () => {
    expect(isDemoSectionsEnabled("production")).toBe(false);
  });
});
