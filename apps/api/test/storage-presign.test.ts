// Presigned URLs are signed for the browser-facing endpoint (S3_PRESIGN_ENDPOINT),
// while server-side operations keep using S3_ENDPOINT (e.g. the compose network name).

const ORIGINAL = process.env.S3_PRESIGN_ENDPOINT;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.S3_PRESIGN_ENDPOINT;
  else process.env.S3_PRESIGN_ENDPOINT = ORIGINAL;
  vi.resetModules();
});

async function loadStorage() {
  vi.resetModules();
  return import("#src/lib/storage");
}

describe("S3_PRESIGN_ENDPOINT", () => {
  it("signs GET and PUT URLs for the presign host; server ops keep S3_ENDPOINT", async () => {
    process.env.S3_PRESIGN_ENDPOINT = "http://public.example.test:9000";
    const storage = await loadStorage();

    const get = new URL((await storage.presignGet("audio/b1/x.mp3")).url);
    expect(get.host).toBe("public.example.test:9000");
    const put = new URL((await storage.presignPut("audio/b1/x.mp3", "audio/mpeg", 10)).url);
    expect(put.host).toBe("public.example.test:9000");

    const internal = new URL(process.env.S3_ENDPOINT!);
    const endpoint = await storage.s3ClientsForTest().server.config.endpoint!();
    expect(endpoint.hostname).toBe(internal.hostname);
    expect(String(endpoint.port)).toBe(internal.port);
  });

  it("falls back to S3_ENDPOINT when unset", async () => {
    delete process.env.S3_PRESIGN_ENDPOINT;
    const storage = await loadStorage();
    const get = new URL((await storage.presignGet("audio/b1/x.mp3")).url);
    expect(get.host).toBe(new URL(process.env.S3_ENDPOINT!).host);
  });
});
