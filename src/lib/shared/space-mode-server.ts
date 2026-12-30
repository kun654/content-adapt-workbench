import { cookies } from "next/headers";
import { isDemoSectionsEnabled } from "./demo-mode";
import { SPACE_MODE_COOKIE, type SpaceMode } from "./space-mode";

export async function getSpaceMode(): Promise<SpaceMode> {
  if (!isDemoSectionsEnabled()) return "real";
  try {
    const store = await cookies();
    return store.get(SPACE_MODE_COOKIE)?.value === "real" ? "real" : "demo";
  } catch {
    return "demo";
  }
}
