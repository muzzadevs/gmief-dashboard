import qrcode from "qrcode-generator";
import { CREDENTIAL_CIF, CREDENTIAL_ISSUER, credentialExpiry, credentialUrl } from "./credentialVerification";
import { CREDENTIAL_ASPECT } from "./credentialDimensions";

// Coordinates are relative to the card edge in the reference, excluding its shadow.
export const CREDENTIAL_HEIGHT = 1003;
export const CREDENTIAL_WIDTH = CREDENTIAL_HEIGHT * CREDENTIAL_ASPECT;
export const CREDENTIAL_RADIUS = 42;
const ORIGINAL_WIDTH = 1498;
const ADDED_WIDTH = CREDENTIAL_WIDTH - ORIGINAL_WIDTH;
const RESOLUTION = 2;
const INK = "#071d32";
const NAVY = "#032b54";
const PAPER = "#fcfdfd";
const LIGHT_BLUE = "#83c4e8";
const RULE = "#b9cbd3";

export interface CredentialArtworkData {
  nombre: string;
  apellidos: string | null;
  dni: string | null;
  nie: string | null;
  has_imagen: boolean;
  ministerio_id: number;
  numero_credencial: string;
  token_verificacion: string;
  fecha_expedicion: string | null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    image.src = src;
  });
}

function createFace() {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(CREDENTIAL_WIDTH * RESOLUTION);
  canvas.height = CREDENTIAL_HEIGHT * RESOLUTION;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo dibujar la credencial");
  ctx.scale(canvas.width / CREDENTIAL_WIDTH, RESOLUTION);
  ctx.beginPath();
  ctx.roundRect(0, 0, CREDENTIAL_WIDTH, CREDENTIAL_HEIGHT, CREDENTIAL_RADIUS);
  ctx.clip();
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, CREDENTIAL_WIDTH, CREDENTIAL_HEIGHT);
  ctx.textBaseline = "alphabetic";
  return { canvas, ctx };
}

function line(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number, color: string, width = 2) {
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, baseline: number, size: number, weight: number, color: string, maxWidth?: number) {
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  if (maxWidth) {
    const measuredWidth = ctx.measureText(value).width;
    if (measuredWidth > maxWidth) {
      ctx.font = `${weight} ${Math.floor(size * maxWidth / measuredWidth)}px Arial, sans-serif`;
    }
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, baseline);
}

function drawFittingName(ctx: CanvasRenderingContext2D, value: string, x: number, baseline: number, size: number, width: number) {
  ctx.font = `800 ${size}px Arial, sans-serif`;
  if (ctx.measureText(value).width <= width) {
    text(ctx, value, x, baseline, size, 800, INK);
    return;
  }

  const words = value.trim().split(/\s+/);
  let split = 1;
  let best = Infinity;
  for (let index = 1; index < words.length; index++) {
    const first = words.slice(0, index).join(" ");
    const second = words.slice(index).join(" ");
    const score = Math.max(ctx.measureText(first).width, ctx.measureText(second).width);
    if (score < best) { best = score; split = index; }
  }
  if (words.length < 2) {
    text(ctx, value, x, baseline, size, 800, INK, width);
    return;
  }
  const first = words.slice(0, split).join(" ");
  const second = words.slice(split).join(" ");
  const fitted = Math.min(size, 29, Math.floor(size * width / Math.max(ctx.measureText(first).width, ctx.measureText(second).width)));
  text(ctx, first, x, baseline - 25, fitted, 800, INK);
  text(ctx, second, x, baseline + 6, fitted, 800, INK);
}

