import { get, type Server } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { app } from "../src/app.js";

let server: Server;
let baseUrl: URL;

beforeAll(async () => {
  server = app.listen(0);
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = new URL(`http://127.0.0.1:${address.port}`);
});

afterAll(async () => {
  server.close();
  await once(server, "close");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function getJson(path: string) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const request = get(new URL(path, baseUrl), (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        body += chunk;
      });
      response.on("end", () => {
        resolve({ status: response.statusCode ?? 0, body });
      });
    });
    request.on("error", reject);
  });
}

describe("place search", () => {
  it("returns matching map places with approximate labels and preview coordinates", async () => {
    const providerFetch = vi.fn(async () =>
      Response.json([
        {
          name: "Cubbon Park",
          display_name: "Cubbon Park, Bengaluru, Karnataka, India",
          lat: "12.9763",
          lon: "77.5929",
          type: "park",
          address: {
            city: "Bengaluru",
            state: "Karnataka",
            country: "India",
          },
        },
      ]),
    );
    vi.stubGlobal("fetch", providerFetch);

    const response = await getJson(
      "/api/locations/search?q=Cubbon%20Park%20integration",
    );
    const parsed = JSON.parse(response.body);

    expect(response.status).toBe(200);
    expect(parsed.data.results).toEqual([
      {
        name: "Cubbon Park",
        label: "Cubbon Park, Bengaluru, Karnataka, India",
        city: "Bengaluru",
        country: "India",
        latitude: 12.9763,
        longitude: 77.5929,
        type: "park",
      },
    ]);
    expect(providerFetch).toHaveBeenCalledOnce();
    const [url, options] = providerFetch.mock.calls[0]!;
    expect(String(url)).toContain("nominatim.openstreetmap.org/search");
    expect(options?.headers).toMatchObject({
      "User-Agent": expect.stringContaining("Anvesha/1.0"),
    });

    const cached = await getJson(
      "/api/locations/search?q=Cubbon%20Park%20integration",
    );
    expect(JSON.parse(cached.body).data.results).toEqual(parsed.data.results);
    expect(providerFetch).toHaveBeenCalledOnce();
  });

  it("rejects too-short searches before contacting the map provider", async () => {
    const providerFetch = vi.fn();
    vi.stubGlobal("fetch", providerFetch);

    const response = await getJson("/api/locations/search?q=x");

    expect(response.status).toBe(400);
    expect(JSON.parse(response.body).error.code).toBe("VALIDATION_ERROR");
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it("resolves an explicitly requested device location to an approximate area", async () => {
    const providerFetch = vi.fn(async () =>
      Response.json({
        name: "Indiranagar",
        display_name: "Indiranagar, Bengaluru, Karnataka, India",
        lat: "12.9784",
        lon: "77.6408",
        type: "suburb",
        address: {
          suburb: "Indiranagar",
          city: "Bengaluru",
          state: "Karnataka",
          country: "India",
        },
      }),
    );
    vi.stubGlobal("fetch", providerFetch);

    const response = await getJson(
      "/api/locations/reverse?lat=12.9784&lon=77.6408",
    );
    const parsed = JSON.parse(response.body);

    expect(response.status).toBe(200);
    expect(parsed.data).toEqual({
      city: "Indiranagar",
      country: "India",
      label: "Indiranagar, Bengaluru, Karnataka, India",
      latitude: 12.9784,
      longitude: 77.6408,
    });
    const [url] = providerFetch.mock.calls[0]!;
    expect(String(url)).toContain("nominatim.openstreetmap.org/reverse");
    expect(String(url)).toContain("lat=12.9784");
    expect(String(url)).toContain("lon=77.6408");
  });

  it("rejects invalid coordinates without contacting the map provider", async () => {
    const providerFetch = vi.fn();
    vi.stubGlobal("fetch", providerFetch);

    const response = await getJson("/api/locations/reverse?lat=91&lon=77");

    expect(response.status).toBe(400);
    expect(JSON.parse(response.body).error.code).toBe("VALIDATION_ERROR");
    expect(providerFetch).not.toHaveBeenCalled();
  });
});
