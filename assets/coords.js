"use strict";
// WGS 84, Krüger series in third flattening through n^4.
const rad = Math.PI / 180;
const f = 1 / 298.257223563;
const e = Math.sqrt(f * (2 - f));
const n = f / (2 - f);
const scale = 0.9996 * 6378137 / (1 + n) * (1 + n**2/4 + n**4/64);
const alpha = [
  n/2 - 2*n**2/3 + 5*n**3/16 + 41*n**4/180,
  13*n**2/48 - 3*n**3/5 + 557*n**4/1440,
  61*n**3/240 - 103*n**4/140,
  49561*n**4/161280
];
function autoZone(lat, lon) {
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) return 32;
  if (lat >= 72 && lon >= 0 && lon < 42)
    return lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
  return Math.min(60, Math.floor((lon + 180) / 6) + 1);
}

function correction(xi, eta) {
  let x = 0, y = 0;
  alpha.forEach((a, i) => {
    const j = 2 * (i + 1);
    x += a * Math.sin(j*xi) * Math.cosh(j*eta);
    y += a * Math.cos(j*xi) * Math.sinh(j*eta);
  });
  return [x, y];
}

function forward(lat, lon, zone = autoZone(lat, lon), hem = lat < 0 ? "S" : "N") {
  const phi = lat * rad;
  const lambda = (lon - (zone * 6 - 183)) * rad;
  const tau = Math.sinh(Math.asinh(Math.tan(phi)) - e * Math.atanh(e * Math.sin(phi)));
  const xi = Math.atan2(tau, Math.cos(lambda));
  const eta = Math.asinh(Math.sin(lambda) / Math.hypot(tau, Math.cos(lambda)));
  const [dx, dy] = correction(xi, eta);
  return {zone, hem, east:500000 + scale * (eta + dy),
    north:(hem === "S" ? 10000000 : 0) + scale * (xi + dx)};
}

function inverse(zone, hem, east, north) {
  if (!Number.isInteger(zone) || zone < 1 || zone > 60 || east < 100000 || east > 900000 ||
      north < 0 || north > 10000000) throw Error("Check UTM zone (1–60), easting (100000–900000) and northing (0–10000000).");
  const x = (north - (hem === "S" ? 10000000 : 0)) / scale;
  const y = (east - 500000) / scale;
  let xi = x, eta = y;
  for (let i = 0; i < 7; i++) {
    const [dx, dy] = correction(xi, eta);
    xi = x - dx;
    eta = y - dy;
  }
  const q = Math.asinh(Math.sin(xi) / Math.hypot(Math.sinh(eta), Math.cos(xi)));
  let phi = 0;
  for (let i = 0; i < 8; i++) phi = Math.atan(Math.sinh(q + e * Math.atanh(e * Math.sin(phi))));
  let lon = zone * 6 - 183 + Math.atan2(Math.sinh(eta), Math.cos(xi)) / rad;
  if (Math.abs(Math.abs(lon)-180) < 1e-7) lon = Math.sign(lon)*180;
  if (Math.abs(lon) > 180) lon -= Math.sign(lon)*360;
  const lat = phi / rad;
  if (lat < -80.00000001 || lat > 84.00000001) throw Error("This northing is outside UTM coverage.");
  return [Math.max(-80, Math.min(84, lat)), lon];
}

function dms(value, axis) {
  const ticks = Math.round(Math.abs(value) * 3600 * 10000);
  return `${Math.floor(ticks/36000000)}° ${Math.floor(ticks/600000)%60}′ ${((ticks%600000)/10000).toFixed(4)}″ ${axis[value < 0 ? 1 : 0]}`;
}
function parseAngle(text, axis) {
  const match = text.toUpperCase().trim().match(/^(\d{1,3})(?:\s*°\s*|\s+)(\d{1,2})(?:\s*['′]\s*|\s+)(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([NSEW])$/);
  if (!match || !axis.includes(match[4]) || +match[2] >= 60 || +match[3] >= 60)
    throw Error("Enter degrees, minutes and seconds with " + axis.split("").join(" or ") + ". Minutes and seconds must be below 60.");
  return (+match[1] + match[2]/60 + match[3]/3600) * (axis[0] === match[4] ? 1 : -1);
}

const get = id => document.getElementById(id);
function number(id) {
  const text = get(id).value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) throw Error("Enter a number in every field. Use a decimal point for fractions.");
  return Number(text);
}
function convert() {
  const type = get("format").value;
  get("result").replaceChildren();
  get("error").textContent = "";
  try {
    let lat, lon, utm;
    if (type === "utm") {
      utm = {zone:number("zone"), hem:get("hem").value, east:number("east"), north:number("north")};
      [lat,lon] = inverse(utm.zone, utm.hem, utm.east, utm.north);
    } else {
      [lat, lon] = type === "dd" ? [number("lat"),number("lon")] :
        [parseAngle(get("dlat").value,"NS"), parseAngle(get("dlon").value,"EW")];
      if (lat < -80 || lat > 84 || Math.abs(lon) > 180)
        throw Error("Enter latitude from −80 to 84 and longitude from −180 to 180.");
      utm = forward(lat,lon);
    }
    const values = {lat:lat.toFixed(8), lon:lon.toFixed(8), dlat:dms(lat,"NS"), dlon:dms(lon,"EW"),
      zone:utm.zone, hem:utm.hem, east:utm.east.toFixed(3), north:utm.north.toFixed(3)};
    for (const [id,value] of Object.entries(values)) get(id).value = value;
    for (const [label,value] of [
      ["Decimal degrees", values.lat + ", " + values.lon],
      ["DMS", values.dlat + " · " + values.dlon],
      ["UTM " + values.zone + values.hem, values.east + " m E · " + values.north + " m N"]
    ]) {
      const block = document.createElement("p");
      const heading = document.createElement("b");
      heading.textContent = label;
      block.append(heading,value);
      get("result").append(block);
    }
  } catch (error) {
    get("error").textContent = error.message;
  }
}
get("convert").onsubmit = event => {event.preventDefault(); convert();};
get("convert").oninput = event => {
  if (event.target.id !== "format") {
    get("result").textContent = "Select Convert to update results.";
    get("error").textContent = "";
  }
};
get("format").onchange = () => {
  document.querySelectorAll("fieldset").forEach(field => field.hidden = field.id !== get("format").value);
  convert();
};
document.querySelectorAll("[data-point]").forEach(button => button.onclick = () => {
  [get("lat").value,get("lon").value] = button.dataset.point.split(",");
  get("format").value = "dd";
  get("format").onchange();
});
convert();
