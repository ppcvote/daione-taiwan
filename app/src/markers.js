const SHAPES = {
  shelters: "sign",
  airraid: "shield",
  aed: "round",
  hospitals: "round",
  fire: "round",
  police: "round",
  water: "drop",
  supply: "sign",
  gas: "round",
};

function canvas(size) {
  const el = document.createElement("canvas");
  el.width = size;
  el.height = size;
  return el;
}

export function markerImage(key, color) {
  const size = 64;
  const el = canvas(size);
  const ctx = el.getContext("2d");
  const shape = SHAPES[key] || "round";
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = color;
  ctx.strokeStyle = "#fffaf3";
  ctx.lineWidth = 4;
  if (shape === "sign") {
    roundRect(ctx, 8, 8, 48, 48, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fffaf3";
    ctx.beginPath();
    ctx.moveTo(32, 16);
    ctx.lineTo(48, 30);
    ctx.lineTo(16, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(22, 30, 20, 16);
  } else if (shape === "shield") {
    ctx.beginPath();
    ctx.moveTo(32, 6);
    ctx.lineTo(54, 16);
    ctx.lineTo(54, 32);
    ctx.quadraticCurveTo(54, 50, 32, 58);
    ctx.quadraticCurveTo(10, 50, 10, 32);
    ctx.lineTo(10, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fffaf3";
    ctx.fillRect(28, 22, 8, 20);
    ctx.fillRect(22, 28, 20, 8);
  } else if (shape === "drop") {
    ctx.beginPath();
    ctx.moveTo(32, 8);
    ctx.bezierCurveTo(48, 26, 52, 34, 52, 40);
    ctx.arc(32, 40, 20, 0, Math.PI, false);
    ctx.bezierCurveTo(12, 34, 16, 26, 32, 8);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(32, 32, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fffaf3";
    if (key === "aed" || key === "hospitals") {
      ctx.fillRect(28, 18, 8, 28);
      ctx.fillRect(18, 28, 28, 8);
    } else {
      ctx.beginPath();
      ctx.arc(32, 32, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return ctx.getImageData(0, 0, size, size);
}

export function clusterImage(count, color) {
  const size = 64;
  const el = canvas(size);
  const ctx = el.getContext("2d");
  ctx.beginPath();
  ctx.arc(32, 32, 22, 0, Math.PI * 2);
  ctx.fillStyle = color || "#7a6554";
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fffbf6";
  ctx.stroke();
  ctx.fillStyle = "#fffbf6";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = count > 99 ? "多" : String(count);
  ctx.font = label.length > 2 ? "700 18px sans-serif" : "700 20px sans-serif";
  ctx.fillText(label, 32, 33);
  return ctx.getImageData(0, 0, size, size);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function ensureMarkerImages(map, layers) {
  for (const [key, , color] of layers) {
    const id = "mk-" + key;
    if (!map.hasImage(id)) map.addImage(id, markerImage(key, color), { pixelRatio: 2 });
  }
}

export function ensureClusterImage(map, key, count, color) {
  const id = `cl-${key}-${count}`;
  if (!map.hasImage(id)) map.addImage(id, clusterImage(count, color), { pixelRatio: 2 });
  return id;
}
