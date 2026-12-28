// The year a film is about, shared by the 3D rooms (render/cinema/cinema-shots.mjs) and the owner library's era check (owner-choice).
const plain = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** The time a film is about: the middle one of all the years its voice says, in digits or in words ("nineteen seventy-six"). @param {string} text */
export function filmYear(text) {
  const w = plain(text).split(" "), years = /** @type {number[]} */ ([]);
  w.forEach((t, i) => {
    if (/^(?:1[6-9]|20)\d\d$/.test(t)) return years.push(Number(t));
    const century = t === "seventeen" ? 1700 : t === "eighteen" ? 1800 : t === "nineteen" ? 1900 : t === "twenty" ? 2000 : 0;
    const ten = /** @type {any} */ (TENS)[w[i + 1]], one = /** @type {any} */ (ONES)[w[i + 1]];
    if (century && ten) years.push(century + ten + ((/** @type {any} */ (ONES)[w[i + 2]] ?? 10) < 10 ? /** @type {any} */ (ONES)[w[i + 2]] : 0));
    else if (century && one >= 10) years.push(century + one);
  });
  return years.sort((a, b) => a - b)[years.length >> 1] ?? null;
}
