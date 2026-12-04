/**
 * Map animation: generates animated route data for geography-style
 * documentaries (Wendover/RealLifeLore style). Produces SVG path
 * data and timing for animated route drawing.
 *
 * Pure: takes waypoints and produces animation keyframes.
 */

/**
 * Calculate distance between two lat/lon points (Haversine).
 * @param {number} lat1 @param {number} lon1 @param {number} lat2 @param {number} lon2
 * @returns {number} distance in km
 */
export function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Generate animation keyframes for a route.
 * @param {{ lat: number, lon: number, label?: string, at?: number }[]} waypoints
 * @param {{ duration?: number, easing?: string }} [o]
 * @returns {{ totalDistance: number, keyframes: { time: number, lat: number, lon: number, label?: string, progress: number }[], svgPath: string }}
 */
export function routeAnimation(waypoints, o = {}) {
  const pts = Array.isArray(waypoints) ? waypoints : [];
  if (pts.length < 2) return { totalDistance: 0, keyframes: [], svgPath: "" };

  const duration = Number(o.duration) || 10;
  const distances = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = haversine(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
    distances.push(d);
    total += d;
  }

  const keyframes = [];
  let elapsed = 0;
  keyframes.push({ time: 0, lat: pts[0].lat, lon: pts[0].lon, label: pts[0].label, progress: 0 });

  for (let i = 0; i < distances.length; i++) {
    const segDuration = total > 0 ? (distances[i] / total) * duration : duration / distances.length;
    elapsed += segDuration;
    keyframes.push({
      time: Math.round(elapsed * 100) / 100,
      lat: pts[i + 1].lat,
      lon: pts[i + 1].lon,
      label: pts[i + 1].label,
      progress: Math.round(((i + 1) / distances.length) * 100) / 100,
    });
  }

  // SVG path (simplified Mercator projection)
  const svgPath = pts.map((p, i) => {
    const x = ((p.lon + 180) / 360) * 1000;
    const y = (1 - Math.log(Math.tan(p.lat * Math.PI / 180 / 2 + Math.PI / 4)) / Math.PI) / 2 * 1000;
    return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");

  return { totalDistance: Math.round(total), keyframes, svgPath };
}

/**
 * Generate a zoom animation (zoom in on a point).
 * @param {{ lat: number, lon: number }} center
 * @param {number} fromZoom @param {number} toZoom
 * @param {number} duration
 * @returns {{ keyframes: { time: number, zoom: number }[] }}
 */
export function zoomAnimation(center, fromZoom, toZoom, duration = 3) {
  const steps = Math.max(2, Math.round(duration * 10));
  const keyframes = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
    keyframes.push({
      time: Math.round((t * duration) * 100) / 100,
      zoom: Math.round((fromZoom + (toZoom - fromZoom) * eased) * 100) / 100,
    });
  }
  return { keyframes };
}

/**
 * Generate a pan animation (move from one point to another).
 * @param {{ lat: number, lon: number }} from @param {{ lat: number, lon: number }} to
 * @param {number} duration
 * @returns {{ keyframes: { time: number, lat: number, lon: number }[] }}
 */
export function panAnimation(from, to, duration = 2) {
  const steps = Math.max(2, Math.round(duration * 10));
  const keyframes = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
    keyframes.push({
      time: Math.round((t * duration) * 100) / 100,
      lat: from.lat + (to.lat - from.lat) * eased,
      lon: from.lon + (to.lon - from.lon) * eased,
    });
  }
  return { keyframes };
}