function drawPortrait(ctx: CanvasRenderingContext2D, photo: HTMLImageElement | null, name: string) {
  const x = 48, y = 176, width = 394, height = 496;
  if (photo) {
    const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    ctx.drawImage(photo, (photo.naturalWidth - cropWidth) / 2, (photo.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, x, y, width, height);
    return;
  }

  ctx.fillStyle = "#e7eef3";
  ctx.fillRect(x, y, width, height);
  ctx.textAlign = "center";
  text(ctx, name.trim().charAt(0).toUpperCase(), x + width / 2, y + height / 2 + 66, 190, 700, "#7890a3");
  ctx.textAlign = "left";
}

function drawQr(ctx: CanvasRenderingContext2D, url: string) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();

  const modules = qr.getModuleCount();
  const quietZone = 4;
  const size = 182;
  const x = 1233 + ADDED_WIDTH, y = 690;
  const pitch = size / (modules + quietZone * 2);
  const edge = (module: number) => Math.round((module + quietZone) * pitch * RESOLUTION) / RESOLUTION;
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#071725";
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (qr.isDark(row, col)) ctx.fillRect(x + edge(col), y + edge(row), edge(col + 1) - edge(col), edge(row + 1) - edge(row));
    }
  }
}

function drawSymbol(ctx: CanvasRenderingContext2D, logo: HTMLImageElement) {
  // The existing IEF asset is a horizontal lockup. Reuse its original emblem in the square logo slot.
  ctx.drawImage(logo, 16, 41, 237, 236, 54, 700, 172, 171);
}

function drawShield(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(76, 913);
  ctx.quadraticCurveTo(67, 919, 57, 921);
  ctx.lineTo(57, 931);
  ctx.quadraticCurveTo(57, 946, 76, 958);
  ctx.quadraticCurveTo(95, 946, 95, 931);
  ctx.lineTo(95, 921);
  ctx.quadraticCurveTo(85, 919, 76, 913);
  ctx.closePath();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(76, 917);
  ctx.lineTo(62, 923);
  ctx.lineTo(62, 931);
  ctx.quadraticCurveTo(62, 943, 76, 953);
  ctx.closePath();
  ctx.fillStyle = NAVY;
  ctx.fill();
}

function drawFront(data: CredentialArtworkData, maps: HTMLImageElement, photo: HTMLImageElement | null, logo: HTMLImageElement) {
  const { canvas, ctx } = createFace();
  ctx.textAlign = "center";
  text(ctx, CREDENTIAL_ISSUER.toUpperCase(), CREDENTIAL_WIDTH / 2, 98, 76, 800, INK, 1230);
  text(ctx, `CIF ${CREDENTIAL_CIF}`, CREDENTIAL_WIDTH / 2, 153, 32, 400, INK);
  line(ctx, 456 + ADDED_WIDTH / 2, 143, 587 + ADDED_WIDTH / 2, 143, "#07557c", 3);
  line(ctx, 918 + ADDED_WIDTH / 2, 143, 1051 + ADDED_WIDTH / 2, 143, "#07557c", 3);

  ctx.textAlign = "left";
  ctx.drawImage(maps, 925 + ADDED_WIDTH, 142);
  drawPortrait(ctx, photo, data.nombre);
  text(ctx, data.nombre.toUpperCase(), 479, 264, 72, 800, INK, 760);
  drawFittingName(ctx, (data.apellidos ?? "").toUpperCase(), 479, 328, 52, 776);
  line(ctx, 482, 357, 936, 357, INK, 2.6);
  line(ctx, 913, 394, 913, 655, RULE);

  const issuedAt = data.fecha_expedicion ? new Date(data.fecha_expedicion) : new Date();
  const fields = [
    { label: "DOCUMENTO", value: data.dni || data.nie || "—", y: 412, weight: 500 },
    { label: "N.º DE CREDENCIAL", value: data.numero_credencial, y: 509, weight: 700 },
    { label: "VÁLIDA HASTA", value: credentialExpiry(issuedAt), y: 607, weight: 500 },
  ];
  for (const { label, value, y, weight } of fields) {
    text(ctx, label, 489, y, 22, 400, INK);
    text(ctx, value, 489, y + 41, 34, weight, INK, 378);
  }
  line(ctx, 484, 466, 868, 466, RULE);
  line(ctx, 484, 565, 868, 565, RULE);

  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 672, CREDENTIAL_WIDTH, 213);
  drawSymbol(ctx, logo);
  line(ctx, 272, 703, 272, 859, "#deecf4");
  text(ctx, "MINISTRO DE CULTO", 371, 767, 67, 800, PAPER, 794);
  text(ctx, "“Id por todo el mundo y predicad el evangelio", 375, 811, 28, 400, PAPER);
  const lastVerseLine = "a toda criatura.”";
  text(ctx, lastVerseLine, 375, 848, 28, 400, PAPER);
  text(ctx, "Marcos 16:15", 392 + ctx.measureText(lastVerseLine).width, 848, 28, 400, LIGHT_BLUE);
  drawQr(ctx, credentialUrl(data.token_verificacion));

  line(ctx, 0, 885, CREDENTIAL_WIDTH, 885, "#d9e4eb");
  drawShield(ctx);
  text(ctx, `Credencial oficial emitida por la ${CREDENTIAL_ISSUER}`, 122, 944, 21, 400, INK, 550);
  line(ctx, 713 + ADDED_WIDTH / 2, 909, 713 + ADDED_WIDTH / 2, 965, NAVY, 2.5);
  text(ctx, "Esta credencial acredita al portador como Ministro de Culto", 753 + ADDED_WIDTH / 2, 930, 21, 400, INK);
  text(ctx, "en el ejercicio de su ministerio y funciones eclesiásticas.", 753 + ADDED_WIDTH / 2, 957, 21, 400, INK);
  return canvas;
}

