import assert from "node:assert/strict";
import { test } from "node:test";
import { haversine, routeAnimation, zoomAnimation, panAnimation } from "../src/map-anim.mjs";

test("haversine: calculates distance", () => {
  const d = haversine(40.7, -74.0, 51.5, -0.1);
  assert.ok(d > 5000 && d < 6000, `got ${d}`);
});

test("routeAnimation: generates keyframes", () => {
  const pts = [
    { lat: 40.7, lon: -74.0, label: "New York" },
    { lat: 51.5, lon: -0.1, label: "London" },
  ];
  const r = routeAnimation(pts, { duration: 5 });
  assert.ok(r.totalDistance > 0);
  assert.ok(r.keyframes.length >= 2);
  assert.ok(r.svgPath.includes("M"));
});

test("routeAnimation: empty waypoints", () => {
  const r = routeAnimation([]);
  assert.equal(r.totalDistance, 0);
  assert.equal(r.keyframes.length, 0);
});

test("zoomAnimation: generates zoom keyframes", () => {
  const r = zoomAnimation({ lat: 40.7, lon: -74.0 }, 1, 5, 2);
  assert.ok(r.keyframes.length > 2);
  assert.equal(r.keyframes[0].zoom, 1);
  assert.equal(r.keyframes[r.keyframes.length - 1].zoom, 5);
});

test("panAnimation: generates pan keyframes", () => {
  const r = panAnimation({ lat: 40.7, lon: -74.0 }, { lat: 51.5, lon: -0.1 }, 2);
  assert.ok(r.keyframes.length > 2);
  assert.ok(Math.abs(r.keyframes[0].lat - 40.7) < 0.01);
});