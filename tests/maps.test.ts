import { describe, expect, it } from "vitest";
import {
  isAllowedGoogleMapsUrl,
  buildGoogleMapsHref,
  extractCoordsFromGoogleMapsUrl,
  extractCoordsFromGoogleMapsHtml,
} from "@/lib/maps";

describe("lib/maps", () => {
  it("valida únicamente URLs legítimas de Google Maps y bloquea SSRF o dominios ajenos", () => {
    expect(isAllowedGoogleMapsUrl("https://maps.app.goo.gl/abc123XYZ")).toBe(true);
    expect(isAllowedGoogleMapsUrl("https://goo.gl/maps/xyz789")).toBe(true);
    expect(isAllowedGoogleMapsUrl("https://www.google.com/maps/place/Cochabamba/@-17.3895,-66.1568,15z")).toBe(true);
    expect(isAllowedGoogleMapsUrl("https://maps.google.com/?q=-17.3895,-66.1568")).toBe(true);
    expect(isAllowedGoogleMapsUrl("https://www.google.com/maps?q=-17.3895,-66.1568")).toBe(true);
    expect(isAllowedGoogleMapsUrl("https://www.google.com.bo/maps/@-17.39,-66.15,16z")).toBe(true);

    expect(isAllowedGoogleMapsUrl("http://localhost:3000/maps")).toBe(false);
    expect(isAllowedGoogleMapsUrl("http://127.0.0.1/maps")).toBe(false);
    expect(isAllowedGoogleMapsUrl("http://169.254.169.254/latest")).toBe(false);
    expect(isAllowedGoogleMapsUrl("https://evil.example.com/maps/@-17.39,-66.15")).toBe(false);
    expect(isAllowedGoogleMapsUrl("https://www.google.com/search?q=silpancho")).toBe(false);
    expect(isAllowedGoogleMapsUrl("https://goo.gl/abc")).toBe(false);
  });

  it("extrae coordenadas priorizando el pin exacto (!3d!4d) sobre el centro de vista (@lat,lng)", () => {
    const withPin =
      "https://www.google.com/maps/place/Restaurante/@-17.400000,-66.200000,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-17.389512!4d-66.156821";
    expect(extractCoordsFromGoogleMapsUrl(withPin)).toEqual({
      lat: -17.389512,
      lng: -66.156821,
    });

    const viewportOnly = "https://www.google.com/maps/@-17.392345,-66.278412,17z";
    expect(extractCoordsFromGoogleMapsUrl(viewportOnly)).toEqual({
      lat: -17.392345,
      lng: -66.278412,
    });

    const queryUrl = "https://maps.google.com/?q=-17.5442,-65.8356";
    expect(extractCoordsFromGoogleMapsUrl(queryUrl)).toEqual({
      lat: -17.5442,
      lng: -65.8356,
    });

    const searchPathUrl = "https://www.google.com/maps/search/-17.6094,-66.0233";
    expect(extractCoordsFromGoogleMapsUrl(searchPathUrl)).toEqual({
      lat: -17.6094,
      lng: -66.0233,
    });

    expect(extractCoordsFromGoogleMapsUrl("https://www.google.com/maps/?q=0,0")).toBeNull();
    expect(extractCoordsFromGoogleMapsUrl("https://maps.app.goo.gl/sinCoordenadas")).toBeNull();
  });

  it("extrae coordenadas desde HTML devuelto por Google Maps", () => {
    const htmlWithMeta = `<meta property="og:image" content="https://maps.google.com/maps/api/staticmap?center=-17.3895%2C-66.1568&zoom=15">`;
    expect(extractCoordsFromGoogleMapsHtml(htmlWithMeta)).toEqual({
      lat: -17.3895,
      lng: -66.1568,
    });

    const htmlWithState = `<script>window.APP_INITIALIZATION_STATE=[[[1200,-66.1568,-17.3895],[null,null,-17.394123,-66.277456]]];</script>`;
    expect(extractCoordsFromGoogleMapsHtml(htmlWithState)).toEqual({
      lat: -17.394123,
      lng: -66.277456,
    });
  });

  it("construye enlaces de navegación usando google_maps_url cuando es válida", () => {
    expect(
      buildGoogleMapsHref({
        lat: -17.3895,
        lng: -66.1568,
        google_maps_url: "https://maps.app.goo.gl/miLocal123",
      })
    ).toBe("https://maps.app.goo.gl/miLocal123");

    expect(
      buildGoogleMapsHref({
        lat: -17.3895,
        lng: -66.1568,
        google_maps_url: "https://malicioso.com/phish",
      })
    ).toBe("https://www.google.com/maps/search/?api=1&query=-17.3895,-66.1568");
  });
});