function drawBack(logo: HTMLImageElement) {
  const { canvas, ctx } = createFace();
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, CREDENTIAL_WIDTH, 162);
  ctx.fillRect(0, 937, CREDENTIAL_WIDTH, 66);
  ctx.drawImage(logo, 16, 41, 237, 236, CREDENTIAL_WIDTH / 2 - 29, 13, 58, 58);
  ctx.textAlign = "center";
  text(ctx, "EXTRACTOS DE LEY", CREDENTIAL_WIDTH / 2, 111, 57, 800, PAPER);
  text(ctx, "Ley 7/1980 de Libertad Religiosa  •  Ley 24/1992 Acuerdo Iglesia-Estado", CREDENTIAL_WIDTH / 2, 143, 22, 400, "#d9e8f2");

  const paragraphs = [
    "El acceso de los Ministros de Culto de la Iglesia Evangélica Filadelfia a centros o establecimientos penitenciarios, hospitalarios, asistenciales u otros análogos del sector público, es libre y sin limitaciones de horarios para su asistencia religiosa. (Ley 7/1980, Art. 2)",
    "Los Ministros de Culto de las Iglesias pertenecientes a la Iglesia Evangélica Filadelfia no están obligados a declarar sobre los hechos que les hayan sido revelados en el ejercicio de sus funciones de culto y asistencia religiosa. (Ley 24/1992, Art. 3.2)",
  ];
  ctx.font = "400 32px Arial, sans-serif";
  const groups = paragraphs.map((paragraph) => {
    const lines: string[] = [];
    let current = "";
    for (const word of paragraph.split(" ")) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > 1260) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    lines.push(current);
    return lines;
  });
  const rowHeight = 49;
  const paragraphGap = 48;
  const contentHeight = (groups[0].length + groups[1].length - 1) * rowHeight + paragraphGap;
  let y = 550 - contentHeight / 2 + 12;
  for (const row of groups[0]) {
    text(ctx, row, CREDENTIAL_WIDTH / 2, y, 32, 400, INK);
    y += rowHeight;
  }
  line(ctx, 224 + ADDED_WIDTH / 2, y - 5, 1274 + ADDED_WIDTH / 2, y - 5, RULE);
  y += paragraphGap;
  for (const row of groups[1]) {
    text(ctx, row, CREDENTIAL_WIDTH / 2, y, 32, 400, INK);
    y += rowHeight;
  }
  text(ctx, CREDENTIAL_ISSUER.toUpperCase(), CREDENTIAL_WIDTH / 2, 978, 23, 700, PAPER);
  return canvas;
}

export async function createCredentialArtwork(data: CredentialArtworkData) {
  const [maps, photo, logo] = await Promise.all([
    loadImage("/credential-maps.svg"),
    data.has_imagen ? loadImage(`/api/ministerios/${data.ministerio_id}/imagen`) : Promise.resolve(null),
    loadImage("/TEMPLOGOIEF.png"),
  ]);
  return { front: drawFront(data, maps, photo, logo), back: drawBack(logo) };
}
