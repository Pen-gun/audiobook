import { prisma } from "#src/lib/prisma-helper";
import { request } from "./helpers/request";

describe("GET /api/ready", () => {
  it("returns 200 ready when the database answers", async () => {
    const res = await request("/api/ready");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ status: "ready" });
  });

  it("returns 503 unavailable when the database query fails", async () => {
    const spy = vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(new Error("db down"));
    try {
      const res = await request("/api/ready");
      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ success: false, message: "unavailable", code: "UNAVAILABLE" });
    } finally {
      spy.mockRestore();
    }
  });
});
