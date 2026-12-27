import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type Config = { readonly authenticate?: (request: Request | undefined) => Promise<unknown> }

const { createServer, start } = vi.hoisted(() => {
  const start = vi.fn((_transport: unknown) => Promise.resolve())
  const server = { addResource: () => undefined, addTool: () => undefined, start }
  return { createServer: vi.fn((_config: unknown) => server), start }
})
vi.mock("somamcp/node", async (original) => ({
  ...(await original<typeof import("somamcp/node")>()),
  createServer,
}))
// Startup refreshes the index from the web; a test must not.
vi.mock("../src/scraper/index-scraper.js", () => ({ ensureIndex: () => new Promise(() => undefined) }))

const startWith = async (env: Record<string, string>) => {
  Object.entries({ MCP_HOST: undefined, ...env }).forEach(([name, value]) => vi.stubEnv(name, value))
  await import("../src/index.js")
  await vi.waitFor(() => expect(start).toHaveBeenCalled())
  return { config: createServer.mock.calls[0]?.[0] as Config, transport: start.mock.calls[0]?.[0] }
}

const request = (headers: Record<string, string> = {}) =>
  new Request("http://localhost:8000/mcp", { headers, method: "POST" })

describe("who may call the server", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("requires the token over HTTP, on localhost and for no website by default", async () => {
    const { config, transport } = await startWith({ MCP_HTTP_TOKEN: "secret", MCP_TRANSPORT: "httpStream" })
    expect(transport).toMatchObject({ httpStream: { cors: false, host: "127.0.0.1" } })
    await expect(config.authenticate?.(request())).rejects.toMatchObject({ status: 401 })
    await expect(config.authenticate?.(request({ authorization: "Bearer secret" }))).resolves.toBeDefined()
  })

  it("asks for nothing on stdio", async () => {
    const { config, transport } = await startWith({ MCP_TRANSPORT: "stdio" })
    expect(transport).toEqual({ transportType: "stdio" })
    await expect(config.authenticate?.(undefined)).resolves.toBeDefined()
  })
})
