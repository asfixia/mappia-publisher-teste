// The maps published from QGIS. To see it: open index.html, or paste this text in https://maps.csr.ufmg.br/editor/ and press Apply.
(function () {
// Reads a map kept in one file (PMTiles 3) and hands each tile to a Mappia layer of source "xyz":
//   { name, title, source: "xyz", url: FILE, async: true, getURLasync: MappiaFile(FILE) }
// The file can be in any https server that answers pieces of a file (Range) to other sites (CORS).
window.MappiaFile = window.MappiaFile || function (url) {
  var EMPTY = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  var directories = {}, pictures = {}, order = [], head = null;
  function piece(from, length) {
    return fetch(url, { headers: { Range: "bytes=" + from + "-" + (from + length - 1) } }).then(function (r) {
      if (r.status !== 206) throw new Error(r.ok ? "the server sends the whole file, not pieces of it: " + url : url + " answered " + r.status);
      return r.arrayBuffer();
    });
  }
  function gunzip(b) { return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); }
  function entries(buffer) {
    var b = new Uint8Array(buffer), p = 0, out = [], i, n, id = 0;
    function number() { var v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c > 127); return v; }
    n = number();
    for (i = 0; i < n; i++) out.push({ id: (id += number()) });
    for (i = 0; i < n; i++) out[i].run = number();
    for (i = 0; i < n; i++) out[i].length = number();
    for (i = 0; i < n; i++) { var o = number(); out[i].offset = o ? o - 1 : out[i - 1].offset + out[i - 1].length; }
    return out;
  }
  function start() {
    return head = head || piece(0, 16384).then(function (b) {
      var v = new DataView(b), h = {}, at = function (i) { return v.getUint32(8 + i * 8, true) + v.getUint32(12 + i * 8, true) * 4294967296; };
      if (new TextDecoder().decode(b.slice(0, 7)) !== "PMTiles") throw new Error("not a PMTiles file: " + url);
      h.leaves = at(4); h.data = at(6); h.zoom = v.getUint8(101); h.kind = { 2: "image/png", 3: "image/jpeg", 4: "image/webp" }[v.getUint8(99)];
      return gunzip(b.slice(at(0), at(0) + at(1))).then(function (d) { h.root = entries(d); return h; });
    }).catch(function (e) { head = null; throw e; });
  }
  function id(z, x, y) {
    var acc = (Math.pow(4, z) - 1) / 3, d = 0, s, rx, ry, t;
    for (s = Math.pow(2, z) / 2; s >= 1; s /= 2) {
      rx = x & s ? 1 : 0; ry = y & s ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      if (!ry) { if (rx) { x = s - 1 - (x & (s - 1)); y = s - 1 - (y & (s - 1)); } t = x; x = y; y = t; }
    }
    return acc + d;
  }
  function find(list, tile, h) {
    for (var a = 0, z = list.length - 1; a < z;) { var m = (a + z + 1) >> 1; if (list[m].id <= tile) a = m; else z = m - 1; }
    var e = list[a];
    if (!e || tile < e.id) return null;
    if (e.run) return tile < e.id + e.run ? piece(h.data + e.offset, e.length) : null;
    directories[e.offset] = directories[e.offset] || piece(h.leaves + e.offset, e.length).then(gunzip).then(entries);
    return directories[e.offset].then(function (d) { return find(d, tile, h); });
  }
  // Past the last zoom of the file, a part of the last tile, enlarged without blurring: a colour is a class.
  function picture(z, x, y, h) {
    var up = Math.max(0, z - h.zoom), key = z + "/" + x + "/" + y, n = Math.pow(2, up);
    if (pictures[key]) return pictures[key];
    order.push(key);
    if (order.length > 600) delete pictures[order.shift()];
    return pictures[key] = Promise.resolve(find(h.root, id(z - up, Math.floor(x / n), Math.floor(y / n)), h)).then(function (b) {
      if (!b) return EMPTY;
      var blob = new Blob([b], { type: h.kind });
      return !up ? blob : createImageBitmap(blob).then(function (im) {
        var c = document.createElement("canvas"), g = c.getContext("2d"), s = im.width / n;
        c.width = c.height = im.width;
        g.imageSmoothingEnabled = false;
        g.drawImage(im, (x % n) * s, (y % n) * s, s, s, 0, 0, im.width, im.width);
        return new Promise(function (ok) { c.toBlob(ok, "image/png"); });
      });
    }).then(function (b) {
      return b === EMPTY ? b : new Promise(function (ok) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.readAsDataURL(b); });
    });
  }
  return function (bounds, callback, scope) {
    var p = this.getXYZ(bounds), side = Math.pow(2, p.z);
    if (p.y < 0 || p.y >= side) return callback.call(scope, EMPTY);
    start().then(function (h) { return picture(p.z, ((p.x % side) + side) % side, p.y, h); }).then(function (u) { callback.call(scope, u); }, function (e) {
      if (!window.MappiaFile[url]) { window.MappiaFile[url] = 1; console.error("MappiaFile: " + e.message); }
      callback.call(scope, EMPTY);
    });
  };
};

  window.PUBLISHED = {
    folder: "https://asfixia.github.io/mappia-publisher-teste/",
    // The table of the point that was clicked.
    table: function (feature) {
      var f = feature.cluster ? feature.cluster[0] : feature, box = document.createElement("div");
      Object.keys(f.attributes).filter(function (k) { return k !== "mappia_icon" && k !== "count" && f.attributes[k] != null; }).slice(0, 30).forEach(function (k) {
        var line = box.appendChild(document.createElement("div"));
        line.appendChild(document.createElement("b")).textContent = k + ": ";
        line.appendChild(document.createTextNode(f.attributes[k]));
      });
      ExtjsUtils.ALERTIFY.log(box.innerHTML);
    },
  };
  return true;
})() &&
ExtjsUtils.QUERY.setQueryGlobalProperties({
  // Mappia zooms by itself when it finishes to load: ours comes after.
  runNow: function () {
    CustomEvents.register(CUSTOM_EVENTS_NAMES.QUERY_LOADED, function open() {
      CustomEvents.remove(CUSTOM_EVENTS_NAMES.QUERY_LOADED, open);
      setTimeout(function () {
        var map = ExtjsUtils.JS.getMap();
        map.zoomToExtent(new OpenLayers.Bounds(-124.731422, -23.55, 11.677123, 49.371735).transform(new OpenLayers.Projection("EPSG:4326"), map.getProjectionObject()));
      }, 0);
    });
  },
}) && [
  {
    title: "Cidades", name: "cidades", visibility: true,
    descriptionHtml: "<div style=\"display:flex;align-items:center;margin:3px 0\"><img src=\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAYAAACNiR0NAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAA90lEQVQ4je2SvWoCURCFz47LKmiapFqsBi5yMbBdCvEJ8hAmvtkGn8FXMI2kMSQusrCN2AQtLGL8uTsWUVDiXTWd4NfOOR8DM8CVy4SZA2YOTsk6WUOtVa3keSEE/iY+ms2XTx+DQfdsodaq5t8U2826vs05vzGTCsJOf/w1/Xm0SckmLHleuCsDgBw5aNb1XSHvtmy9g0JmDiDwd2VbXCKISFkpVT1rw/9yUJgkSQ/AyKTyZ7Y0AiIaxnH8ebIQAL7N6jns9MerNN2TvbxGk/nCNGy9zLe5r1QeCnm3JSJlAHCJhrOFabxH0VtW7yhKqartCFcugDVqVlFaX3kaoAAAAABJRU5ErkJggg==\" width=\"20\" height=\"20\" style=\"margin-right:8px\"><span>Cidades</span></div>",
    paramsButtonConfig: [{ type: "query", pressed: true }],
    source: "file", type: "load", url: PUBLISHED.folder + "maps/cidades/points.geojson", clusterDistance: 0,
    defaultStyle: { externalGraphic: PUBLISHED.folder + "maps/cidades/${mappia_icon}.png", graphicWidth: 22, graphicHeight: 22, graphicOpacity: 1, cursor: "pointer" },
    loadData: function (inputs, config) {
      var layer = this;
      fetch(config.url).then(function (r) { return r.json(); }).then(function (g) { layer.loadGeojson(g, "EPSG:4326"); });
    },
    onClick: function (feature) { PUBLISHED.table(feature); },
  },
  {
    title: "Estados", name: "estados", visibility: true,
    descriptionHtml: "<div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(243,166,178)\"></span><span>Estados</span></div>",
    paramsButtonConfig: [{ type: "query", pressed: false }],
    source: "xyz", url: PUBLISHED.folder + "maps/estados.pmtiles", async: true, getURLasync: MappiaFile(PUBLISHED.folder + "maps/estados.pmtiles"),
  },
  {
    title: "Grade", name: "grade", visibility: true,
    descriptionHtml: "<div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(215,25,28)\"></span><span>0.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(231,91,58)\"></span><span>1.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(248,157,89)\"></span><span>2.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(253,201,128)\"></span><span>3.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(254,237,170)\"></span><span>4.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(236,247,185)\"></span><span>5.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(199,232,173)\"></span><span>6.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(156,211,166)\"></span><span>7.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(99,171,176)\"></span><span>8.000000</span></div><div style=\"display:flex;align-items:center;margin:3px 0\"><span style=\"flex:none;width:18px;height:14px;margin-right:8px;border:1px solid rgba(0,0,0,.25);background:rgb(43,131,186)\"></span><span>9.000000</span></div>",
    paramsButtonConfig: [{ type: "query", pressed: false }],
    source: "xyz", url: PUBLISHED.folder + "maps/grade.pmtiles", async: true, getURLasync: MappiaFile(PUBLISHED.folder + "maps/grade.pmtiles"),
  },
]
