import { hasPremium } from "@/lib/constants/commerce";

describe("hasPremium", () => {
  it("is premium for bought Premium, the bundle, and the early adopters' gift", () => {
    expect(hasPremium(new Set(["kiwiguide_premium"]))).toBe(true);
    expect(hasPremium(new Set(["kiwiguide_trip_premium"]))).toBe(true);
    expect(hasPremium(new Set(["kiwiguide_early_adopter"]))).toBe(true);
  });

  it("is not premium for a trip alone or nothing", () => {
    expect(hasPremium(new Set(["kiwiguide_trip"]))).toBe(false);
    expect(hasPremium(new Set())).toBe(false);
  });
});
