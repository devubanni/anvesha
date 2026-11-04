import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env.js";
import { ApiError } from "../utils/errors.js";
import { success } from "../utils/responses.js";

export const locationsRouter = Router();

const resultSchema = z
  .object({
    name: z.string().optional(),
    display_name: z.string(),
    lat: z.string(),
    lon: z.string(),
    type: z.string().optional(),
    address: z.record(z.unknown()).optional(),
  })
  .passthrough();

type LocationResult = {
  name: string;
  label: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  type: string;
};

const cache = new Map<
  string,
  { expiresAt: number; results: LocationResult[] }
>();
let nextProviderRequest = Promise.resolve();
let lastProviderRequestAt = 0;

function areaLabel(
  name: string,
  address: Record<string, unknown> | undefined,
  displayName: string,
) {
  const locality = [
    address?.neighbourhood,
    address?.suburb,
    address?.city_district,
  ].find((value) => typeof value === "string");
  const city = [
    address?.city,
    address?.town,
    address?.village,
    address?.county,
  ].find((value) => typeof value === "string");
  const state = address?.state;
  const country = address?.country;
  return (
    [
      ...new Set(
        [name, locality, city, state, country].filter(
          (value): value is string =>
            typeof value === "string" && value.length > 0,
        ),
      ),
    ]
      .join(", ")
      .slice(0, 160) || displayName.slice(0, 160)
  );
}

async function waitForProviderSlot() {
  const slot = nextProviderRequest.then(async () => {
    const delay = Math.max(0, 1000 - (Date.now() - lastProviderRequestAt));
    if (delay > 0)
      await new Promise<void>((resolve) => setTimeout(resolve, delay));
    lastProviderRequestAt = Date.now();
  });
  nextProviderRequest = slot.catch(() => undefined);
  await slot;
}

const placeSearchRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (request) => {
    const query = request.query.q;
    if (typeof query !== "string") return false;
    const cached = cache.get(query.trim().toLocaleLowerCase());
    return Boolean(cached && cached.expiresAt > Date.now());
  },
});

