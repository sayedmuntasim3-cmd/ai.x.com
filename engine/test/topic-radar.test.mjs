import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isoSeconds, rankOutliers } from "../src/topic-radar.mjs";

describe("topic-radar", () => {
  describe("isoSeconds", () => {
    it("parses PT1H2M3S", () => {
      assert.equal(isoSeconds("PT1H2M3S"), 3723);
    });
    it("parses PT30M", () => {
      assert.equal(isoSeconds("PT30M"), 1800);
    });
    it("parses PT45S", () => {
      assert.equal(isoSeconds("PT45S"), 45);
    });
    it("returns 0 for invalid", () => {
      assert.equal(isoSeconds(""), 0);
      assert.equal(isoSeconds(null), 0);
    });
  });

  describe("rankOutliers", () => {
    it("returns empty for no videos", () => {
      assert.deepEqual(rankOutliers([], []), []);
    });

    it("ranks outlier videos", () => {
      const videos = [
        { id: "v1", title: "A", channelId: "c1", channelTitle: "Ch1", publishedAt: new Date(Date.now() - 10 * 86400000).toISOString(), views: 100000, durationSeconds: 300 },
      ];
      const channels = [{ id: "c1", subscribers: 1000, views: 10000, videos: 10 }];
      const result = rankOutliers(videos, channels);
      assert.ok(result.length > 0);
      assert.equal(result[0].id, "v1");
      assert.ok(result[0].outlier > 0);
      assert.ok(result[0].score > 0);
    });

    it("filters shorts (under 3 min)", () => {
      const videos = [
        { id: "short", title: "Short", channelId: "c1", channelTitle: "Ch1", publishedAt: new Date().toISOString(), views: 100000, durationSeconds: 60 },
      ];
      const channels = [{ id: "c1", subscribers: 1000, views: 10000, videos: 10 }];
      const result = rankOutliers(videos, channels);
      assert.equal(result.length, 0);
    });

    it("filters low views", () => {
      const videos = [
        { id: "low", title: "Low", channelId: "c1", channelTitle: "Ch1", publishedAt: new Date().toISOString(), views: 100, durationSeconds: 300 },
      ];
      const channels = [{ id: "c1", subscribers: 1000, views: 10000, videos: 10 }];
      const result = rankOutliers(videos, channels);
      assert.equal(result.length, 0);
    });
  });
});
