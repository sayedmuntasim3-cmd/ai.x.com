import test from "node:test";
import assert from "node:assert/strict";
import { namedPlaces, wrongPlace } from "../src/place-guard.mjs";
import { topicLocked, topicLockFor } from "../src/topic-lock.mjs";

const TOPIC = "Hyatt Regency walkway collapse, Kansas City, 1981";
const columbus = {
  title: "Elevated pedestrian walkway over North High Street",
  caption: "An interior view of the pedestrian skywalk. The bridge connected the plaza with Sensenbrenner Park and the Hyatt Regency Columbus hotel, 350 North High Street.",
  sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Elevated_pedestrian_walkway_over_North_High_Street_-_DPLA_-_dcc6.jpg",
};

test("names whole places, longest first", () => {
  assert.deepEqual(namedPlaces("Hyatt Regency Kansas City, Missouri"), ["kansas city", "missouri"]);
  assert.deepEqual(namedPlaces("the columbus hotel"), ["columbus"]);
  assert.deepEqual(namedPlaces("a Kansas wheat field"), ["kansas"]);
});

test("Columbus Ohio picture is wrong for the Kansas City topic (the Hyatt case)", () => {
  const r = wrongPlace(columbus, TOPIC);
  assert.equal(r.wrong, true);
  assert.deepEqual(r.other, ["columbus"]);
});

test("a picture naming the topic's own place, or no place, is not refused", () => {
  assert.equal(wrongPlace({ title: "Hyatt Regency walkway collapse, Kansas City 1981" }, TOPIC).wrong, false);
  assert.equal(wrongPlace({ title: "Walkway beam detail" }, TOPIC).wrong, false);
  assert.equal(wrongPlace({ title: "Crown Center, Kansas City, Missouri" }, TOPIC).wrong, false);
  assert.equal(wrongPlace(columbus, "A topic with no place").wrong, false);
});

test("general: another topic, another place (Tacoma, not Seattle)", () => {
  assert.equal(wrongPlace({ title: "Seattle bridge, 1940" }, "Tacoma Narrows Bridge collapse, Tacoma, 1940").wrong, true);
  assert.equal(wrongPlace({ title: "Tacoma Narrows bridge at Seattle's side" }, "Tacoma Narrows Bridge collapse, Tacoma, 1940").wrong, false);
});

test("the topic lock refuses it, even from the topic's own bank", () => {
  const lock = topicLockFor({ title: "Hyatt Regency walkway collapse", aliases: [], entities: ["hyatt regency", "walkway"], timeline: [{ text: "In Kansas City, Missouri, a walkway fell." }] }, {}, TOPIC);
  const v = topicLocked({ ...columbus, source: "topic-bank" }, lock);
  assert.equal(v.ok, false);
  assert.match(v.why, /columbus/);
});

test("a picture at the topic's typed place is never wrong, whatever else it names (Surfside / Miami-Dade)", () => {
  const T = "Champlain Towers South collapse, Surfside, Florida, 2021";
  assert.equal(wrongPlace({ title: "Surfside condominium collapse photo from Miami-Dade County Fire Rescue" }, T).wrong, false);
  assert.equal(wrongPlace({ title: "Mayor reception, Miami" }, T).wrong, false); // Miami is in Florida: the place is compatible (relevance is another filter)
  assert.equal(wrongPlace({ title: "Mayor reception, Chicago" }, T).wrong, true);
});

test("a city of the topic's state is at the topic's place (St. Francis Dam, California / Los Angeles)", () => {
  assert.equal(wrongPlace({ title: "Man pointing at crack in Saint Francis Dam after its collapse, Los Angeles" }, "St. Francis Dam, San Francisquito Canyon, California, 1928").wrong, false);
  assert.equal(wrongPlace({ title: "Columbus Ohio skyline" }, TOPIC).wrong, true);
});
