<script setup>
const props = defineProps({
  strokes: { type: Array, default: () => [] },
  selectedStrokeIds: { type: Array, default: () => [] },
  height: { type: Number, default: 830 },
  viewBox: { type: String, default: '' },
});

function segments(stroke) {
  const points = stroke.points ?? [];
  if (points.length < 2)
    return [];
  return points.slice(1).map((point, index) => {
    const previous = points[index];
    const pressure = ((previous.pressure ?? 0.5) + (point.pressure ?? 0.5)) / 2;
    return {
      x1: previous.x,
      y1: previous.y,
      x2: point.x,
      y2: point.y,
      width: (stroke.width ?? 3) * (0.35 + pressure * 1.3),
    };
  });
}
</script>

<template>
  <svg class="canvas-ink-layer" :viewBox="props.viewBox || `0 0 730 ${height}`" preserveAspectRatio="none" aria-hidden="true">
    <g v-for="stroke in props.strokes" :key="stroke.id" :class="{ 'canvas-ink-selected': props.selectedStrokeIds.includes(stroke.id) }" :stroke="stroke.color" :fill="stroke.color" :stroke-opacity="stroke.opacity ?? 1" stroke-linecap="round">
      <circle
        v-if="stroke.points?.length === 1"
        :cx="stroke.points[0].x"
        :cy="stroke.points[0].y"
        :r="(stroke.width ?? 3) * (0.35 + (stroke.points[0].pressure ?? 0.5) * 1.3) / 2"
      />
      <line
        v-for="(segment, index) in segments(stroke)"
        :key="index"
        :x1="segment.x1"
        :y1="segment.y1"
        :x2="segment.x2"
        :y2="segment.y2"
        :stroke-width="segment.width"
      />
    </g>
  </svg>
</template>