locationsRouter.get(
  "/locations/search",
  placeSearchRateLimit,
  async (request, response, next) => {
    try {
      const { query } = z
        .object({ q: z.string().trim().min(2).max(100) })
        .transform(({ q }) => ({ query: q }))
        .parse(request.query);
      const cacheKey = query.toLocaleLowerCase();
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now())
        return success(response, { results: cached.results });

      await waitForProviderSlot();
      const url = new URL(env.LOCATION_SEARCH_URL);
      url.search = new URLSearchParams({
        q: query,
        format: "jsonv2",
        addressdetails: "1",
        limit: "6",
      }).toString();

      let upstream: Response;
      try {
        upstream = await fetch(url, {
          headers: {
            Accept: "application/json",
            "Accept-Language": "en",
            "User-Agent": `Anvesha/1.0 (location search; ${env.FRONTEND_ORIGIN})`,
          },
          signal: AbortSignal.timeout(5000),
        });

        locationsRouter.get(
          "/locations/reverse",
          async (request, response, next) => {
            try {
              const { latitude, longitude } = z
                .object({
                  lat: z
                    .string()
                    .trim()
                    .min(1)
                    .transform(Number)
                    .pipe(z.number().finite().min(-90).max(90)),
                  lon: z
                    .string()
                    .trim()
                    .min(1)
                    .transform(Number)
                    .pipe(z.number().finite().min(-180).max(180)),
                })
                .transform(({ lat, lon }) => ({
                  latitude: lat,
                  longitude: lon,
                }))
                .parse(request.query);
              await waitForProviderSlot();
              const url = new URL(env.LOCATION_REVERSE_URL);
              url.search = new URLSearchParams({
                lat: String(latitude),
                lon: String(longitude),
                format: "jsonv2",
                addressdetails: "1",
                zoom: "14",
              }).toString();

              let upstream: Response;
              try {
                upstream = await fetch(url, {
                  headers: {
                    Accept: "application/json",
                    "Accept-Language": "en",
                    "User-Agent": `Anvesha/1.0 (location lookup; ${env.FRONTEND_ORIGIN})`,
                  },
                  signal: AbortSignal.timeout(5000),
                });
              } catch {
                throw new ApiError(
                  502,
                  "LOCATION_LOOKUP_UNAVAILABLE",
                  "Your approximate area could not be determined. Please enter it manually.",
                );
              }
              if (!upstream.ok)
                throw new ApiError(
                  502,
                  "LOCATION_LOOKUP_UNAVAILABLE",
                  "The map service could not determine your approximate area.",
                );

              let payload: unknown;
              try {
                payload = await upstream.json();
              } catch {
                throw new ApiError(
                  502,
                  "LOCATION_LOOKUP_INVALID_RESPONSE",
                  "The map service returned an unreadable location response.",
                );
              }
              const parsed = resultSchema.safeParse(payload);
              if (!parsed.success)
                throw new ApiError(
                  502,
                  "LOCATION_LOOKUP_INVALID_RESPONSE",
                  "The map service returned an invalid location response.",
                );
              const place = parsed.data;
              const address = place.address ?? {};
              const locality = [
                address.suburb,
                address.neighbourhood,
                address.city_district,
                address.city,
                address.town,
                address.village,
                address.county,
              ].find((value) => typeof value === "string");
              const country = address.country;
              const name =
                (typeof locality === "string" && locality) ||
                place.name?.trim() ||
                place.display_name.split(",")[0]?.trim() ||
                "";
              const city = name.slice(0, 100);
              if (!city || typeof country !== "string" || !country.trim())
                throw new ApiError(
                  404,
                  "LOCATION_LOOKUP_NOT_FOUND",
                  "No nearby city or country could be identified. Please enter it manually.",
                );
              const resolvedLatitude = Number(place.lat);
              const resolvedLongitude = Number(place.lon);
              if (
                !Number.isFinite(resolvedLatitude) ||
                !Number.isFinite(resolvedLongitude)
              )
                throw new ApiError(
                  502,
                  "LOCATION_LOOKUP_INVALID_RESPONSE",
                  "The map service returned invalid location coordinates.",
                );
              success(response, {
                city,
                country: country.trim().slice(0, 80),
                label: areaLabel(name, address, place.display_name),
                latitude: resolvedLatitude,
                longitude: resolvedLongitude,
              });
            } catch (error) {
              next(error);
            }
          },
        );
      } catch {
        throw new ApiError(
          502,
          "LOCATION_SEARCH_UNAVAILABLE",
          "Place search is temporarily unavailable. Please try again.",
        );
      }
      if (!upstream.ok)
        throw new ApiError(
          502,
          "LOCATION_SEARCH_UNAVAILABLE",
          "The map service could not complete this place search. Please try again.",
        );

      let payload: unknown;
      try {
        payload = await upstream.json();
      } catch {
        throw new ApiError(
          502,
          "LOCATION_SEARCH_INVALID_RESPONSE",
          "The map service returned an unreadable place search response.",
        );
      }
      const parsed = z.array(resultSchema).safeParse(payload);
      if (!parsed.success)
        throw new ApiError(
          502,
          "LOCATION_SEARCH_INVALID_RESPONSE",
          "The map service returned invalid place search results.",
        );

      const results = parsed.data.flatMap((place) => {
        const latitude = Number(place.lat);
        const longitude = Number(place.lon);
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        )
          return [];
        const name =
          place.name?.trim() || place.display_name.split(",")[0]?.trim() || "";
        const address = place.address ?? {};
        const city =
          [
            address.city,
            address.town,
            address.village,
            address.municipality,
            address.county,
          ].find((value): value is string => typeof value === "string") ??
          name;
        const country =
          typeof address.country === "string" ? address.country.trim() : "";
        return [
          {
            name: name.slice(0, 100),
            label: areaLabel(name, place.address, place.display_name),
            city: city.slice(0, 100),
            country: country.slice(0, 80),
            latitude,
            longitude,
            type: place.type ?? "place",
          },
        ];
      });
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, results });
      return success(response, { results });
    } catch (error) {
      next(error);
    }
  },
);
