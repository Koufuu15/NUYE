export const refinementDefaults = Object.freeze({
  smoothing: 0.72,
  widthNormalization: 0.58,
  naturalness: 0.18,
  shapeStrength: 0.65,
});

function pointLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    length += Math.hypot(dx, dy);
  }
  return length;
}

function normalizePoint(point) {
  return {
    x: Number(point.x),
    y: Number(point.y),
    pressure: typeof point.pressure === 'number' ? point.pressure : 0.5,
    timestamp: typeof point.timestamp === 'number' ? point.timestamp : 0,
  };
}

export function refineStroke(rawPoints, settings = refinementDefaults) {
  const points = rawPoints.map(normalizePoint).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (points.length < 2) return points;

  const resampled = [points[0]];
  const interval = 3;
  for (let i = 1; i < points.length; i += 1) {
    const previous = resampled[resampled.length - 1];
    if (Math.hypot(points[i].x - previous.x, points[i].y - previous.y) >= interval)
      resampled.push(points[i]);
  }
  if (resampled[resampled.length - 1] !== points[points.length - 1])
    resampled.push(points[points.length - 1]);

  const smoothing = Math.max(0, Math.min(0.95, settings.smoothing));
  const smoothed = resampled.map((point, index) => {
    if (index === 0 || index === resampled.length - 1) return { ...point };
    const previous = resampled[index - 1];
    const next = resampled[index + 1];
    const keep = 1 - smoothing;
    return {
      ...point,
      x: point.x * keep + ((previous.x + next.x) / 2) * smoothing,
      y: point.y * keep + ((previous.y + next.y) / 2) * smoothing,
      pressure: point.pressure,
      timestamp: point.timestamp,
    };
  });

  const pressures = smoothed.map((point) => point.pressure || 0.5).filter(Boolean);
  const average = pressures.length
    ? pressures.reduce((sum, value) => sum + value, 0) / pressures.length
    : 0.5;
  const widthNormalization = Math.max(0, Math.min(1, settings.widthNormalization));
  return smoothed.map((point) => ({
    ...point,
    pressure: point.pressure * (1 - widthNormalization) + average * widthNormalization,
  }));
}

export function recognizeStroke(rawPoints) {
  const points = rawPoints.map(normalizePoint);
  if (points.length < 3) return { type: 'freehand', confidence: 0.2 };
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = maxX - minX;
  const height = maxY - minY;
  if (width < 4 && height < 4) return { type: 'freehand', confidence: 0.2 };

  const length = pointLength(points);
  const straightDistance = Math.hypot(points[points.length - 1].x - points[0].x, points[points.length - 1].y - points[0].y);
  if (straightDistance / Math.max(length, 1) > 0.92 && width / Math.max(height, 1) > 3)
    return { type: 'line', confidence: 0.82, boundingBox: { x: minX, y: minY, width, height } };

  const start = points[0];
  const end = points[points.length - 1];
  const closed = Math.hypot(end.x - start.x, end.y - start.y) < Math.max(width, height) * 0.18;
  if (closed) {
    const aspect = width / Math.max(height, 1);
    if (aspect > 0.72 && aspect < 1.38)
      return { type: 'ellipse', confidence: 0.72, boundingBox: { x: minX, y: minY, width, height } };
    if (aspect >= 1.38)
      return { type: 'ellipse', confidence: 0.68, boundingBox: { x: minX, y: minY, width, height } };
    return { type: 'roundedRectangle', confidence: 0.58, boundingBox: { x: minX, y: minY, width, height } };
  }

  if (straightDistance / Math.max(length, 1) > 0.88)
    return { type: 'arrow', confidence: 0.64, boundingBox: { x: minX, y: minY, width, height } };
  return { type: 'curve', confidence: 0.7, boundingBox: { x: minX, y: minY, width, height } };
}

export function refineCanvasDrawing(item, settings = refinementDefaults) {
  const originalStrokes = item.originalStrokes ?? item.strokes ?? [];
  if (!item.originalStrokes)
    item.originalStrokes = JSON.parse(JSON.stringify(originalStrokes));
  item.strokes = originalStrokes.map((stroke) => refineStroke(stroke, settings));
  item.recognizedShapes = item.strokes
    .map((stroke) => recognizeStroke(stroke))
    .filter((shape) => shape.confidence >= 0.65);
  return item;
}

export function restoreCanvasDrawing(item) {
  if (item.originalStrokes)
    item.strokes = JSON.parse(JSON.stringify(item.originalStrokes));
  item.recognizedShapes = [];
  return item;
}

export function buildSceneGraph(canvasItems) {
  const shapes = [];
  const connections = [];
  const strokes = [];
  let shapeIndex = 0;
  for (const item of canvasItems) {
    if (item.type === 'drawing') {
      for (const stroke of item.strokes ?? []) {
        const id = `stroke-${item.id}-${strokes.length}`;
        strokes.push({
          id,
          points: stroke.map((point) => ({ x: point.x, y: point.y })),
          pressure: stroke.map((point) => point.pressure ?? 0.5),
          timestamps: stroke.map((point) => point.timestamp ?? 0),
          color: item.color,
          width: item.strokeWidth,
          boundingBox: boundingBox(stroke),
        });
      }
    }
    if (item.type === 'shape') {
      shapes.push({
        id: `shape-${item.id}`,
        type: item.shape,
        position: { x: item.x, y: item.y },
        size: { width: item.w, height: item.h },
        rotation: 0,
        sourceStrokeIds: [],
        recognitionConfidence: 1,
        style: { color: item.color, fill: item.fillColor, strokeWidth: item.strokeWidth },
        text: item.content || '',
      });
      shapeIndex += 1;
    }
  }
  for (let i = 0; i < shapes.length - 1; i += 1) {
    connections.push({
      id: `connection-${i}`,
      sourceId: shapes[i].id,
      targetId: shapes[i + 1].id,
      direction: 'forward',
      relationship: 'unknown',
      style: { color: '#7f6658', strokeWidth: 2 },
    });
  }
  return { strokes, shapes, connections, groups: [] };
}

export function boundingBox(points) {
  if (!points.length) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
