import { request } from "./helpers/request";
it("GET /api/health returns ok", async () => {
  const res = await request("/api/health");
  expect(res.status).toBe(200);
  expect(res.body.data).toMatchObject({ status: "ok", service: "audiobook-backend" });
});
