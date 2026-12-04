<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useEditor } from '@tiptap/vue-3';
import { generateHTML } from '@tiptap/core';
import logoUrl from '../assets/NUYE_logo.ico';
import { Blockquote } from '@tiptap/extension-blockquote';
import Image from '@tiptap/extension-image';
import StarterKit from '@tiptap/starter-kit';
import {
    ArrowLeft,
    Eye,
    ArrowRight,
    ChevronDown,
    Sparkles,
    ImagePlus,
    Save,
    Undo2,
    Redo2,
    Bold,
    Italic,
    Highlighter,
    Underline,
    List,
    ListOrdered,
    MessageSquareQuote,
    Code2,
    Plus,
    Table2,
    X,
    Check,
    Circle,
    ClipboardPaste,
    Copy,
    Eraser,
    MessageCircle,
    MousePointer2,
    Pencil,
    Send,
    Scissors,
    Square,
} from 'lucide-vue-next';
import { getArticle, getCurrentUser, saveArticle, slugify, uploadArticleImage } from '../lib/articles';
import { chatAboutMemo, editSelectedText, generateArticleSummary, generateArticleTransformation, generateDiagramSuggestion } from '../lib/ai';
import { articleStyles, getArticleStylePreference, recordArticleStyle } from '../lib/userLibrary';
import { refineCanvasDrawing, refineStroke, restoreCanvasDrawing, buildSceneGraph, refinementDefaults } from '../lib/handwriting';
import { markdownToHtml } from '../lib/markdown';
import { getVideoSource, normalizeVideoUrl } from '../lib/video';
import {
  DraggableTableView,
  EditableTable,
  selectTableCell,
  StyledTableCell,
  StyledTableHeader,
  StyledTableRow,
} from '../lib/tableExtensions'
import { HighlightMark, TextStyleMark, UnderlineMark } from '../lib/textStyle';
import CanvasTextEditor from '../components/CanvasTextEditor.vue';
import CanvasInk from '../components/CanvasInk.vue';
const route = useRoute();
const router = useRouter();
const articleId = computed(() => String(route.params.id ?? ''));
const isNew = computed(() => route.path.endsWith('/new'));
const title = ref('');
const summary = ref('');
const category = ref('テクノロジー');
const tagsInput = ref('');
const cover = ref('');
const autoSummaryEnabled = ref(true);
const authorId = ref();
const preview = ref(false);
const saving = ref(false);
const saveMessage = ref('保存しました');
const saveError = ref('');
const summaryError = ref('');
const summaryBusy = ref(false);
const memoChatOpen = ref(false);
const memoChatMessages = ref([]);
const memoChatInput = ref('');
const memoChatBusy = ref(false);
const memoChatError = ref('');
const draftTransformOpen = ref(false);
const draftTransformStyle = ref('textbook');
const draftTransformText = ref('');
const draftTransformBusy = ref(false);
const draftTransformError = ref('');
const publishedUrl = ref('');
const ready = ref(false);
const fileInput = ref();
const coverInput = ref();
const canvasItems = ref([]);
const canvasStrokes = ref([]);
const selectedCanvasItemIds = ref([]);
const selectedCanvasStrokeIds = ref([]);
const canvasUndoStack = ref([]);
const canvasRedoStack = ref([]);
const canvasClipboard = ref(null);
const suggestion = ref(null);
const suggestionBusy = ref(false);
const suggestionError = ref('');
const suggestionSourceRevision = ref('');
const canvasRevision = ref(1);
const analysisCache = new Map();
let analysisRequestId = 0;
const canvasSurface = ref();
const paperSheet = ref();
const previewCanvasAnchor = ref();
const paperScale = ref(1);
const previewPaperScale = ref(1);
const zoomFactor = ref(1);
const zoomLocked = ref(false);
const previewCanvasOffsetY = ref(0);
const activeCanvasItemId = ref(null);
const activeCanvasTextEditor = shallowRef(null);
const selectedTableEditor = shallowRef(null);
const tableMenuPosition = ref(null);
const tableOutlinePosition = ref(null);
const bodyCanvasPosition = ref({ x: 70, y: 290, w: 590, h: 430 });
const quizQuestions = ref([]);
const previewQuizResponses = ref({});
const dragState = ref(null);
const resizeState = ref(null);
const activeDrawingId = ref(null);
const activeTool = ref('pen');
const drawModeActive = ref(false);
const lassoPath = ref([]);
const videoDialogOpen = ref(false);
const videoUrlInput = ref('');
const videoError = ref('');
const selectionAiDialogOpen = ref(false);
const selectionAiMode = ref('polish');
const selectionAiInstruction = ref('');
const selectionAiText = ref('');
const selectionAiResult = ref('');
const selectionAiBusy = ref(false);
const selectionAiError = ref('');
const selectionAiSourceIds = ref([]);
const penColor = ref('#7f6658');
const penWidth = ref(3);
const inkOpacity = ref(1);
const canvasBackground = ref('#fffdfa');
const canvasPattern = ref('plain');
const inkPalette = ['#292724', '#7f6658', '#c76f51', '#3d75a5', '#57906f', '#8d5fa6'];
const canvasPointerState = ref(null);
const expandedInputMode = ref('pen');
const expandedShape = ref('rectangle');
const expandedText = ref('');
const expandedInputState = ref(null);
const expandedTextPosition = ref({ x: 24, y: 24 });
const lassoBounds = ref(null);
const expandedInputOpen = ref(false);
const expandedInputSurface = ref();
const touchPoints = new Map();
let pinchGesture = null;
let canvasTapCluster = [];
const highlightColor = ref('#fff176');
let saveTimer;
let paperResizeObserver;
const bodyCanvasId = 'article-body-canvas';
let selectedTableWrapper = null;
function createCanvasItem(type, overrides = {}) {
    const presets = {
        text: { w: 240, h: 160, content: '## 要点\nここに文章を入力します。**Markdown** に対応しています。' },
        quote: { w: 240, h: 120, content: '大切なメッセージを、読者がすぐ見える位置に置きましょう。' },
        table: { w: 320, h: 180, content: '' },
        image: { w: 260, h: 150, content: '画像要素はブロック編集から追加できます。' },
        video: { w: 360, h: 220, content: '' },
        code: { w: 260, h: 150, content: 'const article = "NUYE";\nconsole.log(article);' },
        shape: { w: 160, h: 110, content: '' },
        drawing: { w: 240, h: 160, content: '', },
        quiz: { w: 300, h: 220, content: '' },
    };
    const base = presets[type];
    const defaultY = 24 + canvasItems.value.length * 42;
    const defaultZIndex = Math.max(0, ...canvasItems.value.map((item) => item.zIndex ?? 0)) + 1;
    return {
        id: crypto.randomUUID(),
        type,
        x: overrides.x ?? 24 + (canvasItems.value.length % 4) * 55,
        y: overrides.y ?? defaultY,
        w: overrides.w ?? base.w,
        h: overrides.h ?? base.h,
        zIndex: overrides.zIndex ?? defaultZIndex,
        content: overrides.content ?? base.content,
        color: overrides.color ?? (type === 'shape' ? '#b96c50' : type === 'drawing' ? '#7f6658' : undefined),
        fillColor: overrides.fillColor,
        strokeWidth: overrides.strokeWidth ?? (type === 'drawing' ? 3 : 2),
        cornerRadius: overrides.cornerRadius ?? 8,
        textColor: overrides.textColor ?? '#3a3430',
        fontSize: overrides.fontSize ?? 14,
        shape: overrides.shape,
        strokes: overrides.strokes ?? (type === 'drawing' ? [] : undefined),
    };
}
function handleEditorKeydown(event) {
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]'))
        return;
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        toggleDrawMode();
        return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey)
            redoCanvasChange();
        else
            undoCanvasChange();
    }
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redoCanvasChange();
    }
    else if ((event.ctrlKey || event.metaKey) && (event.key === '+' || event.key === '=')) {
        event.preventDefault();
        setZoom(zoomFactor.value + 0.1);
    }
    else if ((event.ctrlKey || event.metaKey) && event.key === '-') {
        event.preventDefault();
        setZoom(zoomFactor.value - 0.1);
    }
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
        if (getSelectedCanvasItem()) {
            event.preventDefault();
            copySelectedCanvasItem();
        }
    }
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'x') {
        event.preventDefault();
        cutSelectedCanvasItem();
    }
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
        event.preventDefault();
        pasteCanvasItem();
    }
    else if (event.key === 'Delete') {
        deleteSelectedCanvasItem();
    }
    else if (event.key === 'Escape') {
        if (drawModeActive.value)
            toggleDrawMode(false);
        activeTool.value = 'select';
    }
}
function toggleDrawMode(enabled = !drawModeActive.value) {
    if (drawModeActive.value === enabled)
        return;
    drawModeActive.value = enabled;
    if (enabled)
        activeTool.value = 'pen';
    else if (canvasPointerState.value?.kind === 'continuous-pen')
        stopPointerDrag({ pointerId: canvasPointerState.value.pointerId });
}
function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}
function setZoom(value) {
    zoomFactor.value = clamp(value, 0.5, 2.5);
}
function addCanvasItem(type, shape) {
    pushCanvasHistory();
    const next = createCanvasItem(type, { shape });
    canvasItems.value.push(next);
    activeCanvasItemId.value = next.id;
    scheduleSave();
}
function handlePointerMove(event) {
    if (touchPoints.has(event.pointerId))
        touchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchGesture && pinchGesture.pointerIds.includes(event.pointerId)) {
        const [first, second] = pinchGesture.pointerIds.map((id) => touchPoints.get(id));
        if (first && second) {
            const distance = Math.hypot(second.x - first.x, second.y - first.y);
            zoomFactor.value = clamp(pinchGesture.zoom * distance / pinchGesture.distance, 0.5, 2.5);
            updatePaperScale();
        }
        return;
    }
    if (canvasPointerState.value?.kind === 'continuous-pen') {
        const rect = canvasSurface.value?.getBoundingClientRect();
        if (!rect || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
            stopPointerDrag({ pointerId: canvasPointerState.value.pointerId });
            return;
        }
    }
    if (canvasPointerState.value && canvasPointerState.value.pointerId === event.pointerId) {
        const state = canvasPointerState.value;
        const point = getCanvasPoint(event);
        if (!point)
            return;
        if (state.kind === 'lasso') {
            const previous = state.points[state.points.length - 1];
            if (Math.hypot(point.x - previous.x, point.y - previous.y) >= 3)
                state.points.push(point);
        }
        else if (state.kind === 'pen' || state.kind === 'highlighter' || state.kind === 'continuous-pen') {
            const stabilized = stabilizePoint(point, state.stroke.points[state.stroke.points.length - 1], 0.32);
            const previous = state.stroke.points[state.stroke.points.length - 1];
            if (Math.hypot(stabilized.x - previous.x, stabilized.y - previous.y) >= 0.25)
                state.stroke.points.push(stabilized);
        }
        else if (state.kind === 'eraser') {
            eraseCanvasAt(point, false);
        }
        else if (state.kind === 'object-eraser') {
            eraseCanvasAt(point, true);
        }
        else if (state.shape) {
            const item = canvasItems.value.find((entry) => entry.id === state.itemId);
            if (item) {
                item.x = Math.min(state.start.x, point.x);
                item.y = Math.min(state.start.y, point.y);
                item.w = Math.max(6, Math.abs(point.x - state.start.x));
                item.h = Math.max(6, Math.abs(point.y - state.start.y));
            }
        }
        return;
    }
    if (expandedInputState.value?.pointerId === event.pointerId) {
        const point = getExpandedInputPoint(event);
        if (!point)
            return;
        const state = expandedInputState.value;
        if (state.kind === 'pen') {
            const stabilized = stabilizePoint(point, state.stroke.points[state.stroke.points.length - 1], 0.32);
            const previous = state.stroke.points[state.stroke.points.length - 1];
            if (Math.hypot(stabilized.x - previous.x, stabilized.y - previous.y) >= 0.25)
                state.stroke.points.push(stabilized);
        }
        else if (state.kind === 'edit') {
            const bounds = lassoBounds.value;
            const item = canvasItems.value.find((entry) => entry.id === state.itemId);
            if (!bounds || !item)
                return;
            const startX = bounds.x + state.start.x / 365 * bounds.w;
            const startY = bounds.y + state.start.y / 100 * bounds.h;
            const currentX = bounds.x + point.x / 365 * bounds.w;
            const currentY = bounds.y + point.y / 100 * bounds.h;
            if (state.action === 'resize') {
                item.w = clamp(state.original.w + currentX - startX, 40, bounds.x + bounds.w - state.original.x);
                item.h = clamp(state.original.h + currentY - startY, 36, bounds.y + bounds.h - state.original.y);
            }
            else {
                item.x = clamp(state.original.x + currentX - startX, bounds.x, bounds.x + bounds.w - item.w);
                item.y = clamp(state.original.y + currentY - startY, bounds.y, bounds.y + bounds.h - item.h);
            }
        }
        else {
            state.end = point;
        }
        return;
    }
    if (drawModeActive.value && event.pointerType === 'mouse') {
        const point = getCanvasPoint(event);
        const rect = canvasSurface.value?.getBoundingClientRect();
        if (!point || !rect || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
            if (canvasPointerState.value?.kind === 'continuous-pen')
                stopPointerDrag({ pointerId: canvasPointerState.value.pointerId });
            return;
        }
        if (!canvasPointerState.value) {
            pushCanvasHistory();
            const stroke = {
                id: crypto.randomUUID(),
                color: penColor.value,
                width: penWidth.value,
                opacity: inkOpacity.value,
                points: [point],
            };
            canvasStrokes.value.push(stroke);
            canvasPointerState.value = { pointerId: event.pointerId, kind: 'continuous-pen', stroke };
        }
        else if (canvasPointerState.value.kind === 'continuous-pen') {
            const state = canvasPointerState.value;
            const stabilized = stabilizePoint(point, state.stroke.points[state.stroke.points.length - 1], 0.32);
            const previous = state.stroke.points[state.stroke.points.length - 1];
            if (Math.hypot(stabilized.x - previous.x, stabilized.y - previous.y) >= 0.25)
                state.stroke.points.push(stabilized);
        }
        return;
    }
    if (expandedInputState.value)
        return;
    if (resizeState.value && canvasSurface.value) {
        const state = resizeState.value;
        if (state.group) {
            const scaleX = clamp((state.bounds.w + (event.clientX - state.startX) / paperScale.value) / state.bounds.w, 0.2, 4);
            const scaleY = clamp((state.bounds.h + (event.clientY - state.startY) / paperScale.value) / state.bounds.h, 0.2, 4);
            for (const original of state.items) {
                const item = canvasItems.value.find((entry) => entry.id === original.id);
                if (!item)
                    continue;
                item.x = state.bounds.x + (original.x - state.bounds.x) * scaleX;
                item.y = state.bounds.y + (original.y - state.bounds.y) * scaleY;
                item.w = Math.max(70, original.w * scaleX);
                item.h = Math.max(54, original.h * scaleY);
            }
            for (const original of state.strokes) {
                const stroke = canvasStrokes.value.find((entry) => entry.id === original.id);
                if (!stroke)
                    continue;
                stroke.points = original.points.map((point) => ({
                    ...point,
                    x: state.bounds.x + (point.x - state.bounds.x) * scaleX,
                    y: state.bounds.y + (point.y - state.bounds.y) * scaleY,
                }));
                stroke.width = original.width * (scaleX + scaleY) / 2;
            }
            return;
        }
        const item = state.id === bodyCanvasId ? bodyCanvasPosition.value : canvasItems.value.find((entry) => entry.id === state.id);
        if (!item)
            return;
        const dx = (event.clientX - state.startX) / paperScale.value;
        const dy = (event.clientY - state.startY) / paperScale.value;
        const east = state.corner.includes('e');
        const south = state.corner.includes('s');
        const west = state.corner.includes('w');
        const north = state.corner.includes('n');
        const nextWidth = Math.max(70, state.w + (east ? dx : west ? -dx : 0));
        const nextHeight = Math.max(54, state.h + (south ? dy : north ? -dy : 0));
        item.w = nextWidth;
        item.h = nextHeight;
        item.x = west ? Math.max(0, state.x + state.w - nextWidth) : state.x;
        item.y = north ? Math.max(0, state.y + state.h - nextHeight) : state.y;
        return;
    }
    if (activeDrawingId.value) {
        const item = canvasItems.value.find((entry) => entry.id === activeDrawingId.value);
        const svg = document.querySelector(`[data-drawing-id="${activeDrawingId.value}"]`);
        const point = svg ? getDrawingPoint(svg, event) : null;
        const strokes = item?.strokes;
        const stroke = strokes?.[strokes.length - 1];
        if (point && stroke)
            stroke.push(point);
        return;
    }
    if (!dragState.value || !canvasSurface.value)
        return;
    if (dragState.value.group) {
        const state = dragState.value;
        const dx = (event.clientX - state.startX) / paperScale.value;
        const dy = (event.clientY - state.startY) / paperScale.value;
        const deltaX = clamp(dx, -state.bounds.x, 730 - state.bounds.x - state.bounds.w);
        const deltaY = clamp(dy, -state.bounds.y, paperSheetHeight.value - state.bounds.y - state.bounds.h);
        for (const original of state.items) {
            const item = canvasItems.value.find((entry) => entry.id === original.id);
            if (item) {
                item.x = original.x + deltaX;
                item.y = original.y + deltaY;
            }
        }
        for (const original of state.strokes) {
            const stroke = canvasStrokes.value.find((entry) => entry.id === original.id);
            if (stroke)
                stroke.points = original.points.map((point) => ({ ...point, x: point.x + deltaX, y: point.y + deltaY }));
        }
        return;
    }
    const rect = canvasSurface.value.getBoundingClientRect();
    const item = dragState.value.id === bodyCanvasId
        ? bodyCanvasPosition.value
        : canvasItems.value.find((entry) => entry.id === dragState.value?.id);
    if (!item)
        return;
    const nextX = clamp((event.clientX - rect.left) / paperScale.value - dragState.value.offsetX, 14, Math.max(14, rect.width / paperScale.value - item.w - 14));
    const nextY = clamp((event.clientY - rect.top) / paperScale.value - dragState.value.offsetY, 14, Math.max(14, rect.height / paperScale.value - item.h - 14));
    item.x = nextX;
    item.y = nextY;
}
function stopPointerDrag(event) {
    touchPoints.delete(event.pointerId);
    if (pinchGesture?.pointerIds.includes(event.pointerId))
        pinchGesture = null;
    if (canvasPointerState.value && canvasPointerState.value.pointerId === event.pointerId) {
        const state = canvasPointerState.value;
        canvasPointerState.value = null;
        if (state.kind === 'lasso') {
            selectLassoArea(state.points);
            lassoPath.value = [];
            activeTool.value = 'select';
        }
        else {
            if (state.kind === 'pen' && state.stroke.points.length === 1) {
                const point = state.stroke.points[0];
                const tap = { id: state.stroke.id, x: point.x, y: point.y, time: Date.now() };
                const previousTap = canvasTapCluster[canvasTapCluster.length - 1];
                if (previousTap && tap.time - previousTap.time < 500 && Math.hypot(point.x - previousTap.x, point.y - previousTap.y) < 14)
                    canvasTapCluster.push(tap);
                else
                    canvasTapCluster = [tap];
            }
            else {
                canvasTapCluster = [];
            }
            canvasRevision.value += 1;
            scheduleSave();
        }
    }
    if (dragState.value || resizeState.value || activeDrawingId.value)
        canvasRevision.value += 1;
    if (dragState.value || resizeState.value) {
        scheduleSave();
    }
    dragState.value = null;
    resizeState.value = null;
    activeDrawingId.value = null;
}
function stabilizePoint(point, previous, amount) {
    return {
        ...point,
        x: previous.x + (point.x - previous.x) * amount,
        y: previous.y + (point.y - previous.y) * amount,
        pressure: previous.pressure + (point.pressure - previous.pressure) * amount,
    };
}
function getExpandedInputPoint(event) {
    const rect = expandedInputSurface.value?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height)
        return null;
    return {
        x: clamp((event.clientX - rect.left) / rect.width * 365, 0, 365),
        y: clamp((event.clientY - rect.top) / rect.height * 100, 0, 100),
        pressure: event.pressure > 0 ? event.pressure : 0.5,
        timestamp: event.timeStamp,
    };
}
function beginExpandedInput(event) {
    if (event.target instanceof Element && event.target.closest('button, input, textarea, select'))
        return;
    const point = getExpandedInputPoint(event);
    if (!point)
        return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (expandedInputMode.value === 'edit') {
        const bounds = lassoBounds.value;
        if (!bounds)
            return;
        const x = bounds.x + point.x / 365 * bounds.w;
        const y = bounds.y + point.y / 100 * bounds.h;
        const item = [...expandedInputItems.value]
            .sort((first, second) => (first.zIndex ?? 0) - (second.zIndex ?? 0))
            .reverse()
            .find((entry) => x >= entry.x && x <= entry.x + entry.w && y >= entry.y && y <= entry.y + entry.h);
        if (!item)
            return;
        const rightEdge = (item.x + item.w - bounds.x) / bounds.w * 365;
        const bottomEdge = (item.y + item.h - bounds.y) / bounds.h * 100;
        const action = point.x >= rightEdge - 12 && point.y >= bottomEdge - 12 ? 'resize' : 'move';
        pushCanvasHistory();
        selectedCanvasItemIds.value = [item.id];
        selectedCanvasStrokeIds.value = [];
        activeCanvasItemId.value = item.id;
        expandedInputState.value = {
            pointerId: event.pointerId,
            kind: 'edit',
            action,
            itemId: item.id,
            start: point,
            original: { x: item.x, y: item.y, w: item.w, h: item.h },
        };
        return;
    }
    if (expandedInputMode.value === 'text') {
        expandedTextPosition.value = point;
        return;
    }
    if (expandedInputMode.value === 'pen') {
        expandedInputState.value = {
            pointerId: event.pointerId,
            kind: 'pen',
            start: point,
            stroke: { points: [point] },
        };
        return;
    }
    expandedInputState.value = { pointerId: event.pointerId, kind: 'shape', start: point, end: point };
}
function finishExpandedInput(event) {
    const state = expandedInputState.value;
    const bounds = lassoBounds.value;
    if (!state || state.pointerId !== event.pointerId || !bounds)
        return;
    expandedInputState.value = null;
    if (state.kind === 'edit') {
        canvasRevision.value += 1;
        scheduleSave();
        return;
    }
    const toCanvasPoint = (point) => ({
        ...point,
        x: bounds.x + point.x / 365 * bounds.w,
        y: bounds.y + point.y / 100 * bounds.h,
    });
    if (state.kind === 'pen') {
        pushCanvasHistory();
        canvasStrokes.value.push({
            id: crypto.randomUUID(),
            color: penColor.value,
            width: penWidth.value,
            opacity: inkOpacity.value,
            points: state.stroke.points.map(toCanvasPoint),
        });
    }
    else {
        const start = toCanvasPoint(state.start);
        const end = toCanvasPoint(state.end);
        const x = Math.min(start.x, end.x);
        const y = Math.min(start.y, end.y);
        const width = Math.max(12, Math.abs(end.x - start.x));
        const height = Math.max(12, Math.abs(end.y - start.y));
        pushCanvasHistory();
        const item = createCanvasItem('shape', {
            x: clamp(x, bounds.x, Math.max(bounds.x, bounds.x + bounds.w - width)),
            y: clamp(y, bounds.y, Math.max(bounds.y, bounds.y + bounds.h - height)),
            w: Math.min(width, bounds.w),
            h: Math.min(height, bounds.h),
            shape: expandedShape.value,
            color: penColor.value,
        });
        canvasItems.value.push(item);
        activeCanvasItemId.value = item.id;
    }
    canvasRevision.value += 1;
    scheduleSave();
}
function addExpandedText() {
    const bounds = lassoBounds.value;
    if (!expandedText.value.trim() || !bounds)
        return;
    const scale = Math.min(bounds.w / 365, bounds.h / 100);
    const width = Math.min(bounds.w, Math.max(70, 260 * scale));
    const height = Math.min(bounds.h, Math.max(48, 110 * scale));
    const x = bounds.x + expandedTextPosition.value.x / 365 * bounds.w;
    const y = bounds.y + expandedTextPosition.value.y / 100 * bounds.h;
    pushCanvasHistory();
    const item = createCanvasItem('text', {
        x: clamp(x, bounds.x, Math.max(bounds.x, bounds.x + bounds.w - width)),
        y: clamp(y, bounds.y, Math.max(bounds.y, bounds.y + bounds.h - height)),
        w: width,
        h: height,
        fontSize: clamp(14 * scale, 8, 24),
        content: expandedText.value.trim(),
    });
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    activeTool.value = 'select';
    expandedText.value = '';
    canvasRevision.value += 1;
    scheduleSave();
}
function toggleExpandedInput() {
    expandedInputOpen.value = !expandedInputOpen.value;
    expandedInputState.value = null;
    if (expandedInputOpen.value)
        expandedTextPosition.value = { x: 182.5, y: 50 };
}
function addTextAtCanvas(event) {
    if (preview.value || !(event.target instanceof Element) || event.target.closest('.canvas-item'))
        return;
    const point = getCanvasPoint(event);
    if (!point)
        return;
    const taps = canvasTapCluster.filter((tap) => Date.now() - tap.time < 500 && Math.hypot(point.x - tap.x, point.y - tap.y) < 14);
    if (taps.length) {
        const tapIds = new Set(taps.map((tap) => tap.id));
        canvasStrokes.value = canvasStrokes.value.filter((stroke) => !tapIds.has(stroke.id));
        canvasUndoStack.value.splice(-taps.length, taps.length);
    }
    canvasTapCluster = [];
    pushCanvasHistory();
    const item = createCanvasItem('text', {
        x: clamp(point.x, 0, 730 - 220),
        y: clamp(point.y, 0, paperSheetHeight.value - 70),
        w: 260,
        h: 130,
        content: '',
    });
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    activeTool.value = 'select';
    nextTick(() => canvasSurface.value?.querySelector('.canvas-item.selected [contenteditable="true"]')?.focus());
}
function snapshotCanvas() {
    return JSON.parse(JSON.stringify({
        items: canvasItems.value,
        body: bodyCanvasPosition.value,
        strokes: canvasStrokes.value,
    }));
}
function pushCanvasHistory() {
    canvasUndoStack.value.push(snapshotCanvas());
    if (canvasUndoStack.value.length > 50)
        canvasUndoStack.value.shift();
    canvasRedoStack.value = [];
}
function restoreCanvasSnapshot(snapshot) {
    if (!snapshot) return;
    canvasItems.value = snapshot.items.map((item, index) => ({ ...item, zIndex: item.zIndex ?? index + 1 }));
    bodyCanvasPosition.value = { ...(snapshot.body ?? bodyCanvasPosition.value) };
    canvasStrokes.value = snapshot.strokes ?? [];
    canvasRevision.value += 1;
    scheduleSave();
}
function undoCanvasChange() {
    const snapshot = canvasUndoStack.value.pop();
    if (!snapshot) return;
    canvasRedoStack.value.push(snapshotCanvas());
    restoreCanvasSnapshot(snapshot);
}
function redoCanvasChange() {
    const snapshot = canvasRedoStack.value.pop();
    if (!snapshot) return;
    canvasUndoStack.value.push(snapshotCanvas());
    restoreCanvasSnapshot(snapshot);
}
function refineHandwriting() {
    pushCanvasHistory();
    let refinedCount = 0;
    for (const item of canvasItems.value) {
        if (item.type === 'drawing') {
            refineCanvasDrawing(item, refinementDefaults);
            refinedCount += 1;
        }
    }
    for (const stroke of canvasStrokes.value) {
        stroke.originalPoints ??= JSON.parse(JSON.stringify(stroke.points));
        stroke.points = refineStroke(stroke.points, refinementDefaults);
        refinedCount += 1;
    }
    canvasRevision.value += 1;
    scheduleSave();
    saveMessage.value = refinedCount
        ? '手書きを自然に整形しました'
        : '整形する手書きをキャンバスに追加してください';
}
function restoreHandwriting() {
    pushCanvasHistory();
    for (const item of canvasItems.value) {
        if (item.type === 'drawing')
            restoreCanvasDrawing(item);
    }
    for (const stroke of canvasStrokes.value) {
        if (stroke.originalPoints)
            stroke.points = JSON.parse(JSON.stringify(stroke.originalPoints));
    }
    canvasRevision.value += 1;
    scheduleSave();
}
async function analyzeCanvas() {
    if (suggestionBusy.value) return;
    const requestId = ++analysisRequestId;
    const revision = canvasRevision.value;
    const cached = analysisCache.get(revision);
    if (cached) {
        suggestion.value = cached;
        suggestionSourceRevision.value = String(revision);
        return;
    }
    suggestionBusy.value = true;
    suggestionError.value = '';
    suggestion.value = null;
    suggestionSourceRevision.value = String(revision);
    try {
        const sceneGraph = buildSceneGraph(canvasItems.value);
        const result = await generateDiagramSuggestion(sceneGraph, revision);
        if (requestId !== analysisRequestId) return;
        if (revision !== canvasRevision.value) {
            suggestionError.value = '分析中にメモが編集されたため、古い提案は破棄しました。もう一度分析してください。';
            return;
        }
        const normalized = {
            id: crypto.randomUUID(),
            sourceRevision: String(revision),
            ...result,
            relationships: result.relationships ?? [],
            benefits: result.benefits ?? [],
            uncertainties: result.uncertainties ?? [],
            operations: result.operations ?? [],
            requiresConfirmation: result.requiresConfirmation !== false,
        };
        analysisCache.set(revision, normalized);
        suggestion.value = normalized;
    } catch (error) {
        if (requestId === analysisRequestId)
            suggestionError.value = error instanceof Error ? error.message : '図解を分析できませんでした。';
    } finally {
        if (requestId === analysisRequestId)
            suggestionBusy.value = false;
    }
}
function cancelSuggestion() {
    analysisRequestId += 1;
    suggestionBusy.value = false;
    suggestion.value = null;
    suggestionError.value = '';
}
function applySuggestion() {
    if (!suggestion.value || suggestion.value.sourceRevision !== String(canvasRevision.value))
        return;
    pushCanvasHistory();
    for (const operation of suggestion.value.operations ?? []) {
        if (operation.type === 'moveShape') {
            const item = canvasItems.value.find((entry) => entry.id === operation.id);
            if (item && operation.position) {
                item.x = Math.max(0, Math.min(730 - item.w, Number(operation.position.x)));
                item.y = Math.max(0, Math.min(2000 - item.h, Number(operation.position.y)));
            }
        }
        if (operation.type === 'addShape' && operation.position) {
            const shape = createCanvasItem('shape', {
                shape: operation.shapeType || 'rectangle',
                x: Math.max(0, Math.min(650, Number(operation.position.x))),
                y: Math.max(0, Math.min(1900, Number(operation.position.y))),
            });
            shape.content = operation.label || '';
            canvasItems.value.push(shape);
        }
        if (operation.type === 'removeShape') {
            canvasItems.value = canvasItems.value.filter((entry) => entry.id !== operation.id);
        }
    }
    suggestion.value = null;
    canvasRevision.value += 1;
    scheduleSave();
}
function handleCanvasOutsidePointerDown(event) {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('.canvas-item, .editor-toolbar, .sheet-item-tools, .table-floating-menu')) {
        clearCanvasSelection();
        activeCanvasTextEditor.value = null;
        selectedTableWrapper?.classList.remove('table-selected');
        selectedTableWrapper = null;
        selectedTableEditor.value = null;
        tableMenuPosition.value = null;
        tableOutlinePosition.value = null;
    }
}
function clearCanvasSelection() {
    activeCanvasItemId.value = null;
    selectedCanvasItemIds.value = [];
    selectedCanvasStrokeIds.value = [];
}
function selectCanvasItem(item, event) {
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    if (additive) {
        selectedCanvasItemIds.value = selectedCanvasItemIds.value.includes(item.id)
            ? selectedCanvasItemIds.value.filter((id) => id !== item.id)
            : [...selectedCanvasItemIds.value, item.id];
    }
    else if (!selectedCanvasItemIds.value.includes(item.id)) {
        selectedCanvasItemIds.value = [item.id];
        selectedCanvasStrokeIds.value = [];
    }
    activeCanvasItemId.value = item.id;
    const canvasEditor = event.currentTarget instanceof HTMLElement
        ? event.currentTarget.querySelector('.canvas-item-editor[contenteditable="true"]')
        : null;
    if (!canvasEditor)
        activeCanvasTextEditor.value = null;
    const target = event.target;
    if (!(target instanceof Element) || target.closest('textarea, input, select, button, .canvas-resize-handle, .canvas-item-header, [contenteditable="true"]'))
        return;
    if (item.type === 'drawing')
        return;
    startCanvasDrag(item, event);
}
function startCanvasDrag(item, event) {
    const rect = canvasSurface.value?.getBoundingClientRect();
    if (!rect)
        return;
    pushCanvasHistory();
    activeCanvasItemId.value = item.id;
    if (selectionBounds.value && (selectedCanvasItemIds.value.length + selectedCanvasStrokeIds.value.length > 1)) {
        dragState.value = {
            group: true,
            startX: event.clientX,
            startY: event.clientY,
            bounds: { ...selectionBounds.value },
            items: canvasItems.value.filter((entry) => selectedCanvasItemIds.value.includes(entry.id)).map((entry) => ({
                id: entry.id, x: entry.x, y: entry.y, w: entry.w, h: entry.h,
            })),
            strokes: canvasStrokes.value.filter((entry) => selectedCanvasStrokeIds.value.includes(entry.id)).map((entry) => ({
                id: entry.id,
                width: entry.width ?? 3,
                points: (entry.points ?? []).map((point) => ({ ...point })),
            })),
        };
        event.preventDefault();
        return;
    }
    dragState.value = {
        id: item.id,
        offsetX: (event.clientX - rect.left) / paperScale.value - item.x,
        offsetY: (event.clientY - rect.top) / paperScale.value - item.y,
    };
    event.preventDefault();
}
function startSelectionDrag(event) {
    if (!selectionBounds.value)
        return;
    event.preventDefault();
    event.stopPropagation();
    pushCanvasHistory();
    dragState.value = {
        group: true,
        startX: event.clientX,
        startY: event.clientY,
        bounds: { ...selectionBounds.value },
        items: canvasItems.value.filter((entry) => selectedCanvasItemIds.value.includes(entry.id)).map((entry) => ({
            id: entry.id, x: entry.x, y: entry.y, w: entry.w, h: entry.h,
        })),
        strokes: canvasStrokes.value.filter((entry) => selectedCanvasStrokeIds.value.includes(entry.id)).map((entry) => ({
            id: entry.id,
            width: entry.width ?? 3,
            points: (entry.points ?? []).map((point) => ({ ...point })),
        })),
    };
}
function startSelectionResize(event) {
    if (!selectionBounds.value)
        return;
    event.preventDefault();
    event.stopPropagation();
    pushCanvasHistory();
    resizeState.value = {
        group: true,
        startX: event.clientX,
        startY: event.clientY,
        bounds: { ...selectionBounds.value },
        items: canvasItems.value.filter((entry) => selectedCanvasItemIds.value.includes(entry.id)).map((entry) => ({
            id: entry.id, x: entry.x, y: entry.y, w: entry.w, h: entry.h,
        })),
        strokes: canvasStrokes.value.filter((entry) => selectedCanvasStrokeIds.value.includes(entry.id)).map((entry) => ({
            id: entry.id,
            width: entry.width ?? 3,
            points: (entry.points ?? []).map((point) => ({ ...point })),
        })),
    };
}
function startBodyCanvasDrag(event) {
    event.preventDefault();
    event.stopPropagation();
    pushCanvasHistory();
    activeCanvasItemId.value = bodyCanvasId;
    activeCanvasTextEditor.value = null;
    const rect = canvasSurface.value?.getBoundingClientRect();
    if (!rect)
        return;
    dragState.value = {
        id: bodyCanvasId,
        offsetX: (event.clientX - rect.left) / paperScale.value - bodyCanvasPosition.value.x,
        offsetY: (event.clientY - rect.top) / paperScale.value - bodyCanvasPosition.value.y,
    };
}
function startCanvasResize(item, corner, event) {
    event.preventDefault();
    event.stopPropagation();
    pushCanvasHistory();
    activeCanvasItemId.value = item.id;
    resizeState.value = {
        id: item.id,
        corner,
        startX: event.clientX,
        startY: event.clientY,
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h,
    };
}
function startBodyCanvasResize(corner, event) {
    event.preventDefault();
    event.stopPropagation();
    pushCanvasHistory();
    activeCanvasItemId.value = bodyCanvasId;
    resizeState.value = {
        id: bodyCanvasId,
        corner,
        startX: event.clientX,
        startY: event.clientY,
        ...bodyCanvasPosition.value,
    };
}
function updateTableMenu(currentEditor) {
    const paperRect = paperSheet.value?.getBoundingClientRect();
    if (!paperRect || !currentEditor.isActive('table')) {
        selectedTableWrapper?.classList.remove('table-selected');
        selectedTableWrapper = null;
        selectedTableEditor.value = null;
        tableMenuPosition.value = null;
        tableOutlinePosition.value = null;
        return;
    }
    const selectionNode = currentEditor.view.domAtPos(currentEditor.state.selection.from).node;
    const selectionElement = selectionNode instanceof Element ? selectionNode : selectionNode.parentElement;
    const wrapper = selectionElement?.closest('.tableWrapper');
    if (!wrapper) {
        selectedTableWrapper?.classList.remove('table-selected');
        selectedTableWrapper = null;
        selectedTableEditor.value = null;
        tableMenuPosition.value = null;
        tableOutlinePosition.value = null;
        return;
    }
    showTableMenu(wrapper, currentEditor, paperRect);
}
function showTableMenu(wrapper, currentEditor, paperRect = paperSheet.value?.getBoundingClientRect()) {
    if (!paperRect)
        return;
    selectedTableWrapper?.classList.remove('table-selected');
    wrapper.classList.add('table-selected');
    selectedTableWrapper = wrapper;
    if (currentEditor)
        selectedTableEditor.value = currentEditor;
    const rect = wrapper.getBoundingClientRect();
    tableMenuPosition.value = {
        left: clamp((rect.left - paperRect.left) / paperScale.value, 8, Math.max(8, paperRect.width / paperScale.value - 290)),
        top: clamp((rect.bottom - paperRect.top) / paperScale.value + 8, 8, Math.max(8, paperRect.height / paperScale.value - 44)),
    };
    tableOutlinePosition.value = {
        left: (rect.left - paperRect.left) / paperScale.value - 4,
        top: (rect.top - paperRect.top) / paperScale.value - 4,
        width: rect.width / paperScale.value + 8,
        height: rect.height / paperScale.value + 8,
    };
}
function selectTableAtPointer(event) {
    const target = event.target;
    if (!(target instanceof Element))
        return;
    const wrapper = target.closest('.tableWrapper');
    if (wrapper) {
        const canvasItem = wrapper.closest('.canvas-item');
        const currentEditor = canvasItem?.classList.contains('canvas-item-body') ? editor.value : undefined;
        if (currentEditor)
            selectTableCell(currentEditor, event.clientX, event.clientY);
        showTableMenu(wrapper, currentEditor);
    }
}
function selectCanvasTable(item, currentEditor, wrapper) {
    activeCanvasItemId.value = item.id;
    activeCanvasTextEditor.value = currentEditor;
    showTableMenu(wrapper, currentEditor);
}
function activateBodyEditor() {
    activeCanvasItemId.value = bodyCanvasId;
    activeCanvasTextEditor.value = null;
}
function activateCanvasTextEditor(item, currentEditor) {
    activeCanvasItemId.value = item.id;
    activeCanvasTextEditor.value = currentEditor;
}
function updateCanvasTableMenu(item, currentEditor) {
    if (activeCanvasItemId.value === item.id)
        updateTableMenu(currentEditor);
}
function deleteCanvasItem(item) {
    pushCanvasHistory();
    canvasItems.value = canvasItems.value.filter((entry) => entry.id !== item.id);
    selectedCanvasItemIds.value = selectedCanvasItemIds.value.filter((id) => id !== item.id);
    if (item.questionId)
        quizQuestions.value = quizQuestions.value.filter((question) => question.id !== item.questionId);
    if (activeCanvasItemId.value === item.id)
        activeCanvasItemId.value = null;
    scheduleSave();
}
function getSelectedCanvasItems() {
    const selected = canvasItems.value.filter((item) => selectedCanvasItemIds.value.includes(item.id));
    if (selected.length)
        return selected;
    const active = canvasItems.value.find((item) => item.id === activeCanvasItemId.value);
    return active ? [active] : [];
}
function getSelectedCanvasItem() {
    return getSelectedCanvasItems()[0];
}
function copySelectedCanvasItem() {
    const item = getSelectedCanvasItem();
    if (!item)
        return;
    const question = item.questionId ? quizQuestions.value.find((entry) => entry.id === item.questionId) : undefined;
    canvasClipboard.value = {
        item: JSON.parse(JSON.stringify(item)),
        question: question ? JSON.parse(JSON.stringify(question)) : undefined,
    };
}
function cutSelectedCanvasItem() {
    const item = getSelectedCanvasItem();
    if (!item)
        return;
    copySelectedCanvasItem();
    deleteCanvasItem(item);
}
function pasteCanvasItem() {
    if (!canvasClipboard.value)
        return;
    pushCanvasHistory();
    const item = JSON.parse(JSON.stringify(canvasClipboard.value.item));
    item.id = crypto.randomUUID();
    item.x = clamp(item.x + 20, 0, Math.max(0, 730 - item.w));
    item.y += 20;
    item.zIndex = Math.max(0, ...canvasItems.value.map((entry) => entry.zIndex ?? 0)) + 1;
    delete item.source;
    if (canvasClipboard.value.question) {
        const question = JSON.parse(JSON.stringify(canvasClipboard.value.question));
        question.id = crypto.randomUUID();
        item.questionId = question.id;
        quizQuestions.value.push(question);
    }
    else {
        delete item.questionId;
    }
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    scheduleSave();
}
function deleteSelectedCanvasItem() {
    const selectedItems = getSelectedCanvasItems();
    const selectedStrokeIds = selectedCanvasStrokeIds.value;
    if (!selectedItems.length && !selectedStrokeIds.length)
        return;
    pushCanvasHistory();
    const selectedIds = new Set(selectedItems.map((item) => item.id));
    const questionIds = new Set(selectedItems.map((item) => item.questionId).filter(Boolean));
    canvasItems.value = canvasItems.value.filter((item) => !selectedIds.has(item.id));
    canvasStrokes.value = canvasStrokes.value.filter((stroke) => !selectedStrokeIds.includes(stroke.id));
    quizQuestions.value = quizQuestions.value.filter((question) => !questionIds.has(question.id));
    selectedCanvasItemIds.value = [];
    selectedCanvasStrokeIds.value = [];
    activeCanvasItemId.value = null;
    scheduleSave();
}
function openSelectionAiDialog() {
    const textItems = getSelectedCanvasItems().filter((item) => ['text', 'quote', 'code', 'table'].includes(item.type));
    const text = textItems
        .map((item) => item.richContent ? textFromDocument(item.richContent) : item.content)
        .filter((content) => typeof content === 'string' && content.trim())
        .join('\n\n');
    if (!text.trim())
        return;
    selectionAiSourceIds.value = textItems.map((item) => item.id);
    selectionAiText.value = text;
    selectionAiInstruction.value = '';
    selectionAiResult.value = '';
    selectionAiMode.value = 'polish';
    selectionAiError.value = '';
    selectionAiDialogOpen.value = true;
}
async function generateSelectionAi() {
    if (selectionAiBusy.value || !selectionAiText.value.trim())
        return;
    selectionAiBusy.value = true;
    selectionAiError.value = '';
    selectionAiResult.value = '';
    try {
        selectionAiResult.value = await editSelectedText(
            selectionAiText.value,
            selectionAiInstruction.value,
            selectionAiMode.value,
        );
    }
    catch (error) {
        selectionAiError.value = error instanceof Error ? error.message : '選択範囲のAI編集に失敗しました。';
    }
    finally {
        selectionAiBusy.value = false;
    }
}
function applySelectionAi() {
    if (!selectionAiResult.value.trim())
        return;
    const source = canvasItems.value.filter((item) => selectionAiSourceIds.value.includes(item.id));
    const canReplace = selectionAiMode.value === 'polish' && source.length === 1;
    pushCanvasHistory();
    if (canReplace) {
        source[0].content = selectionAiResult.value;
        delete source[0].richContent;
        activeCanvasItemId.value = source[0].id;
        selectedCanvasItemIds.value = [source[0].id];
    }
    else {
        const bounds = selectionBounds.value;
        const item = createCanvasItem('text', {
            x: clamp((bounds?.x ?? 24) + 24, 0, 730 - 300),
            y: clamp((bounds?.y ?? 24) + (bounds?.h ?? 0) + 20, 0, paperSheetHeight.value - 160),
            w: 300,
            h: 180,
            content: selectionAiResult.value,
        });
        canvasItems.value.push(item);
        activeCanvasItemId.value = item.id;
        selectedCanvasItemIds.value = [item.id];
        selectedCanvasStrokeIds.value = [];
    }
    selectionAiDialogOpen.value = false;
    scheduleSave();
}
function changeSelectedCanvasLayer(direction) {
    const item = getSelectedCanvasItem();
    if (!item)
        return;
    pushCanvasHistory();
    const layers = canvasItems.value.map((entry) => entry.zIndex ?? 0);
    item.zIndex = direction === 'front'
        ? Math.max(...layers) + 1
        : Math.min(...layers) - 1;
    scheduleSave();
}
function removeQuizOption(question, optionIndex) {
    if (question.options.length <= 2)
        return;
    question.options.splice(optionIndex, 1);
    if (question.answerIndex === optionIndex) {
        question.answerIndex = Math.min(optionIndex, question.options.length - 1);
    }
    else if (question.answerIndex > optionIndex) {
        question.answerIndex--;
    }
}
function createQuizQuestion() {
    return {
        id: crypto.randomUUID(),
        type: 'choice',
        prompt: '',
        options: ['', '', '', ''],
        answerIndex: 0,
        answerText: '',
        explanation: '',
    };
}
function addQuizQuestion() {
    const question = createQuizQuestion();
    quizQuestions.value.push(question);
    const item = createCanvasItem('quiz', { content: '', w: 300, h: 220 });
    item.questionId = question.id;
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    scheduleSave();
}
function getQuizQuestion(item) {
    return quizQuestions.value.find((question) => question.id === item.questionId);
}
function getPreviewQuizResponse(question) {
    previewQuizResponses.value[question.id] ??= { selectedIndex: null, text: '', submitted: false };
    return previewQuizResponses.value[question.id];
}
function isPreviewQuizCorrect(question) {
    const response = getPreviewQuizResponse(question);
    return question.type === 'text'
        ? response.text.trim().toLocaleLowerCase() === (question.answerText ?? '').trim().toLocaleLowerCase()
        : response.selectedIndex === question.answerIndex;
}
function submitPreviewQuiz(question) {
    getPreviewQuizResponse(question).submitted = true;
}
function openVideoDialog() {
    videoUrlInput.value = '';
    videoError.value = '';
    videoDialogOpen.value = true;
}
function insertVideo() {
    try {
        const content = normalizeVideoUrl(videoUrlInput.value);
        addCanvasItem('video', { content });
        videoDialogOpen.value = false;
    }
    catch (error) {
        videoError.value = error instanceof Error ? error.message : '動画URLを確認してください。';
    }
}
function applyBodyTextStyle(attribute, event) {
    const input = event.target;
    if (attribute === 'fontSize') {
        const fontSize = Number(input.value);
        if (!Number.isFinite(fontSize) || fontSize < 1 || fontSize > 200)
            return;
        formattingEditor.value?.chain().focus().setMark('textStyle', { fontSize }).run();
        return;
    }
    formattingEditor.value?.chain().focus().setMark('textStyle', { color: input.value }).run();
}
function applyHighlightColor(event) {
    const color = event.target.value;
    highlightColor.value = color;
    const currentEditor = formattingEditor.value;
    currentEditor?.chain().focus().setMark('highlight', { color }).run();
}
function applyHighlight() {
    const currentEditor = formattingEditor.value;
    if (!currentEditor)
        return;
    const command = currentEditor.chain().focus();
    if (currentEditor.isActive('highlight'))
        command.unsetMark('highlight').run();
    else
        command.setMark('highlight', { color: highlightColor.value }).run();
}
function getDrawingPoint(svg, event) {
    const rect = svg.getBoundingClientRect();
    return {
        x: clamp((event.clientX - rect.left) / rect.width * 240, 0, 240),
        y: clamp((event.clientY - rect.top) / rect.height * 120, 0, 120),
        pressure: typeof event.pressure === 'number' && event.pressure > 0 ? event.pressure : 0.5,
        timestamp: typeof event.timeStamp === 'number' ? event.timeStamp : Date.now(),
    };
}
function getCanvasPoint(event) {
    const rect = canvasSurface.value?.getBoundingClientRect();
    if (!rect)
        return null;
    return {
        x: clamp((event.clientX - rect.left) / paperScale.value, 0, 730),
        y: clamp((event.clientY - rect.top) / paperScale.value, 0, paperSheetHeight.value),
        pressure: event.pressure > 0 ? event.pressure : 0.5,
        timestamp: event.timeStamp,
    };
}
function distanceToSegment(point, start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared)
        return Math.hypot(point.x - start.x, point.y - start.y);
    const ratio = clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1);
    return Math.hypot(point.x - (start.x + ratio * dx), point.y - (start.y + ratio * dy));
}
function isPointInPolygon(point, polygon) {
    let inside = false;
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
        const currentPoint = polygon[index];
        const previousPoint = polygon[previous];
        const crosses = (currentPoint.y > point.y) !== (previousPoint.y > point.y)
            && point.x < (previousPoint.x - currentPoint.x) * (point.y - currentPoint.y) / (previousPoint.y - currentPoint.y) + currentPoint.x;
        if (crosses)
            inside = !inside;
    }
    return inside;
}
function selectLassoArea(points) {
    if (points.length < 3) {
        lassoBounds.value = null;
        expandedInputOpen.value = false;
        selectedCanvasItemIds.value = [];
        selectedCanvasStrokeIds.value = [];
        activeCanvasItemId.value = null;
        return;
    }
    const minX = Math.min(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y));
    const maxX = Math.max(...points.map((point) => point.x));
    const maxY = Math.max(...points.map((point) => point.y));
    const x = clamp(minX, 0, 698);
    const y = clamp(minY, 0, paperSheetHeight.value - 32);
    const width = Math.min(730 - x, Math.max(32, maxX - minX));
    const height = Math.min(paperSheetHeight.value - y, Math.max(32, maxY - minY));
    lassoBounds.value = { x, y, w: width, h: height };
    expandedInputOpen.value = false;
    selectedCanvasItemIds.value = canvasItems.value
        .filter((item) => isPointInPolygon({ x: item.x + item.w / 2, y: item.y + item.h / 2 }, points))
        .map((item) => item.id);
    selectedCanvasStrokeIds.value = canvasStrokes.value
        .filter((stroke) => (stroke.points ?? []).some((point) => isPointInPolygon(point, points)))
        .map((stroke) => stroke.id);
    activeCanvasItemId.value = selectedCanvasItemIds.value[0] ?? null;
    activeCanvasTextEditor.value = null;
}
function eraseCanvasAt(point, eraseObjects) {
    if (eraseObjects) {
        for (let index = canvasItems.value.length - 1; index >= 0; index -= 1) {
            const item = canvasItems.value[index];
            if (point.x >= item.x && point.x <= item.x + item.w && point.y >= item.y && point.y <= item.y + item.h) {
                canvasItems.value.splice(index, 1);
                if (activeCanvasItemId.value === item.id)
                    activeCanvasItemId.value = null;
                if (item.questionId)
                    quizQuestions.value = quizQuestions.value.filter((question) => question.id !== item.questionId);
                break;
            }
        }
        return;
    }
    for (let index = canvasStrokes.value.length - 1; index >= 0; index -= 1) {
        const stroke = canvasStrokes.value[index];
        const points = stroke.points ?? [];
        const radius = Math.max(8, (stroke.width ?? 3) + 5);
        const hit = points.length === 1
            ? Math.hypot(point.x - points[0].x, point.y - points[0].y) <= radius
            : points.slice(1).some((next, segmentIndex) => distanceToSegment(point, points[segmentIndex], next) <= radius);
        if (hit) {
            canvasStrokes.value.splice(index, 1);
            break;
        }
    }
}
function beginCanvasPointer(event) {
    if (drawModeActive.value && event.pointerType === 'mouse')
        return;
    if (event.pointerType === 'touch') {
        touchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touchPoints.size >= 2) {
            if (zoomLocked.value) {
                touchPoints.delete(event.pointerId);
                return;
            }
            if (canvasPointerState.value || dragState.value || resizeState.value) {
                const snapshot = canvasUndoStack.value.pop();
                if (snapshot)
                    restoreCanvasSnapshot(snapshot);
                canvasPointerState.value = null;
                dragState.value = null;
                resizeState.value = null;
                activeDrawingId.value = null;
            }
            const pointerIds = Array.from(touchPoints.keys()).slice(0, 2);
            const [first, second] = pointerIds.map((id) => touchPoints.get(id));
            pinchGesture = {
                pointerIds,
                distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
                zoom: zoomFactor.value,
            };
            event.preventDefault();
            event.stopPropagation();
            canvasSurface.value?.setPointerCapture(event.pointerId);
            return;
        }
    }
    if (activeTool.value === 'lasso') {
        const point = getCanvasPoint(event);
        if (!point)
            return;
        lassoBounds.value = null;
        expandedInputOpen.value = false;
        event.preventDefault();
        event.stopPropagation();
        canvasSurface.value?.setPointerCapture(event.pointerId);
        lassoPath.value = [point];
        canvasPointerState.value = { pointerId: event.pointerId, kind: 'lasso', points: lassoPath.value };
        return;
    }
    if (activeTool.value === 'select' || canvasPointerState.value)
        return;
    const target = event.target;
    if (target instanceof Element && target.closest('button, input, textarea, select, [contenteditable="true"], .canvas-item-header, .canvas-resize-handle'))
        return;
    const point = getCanvasPoint(event);
    if (!point)
        return;
    event.preventDefault();
    event.stopPropagation();
    canvasSurface.value?.setPointerCapture(event.pointerId);
    pushCanvasHistory();
    if (activeTool.value === 'pen' || activeTool.value === 'highlighter') {
        const stroke = {
            id: crypto.randomUUID(),
            color: penColor.value,
            width: activeTool.value === 'highlighter' ? Math.max(penWidth.value * 3, 8) : penWidth.value,
            opacity: activeTool.value === 'highlighter' ? Math.min(inkOpacity.value, 0.35) : inkOpacity.value,
            points: [point],
        };
        canvasStrokes.value.push(stroke);
        canvasPointerState.value = { pointerId: event.pointerId, kind: activeTool.value, stroke };
        return;
    }
    if (activeTool.value === 'eraser' || activeTool.value === 'object-eraser') {
        const eraseObjects = activeTool.value === 'object-eraser';
        eraseCanvasAt(point, eraseObjects);
        canvasPointerState.value = { pointerId: event.pointerId, kind: activeTool.value };
        return;
    }
    const shape = activeTool.value === 'shape-ellipse' ? 'ellipse' : 'rectangle';
    const item = createCanvasItem('shape', {
        x: point.x,
        y: point.y,
        w: 6,
        h: 6,
        shape,
        color: penColor.value,
    });
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    canvasPointerState.value = { pointerId: event.pointerId, kind: activeTool.value, shape, itemId: item.id, start: point };
}
function startDrawing(item, event) {
    const svg = event.currentTarget;
    pushCanvasHistory();
    const point = getDrawingPoint(svg, event);
    item.strokes ??= [];
    item.strokes.push([point]);
    activeDrawingId.value = item.id;
    canvasRevision.value += 1;
    scheduleSave();
    event.preventDefault();
}
function getCanvasTitle() {
    if (title.value.trim())
        return title.value.trim();
    return getCanvasText().split(/\r?\n/).find(Boolean)?.slice(0, 80) || '無題の記事';
}
function textFromDocument(node) {
    if (Array.isArray(node))
        return node.map(textFromDocument).join('');
    if (!node || typeof node !== 'object')
        return '';
    return `${node.text ?? ''}${node.type === 'hardBreak' ? '\n' : ''}${textFromDocument(node.content)}`;
}
function getCanvasText() {
    return canvasItems.value
        .filter((item) => ['text', 'quote', 'code', 'table'].includes(item.type))
        .map((item) => item.richContent ? textFromDocument(item.richContent) : item.content)
        .filter(Boolean)
        .join('\n')
        .trim();
}
async function sendMemoChatMessage() {
    const question = memoChatInput.value.trim();
    if (!question || memoChatBusy.value)
        return;
    const memo = getCanvasText();
    if (!memo) {
        memoChatError.value = '記事の下書きにテキストを追加してから質問してください。';
        return;
    }
    memoChatMessages.value.push({ role: 'user', content: question });
    memoChatInput.value = '';
    memoChatError.value = '';
    memoChatBusy.value = true;
    try {
        const conversation = [];
        let conversationLength = 0;
        for (const message of memoChatMessages.value.slice(-20).reverse()) {
            if (conversationLength + message.content.length > 11000)
                break;
            conversation.unshift(message);
            conversationLength += message.content.length;
        }
        const answer = await chatAboutMemo(memo, conversation);
        memoChatMessages.value.push({ role: 'assistant', content: answer });
        await nextTick();
        const chatScrollContainer = document.querySelector('.memo-chat-messages');
        if (chatScrollContainer)
            chatScrollContainer.scrollTop = chatScrollContainer.scrollHeight;
    }
    catch (error) {
        memoChatError.value = error instanceof Error ? error.message : '下書きAIとのチャットに失敗しました。';
    }
    finally {
        memoChatBusy.value = false;
    }
}
function addMemoChatAnswer(content) {
    const y = Math.max(
        24,
        ...canvasItems.value.map((item) => item.y + item.h + 24),
        ...canvasStrokes.value.flatMap((stroke) => (stroke.points ?? []).map((point) => point.y + 48)),
    );
    const height = clamp(Math.ceil(content.length / 65) * 22 + 72, 150, 440);
    pushCanvasHistory();
    const item = createCanvasItem('text', {
        x: 24,
        y,
        w: 650,
        h: height,
        content,
    });
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    activeTool.value = 'select';
    canvasRevision.value += 1;
    scheduleSave();
    nextTick(() => canvasSurface.value?.querySelector('.canvas-item.selected [contenteditable="true"]')?.focus());
}
function getCanvasSummary() {
    if (summary.value.trim())
        return summary.value.trim();
    if (!autoSummaryEnabled.value)
        return '';
    const text = getCanvasText();
    return text.split(/[。\n]/).find(Boolean)?.slice(0, 160) ?? '';
}
async function generateSummary() {
    const content = getCanvasText();
    if (!content) {
        summaryError.value = '概要を作成するテキストブロックをキャンバスに追加してください。';
        return;
    }
    summaryBusy.value = true;
    summaryError.value = '';
    try {
        summary.value = await generateArticleSummary(content);
    }
    catch (error) {
        summaryError.value = error instanceof Error ? error.message : 'AI概要を生成できませんでした。';
    }
    finally {
        summaryBusy.value = false;
    }
}
function openDraftTransform() {
    draftTransformError.value = '';
    draftTransformText.value = '';
    try {
        draftTransformStyle.value = getArticleStylePreference() ?? 'textbook';
    }
    catch (error) {
        draftTransformError.value = error instanceof Error ? error.message : '文体の設定を読み込めませんでした。';
        console.error('文体の設定を読み込めませんでした。', error);
    }
    draftTransformOpen.value = true;
}
async function generateDraftTransformation() {
    const body = getCanvasText() || editor.value?.getText().trim() || '';
    if (!summary.value.trim() && !body) {
        draftTransformError.value = '変換する記事本文を入力してください。';
        return;
    }
    draftTransformBusy.value = true;
    draftTransformError.value = '';
    draftTransformText.value = '';
    try {
        const content = [summary.value.trim(), body].filter(Boolean).join('\n\n');
        draftTransformText.value = await generateArticleTransformation(
            title.value.trim() || getCanvasTitle(),
            content || body,
            draftTransformStyle.value,
        );
        try {
            recordArticleStyle(draftTransformStyle.value);
        }
        catch (error) {
            draftTransformError.value = error instanceof Error ? error.message : '文体の利用記録を保存できませんでした。';
            console.error('文体の利用記録を保存できませんでした。', error);
        }
    }
    catch (error) {
        draftTransformError.value = error instanceof Error ? error.message : '下書きをAI変換できませんでした。';
    }
    finally {
        draftTransformBusy.value = false;
    }
}
function addDraftTransformation() {
    if (!draftTransformText.value.trim())
        return;
    pushCanvasHistory();
    const y = Math.max(
        bodyCanvasPosition.value.y + bodyCanvasPosition.value.h + 24,
        ...canvasItems.value.map((item) => item.y + item.h + 24),
    );
    const item = createCanvasItem('text', {
        x: 24,
        y,
        w: 600,
        h: Math.max(220, Math.ceil(draftTransformText.value.length / 58) * 28),
        content: draftTransformText.value,
    });
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    canvasRevision.value += 1;
    scheduleSave();
    draftTransformOpen.value = false;
}
const SpeechBlockquote = Blockquote.extend({
    addAttributes() {
        return {
            kind: {
                default: null,
                parseHTML: (element) => element.getAttribute('data-kind'),
                renderHTML: (attributes) => attributes.kind ? { 'data-kind': attributes.kind } : {},
            },
        };
    },
});
const editor = useEditor({
    content: '<p></p>',
    extensions: [
        StarterKit.configure({ blockquote: false }),
        SpeechBlockquote,
        HighlightMark,
        TextStyleMark,
        UnderlineMark,
        Image.configure({ inline: false, allowBase64: true }),
        EditableTable.configure({ resizable: true, allowTableNodeSelection: true, View: DraggableTableView }),
        StyledTableRow,
        StyledTableHeader,
        StyledTableCell,
    ],
    editorProps: {
        attributes: {
            class: 'canvas-body-editor',
            'aria-label': '記事本文',
        },
    },
    onFocus: activateBodyEditor,
    onCreate: ({ editor: currentEditor }) => {
        currentEditor.view.dom.classList.toggle('is-empty', currentEditor.isEmpty);
    },
    onSelectionUpdate: ({ editor: currentEditor }) => {
        if (activeCanvasItemId.value === bodyCanvasId)
            updateTableMenu(currentEditor);
    },
    onUpdate: ({ editor: currentEditor }) => {
        currentEditor.view.dom.classList.toggle('is-empty', currentEditor.isEmpty);
        if (activeCanvasItemId.value === bodyCanvasId)
            updateTableMenu(currentEditor);
        if (ready.value) {
            scheduleSave();
            canvasRevision.value += 1;
        }
    },
});
const formattingEditor = computed(() => activeCanvasTextEditor.value);
const tags = computed(() => tagsInput.value.split(',').map((tag) => tag.trim()).filter(Boolean));
const paperSheetHeight = computed(() => Math.max(830, ...canvasItems.value.map((item) => item.y + item.h + 58), ...canvasStrokes.value.flatMap((stroke) => (stroke.points ?? []).map((point) => point.y + 58))));
const selectionBounds = computed(() => {
    const items = canvasItems.value.filter((item) => selectedCanvasItemIds.value.includes(item.id));
    const strokes = canvasStrokes.value.filter((stroke) => selectedCanvasStrokeIds.value.includes(stroke.id));
    if (items.length + strokes.length < 2 && strokes.length === 0)
        return null;
    const bounds = [];
    for (const item of items)
        bounds.push({ left: item.x, top: item.y, right: item.x + item.w, bottom: item.y + item.h });
    for (const stroke of strokes) {
        const points = stroke.points ?? [];
        if (!points.length)
            continue;
        const margin = Math.max(4, (stroke.width ?? 3) / 2);
        bounds.push({
            left: Math.min(...points.map((point) => point.x)) - margin,
            top: Math.min(...points.map((point) => point.y)) - margin,
            right: Math.max(...points.map((point) => point.x)) + margin,
            bottom: Math.max(...points.map((point) => point.y)) + margin,
        });
    }
    if (!bounds.length)
        return null;
    const left = Math.max(0, Math.min(...bounds.map((bound) => bound.left)));
    const top = Math.max(0, Math.min(...bounds.map((bound) => bound.top)));
    const right = Math.min(730, Math.max(...bounds.map((bound) => bound.right)));
    const bottom = Math.min(paperSheetHeight.value, Math.max(...bounds.map((bound) => bound.bottom)));
    return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
});
const expandedInputItems = computed(() => {
    const bounds = lassoBounds.value;
    if (!bounds)
        return [];
    return canvasItems.value.filter((item) =>
        item.x < bounds.x + bounds.w && item.x + item.w > bounds.x
        && item.y < bounds.y + bounds.h && item.y + item.h > bounds.y);
});
const hasSelectedText = computed(() => getSelectedCanvasItems().some((item) => ['text', 'quote', 'code', 'table'].includes(item.type) && (item.content || item.richContent)));
const previewPaperHeight = computed(() => paperSheetHeight.value + previewCanvasOffsetY.value);
const paperFrameStyle = computed(() => ({
    '--paper-content-height': `${preview.value ? previewPaperHeight.value : paperSheetHeight.value}px`,
    '--paper-scale': preview.value ? previewPaperScale.value : paperScale.value,
    height: `${Math.max(830, preview.value ? previewPaperHeight.value : paperSheetHeight.value) * (preview.value ? previewPaperScale.value : paperScale.value)}px`,
}));
const paperStyle = computed(() => ({ backgroundColor: canvasBackground.value }));
const previewCanvasStyle = computed(() => ({
    top: `${previewCanvasOffsetY.value}px`,
    height: `${paperSheetHeight.value}px`,
}));
async function openPreview() {
    previewPaperScale.value = paperScale.value;
    preview.value = true;
    await nextTick();
    const sheetRect = paperSheet.value?.getBoundingClientRect();
    const anchorRect = previewCanvasAnchor.value?.getBoundingClientRect();
    if (sheetRect && anchorRect) {
        previewCanvasOffsetY.value = (anchorRect.top - sheetRect.top) / previewPaperScale.value;
    }
}
function canvasTextHtml(item) {
    return item.richContent
        ? generateHTML(item.richContent, [StarterKit, HighlightMark, TextStyleMark, UnderlineMark, Image, EditableTable, StyledTableRow, StyledTableHeader, StyledTableCell])
        : markdownToHtml(item.content);
}
onMounted(async () => {
    paperResizeObserver = new ResizeObserver(updatePaperScale);
    observePaperSheet(paperSheet.value);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopPointerDrag);
    window.addEventListener('pointercancel', stopPointerDrag);
    window.addEventListener('mouseup', stopPointerDrag);
    window.addEventListener('keydown', handleEditorKeydown);
    document.addEventListener('pointerdown', handleCanvasOutsidePointerDown, true);
    try {
        authorId.value = (await getCurrentUser())?.id ?? 'local-user';
        if (!isNew.value) {
            const existing = await getArticle(articleId.value);
            if (existing) {
                title.value = existing.title;
                summary.value = existing.summary;
                category.value = existing.category;
                tagsInput.value = existing.tags.join(', ');
                cover.value = existing.cover;
                authorId.value = existing.authorId ?? authorId.value;
                if (existing.canvas?.body)
                    bodyCanvasPosition.value = { ...existing.canvas.body };
                canvasItems.value = (existing.canvas?.items ?? []).map((item, index) => ({
                    ...item,
                    zIndex: item.zIndex ?? index + 1,
                }));
                canvasStrokes.value = Array.isArray(existing.canvas?.strokes) ? existing.canvas.strokes : [];
                const tools = existing.canvas?.tools;
                if (tools) {
                    const validTools = ['select', 'lasso', 'pen', 'highlighter', 'eraser', 'object-eraser', 'shape-rectangle', 'shape-ellipse'];
                    activeTool.value = validTools.includes(tools.activeTool) ? tools.activeTool : 'pen';
                    penColor.value = /^#[\da-f]{6}$/i.test(tools.penColor) ? tools.penColor : '#7f6658';
                    penWidth.value = Number.isFinite(tools.penWidth) ? clamp(tools.penWidth, 0.5, 30) : 3;
                    inkOpacity.value = Number.isFinite(tools.inkOpacity) ? clamp(tools.inkOpacity, 0.1, 1) : 1;
                    zoomFactor.value = Number.isFinite(tools.zoomFactor) ? clamp(tools.zoomFactor, 0.5, 2.5) : 1;
                    zoomLocked.value = tools.zoomLocked === true;
                }
                const background = existing.canvas?.background;
                if (background) {
                    canvasBackground.value = /^#[\da-f]{6}$/i.test(background.color) ? background.color : '#fffdfa';
                    canvasPattern.value = ['plain', 'grid', 'dots'].includes(background.pattern) ? background.pattern : 'plain';
                }
                quizQuestions.value = existing.quizQuestions ?? [];
                for (const question of quizQuestions.value) {
                    if (!canvasItems.value.some((item) => item.questionId === question.id)) {
                        const item = createCanvasItem('quiz');
                        item.questionId = question.id;
                        canvasItems.value.push(item);
                    }
                }
                autoSummaryEnabled.value = existing.autoSummaryEnabled ?? true;
                editor.value?.commands.setContent(existing.content);
                const legacyText = editor.value?.getText().trim();
                if (legacyText && !canvasItems.value.some((item) => item.source === 'legacy-body')) {
                    const body = existing.canvas?.body;
                    const item = createCanvasItem('text', {
                        x: body?.x ?? 24,
                        y: body?.y ?? 24,
                        w: body?.w ?? 650,
                        h: body?.h ?? 500,
                    });
                    item.content = '';
                    item.richContent = existing.content;
                    item.source = 'legacy-body';
                    canvasItems.value.unshift(item);
                }
            }
            else {
                saveError.value = '記事が見つかりません。新しい記事として作成します。';
            }
        }
        else {
            const template = String(route.query.template ?? '');
            if (template === 'explain') {
                title.value = '〇〇のしくみをやさしく解説';
                summary.value = 'この記事でわかることを、ひとことで紹介しましょう。';
                editor.value?.commands.setContent('<h2>〇〇ってなに？</h2><p>まずは基本から説明してみましょう。</p><h2>どんな仕組み？</h2><p>身近なたとえを使って、順番に解説します。</p><blockquote data-kind="speech"><p>💬 ここで大事なポイントをまとめましょう。</p></blockquote><h2>まとめ</h2><p>覚えておきたいことを整理します。</p>');
            }
            else if (template === 'guide') {
                title.value = '手を動かして学ぶチュートリアル';
                summary.value = '完成するものと、学べるポイントを紹介しましょう。';
                editor.value?.commands.setContent('<h2>今回つくるもの</h2><p>完成イメージと必要な環境を書きましょう。</p><h2>準備</h2><p>必要なツールやセットアップ手順を説明します。</p><h2>実装してみよう</h2><pre><code>// ここにサンプルコードを追加\n</code></pre><h2>動作を確認する</h2><p>期待する結果や、つまずきやすい点を紹介しましょう。</p><h2>まとめ</h2><p>今回のポイントを振り返ります。</p>');
            }
            else if (template === 'summary') {
                title.value = '〇〇を図解でまとめる';
                summary.value = '要点を短く紹介して、全体像を見せましょう。';
                editor.value?.commands.setContent('<h2>まず全体像</h2><p>テーマの全体像を短く説明します。</p><h2>ポイント 1</h2><p>ひとつ目の要点と、その理由を書きます。</p><h2>ポイント 2</h2><p>ふたつ目の要点を、具体例と一緒に紹介します。</p><h2>ポイント 3</h2><p>最後の要点を整理します。</p><blockquote><p>✳ ここに大切なまとめを入れましょう。</p></blockquote>');
            }
        }
        if (isNew.value && editor.value && !editor.value.isEmpty) {
            const item = createCanvasItem('text', { x: 24, y: 24, w: 650, h: 600 });
            item.content = '';
            item.richContent = editor.value.getJSON();
            item.source = 'template-content';
            canvasItems.value.unshift(item);
        }
    }
    catch (error) {
        saveError.value = error instanceof Error ? error.message : '記事を読み込めませんでした。';
    }
    ready.value = true;
});
watch([title, summary, category, tagsInput, cover, autoSummaryEnabled], () => {
    if (ready.value) {
        scheduleSave();
        canvasRevision.value += 1;
    }
});
watch(canvasItems, () => {
    if (ready.value && !canvasPointerState.value) {
        scheduleSave();
        canvasRevision.value += 1;
    }
}, { deep: true });
watch(canvasStrokes, () => {
    if (ready.value && !canvasPointerState.value) {
        scheduleSave();
        canvasRevision.value += 1;
    }
}, { deep: true });
watch([activeTool, penColor, penWidth, inkOpacity, zoomFactor, zoomLocked, canvasBackground, canvasPattern], () => {
    if (ready.value)
        scheduleSave();
});
watch(zoomFactor, updatePaperScale);
watch(bodyCanvasPosition, () => {
    if (ready.value) {
        scheduleSave();
        canvasRevision.value += 1;
    }
}, { deep: true });
watch(quizQuestions, () => {
    if (ready.value)
        scheduleSave();
}, { deep: true });
function currentArticle(status) {
    const content = { type: 'doc', content: [] };
    const id = isNew.value ? (route.query.id ? String(route.query.id) : crypto.randomUUID()) : articleId.value;
    const publishedAt = status === 'published' ? new Date().toISOString() : undefined;
    const canvas = {
        mode: 'full-page',
        items: canvasItems.value,
        strokes: canvasStrokes.value,
        tools: {
            activeTool: activeTool.value,
            penColor: penColor.value,
            penWidth: penWidth.value,
            inkOpacity: inkOpacity.value,
            zoomFactor: zoomFactor.value,
            zoomLocked: zoomLocked.value,
        },
        background: { color: canvasBackground.value, pattern: canvasPattern.value },
    };
    return {
        id,
        slug: slugify(getCanvasTitle()),
        title: getCanvasTitle(),
        summary: getCanvasSummary(),
        category: category.value,
        tags: tags.value,
        cover: cover.value,
        content: {
            ...content,
            canvas,
            quizQuestions: quizQuestions.value,
            autoSummaryEnabled: autoSummaryEnabled.value,
        },
        status,
        updatedAt: new Date().toISOString(),
        publishedAt,
        authorId: authorId.value,
        canvas,
        quizQuestions: quizQuestions.value,
        autoSummaryEnabled: autoSummaryEnabled.value,
    };
}
function scheduleSave() {
    if (saveTimer)
        clearTimeout(saveTimer);
    saveMessage.value = '変更を保存中…';
    saveTimer = setTimeout(() => { void saveDraft(); }, 900);
}
async function saveDraft() {
    if (saving.value || !ready.value)
        return;
    if (saveTimer)
        clearTimeout(saveTimer);
    saving.value = true;
    saveError.value = '';
    try {
        const saved = await saveArticle(currentArticle('draft'));
        saveMessage.value = `保存済み · ${new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit' }).format(new Date(saved.updatedAt))}`;
        if (isNew.value) {
            await router.replace({ path: `/editor/${saved.id}` });
        }
    }
    catch (error) {
        saveError.value = error instanceof Error ? error.message : '記事を保存できませんでした。';
        saveMessage.value = '保存に失敗しました';
    }
    finally {
        saving.value = false;
    }
}
async function publishArticle() {
    saving.value = true;
    if (saveTimer)
        clearTimeout(saveTimer);
    saveError.value = '';
    try {
        const article = await saveArticle(currentArticle('published'));
        if (isNew.value)
            await router.replace({ path: `/editor/${article.id}` });
        publishedUrl.value = `${window.location.origin}/articles/${article.slug}`;
        saveMessage.value = '記事を公開しました';
    }
    catch (error) {
        saveError.value = error instanceof Error ? error.message : '記事を公開できませんでした。';
    }
    finally {
        saving.value = false;
    }
}
async function insertImage(event) {
    const file = event.target.files?.[0];
    if (!file)
        return;
    if (!file.type.startsWith('image/')) {
        saveError.value = '画像ファイルを選択してください。';
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        saveError.value = '画像は5MB以下のファイルを選択してください。';
        return;
    }
    saveError.value = '';
    try {
        const src = await uploadArticleImage(file);
        const item = createCanvasItem('image', { content: src });
        item.alt = file.name;
        canvasItems.value.push(item);
        activeCanvasItemId.value = item.id;
        scheduleSave();
    }
    catch (error) {
        saveError.value = error instanceof Error ? error.message : '画像をアップロードできませんでした。';
    }
    ;
    event.target.value = '';
}
async function setCoverImage(event) {
    const file = event.target.files?.[0];
    if (!file)
        return;
    if (!file.type.startsWith('image/')) {
        saveError.value = '画像ファイルを選択してください。';
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        saveError.value = '画像は5MB以下のファイルを選択してください。';
        return;
    }
    try {
        cover.value = await uploadArticleImage(file);
        saveError.value = '';
    }
    catch (error) {
        saveError.value = error instanceof Error ? error.message : '画像をアップロードできませんでした。';
    }
    ;
    event.target.value = '';
}
function insertSpeechBubble() {
    formattingEditor.value?.chain().focus().insertContent('<blockquote data-kind="speech"><p>💬 ここに吹き出しの内容を書いてください。</p></blockquote><p></p>').run();
}
function addTable() {
    pushCanvasHistory();
    const item = createCanvasItem('table');
    item.richContent = {
        type: 'doc',
        content: [{
                type: 'table',
                content: Array.from({ length: 3 }, (_, row) => ({
                    type: 'tableRow',
                    content: Array.from({ length: 3 }, () => ({
                        type: row === 0 ? 'tableHeader' : 'tableCell',
                        content: [{ type: 'paragraph' }],
                    })),
                })),
            }],
    };
    canvasItems.value.push(item);
    activeCanvasItemId.value = item.id;
    activeCanvasTextEditor.value = null;
    scheduleSave();
}
function updatePaperScale() {
    if (preview.value)
        return;
    const parent = paperSheet.value?.parentElement;
    if (!parent) {
        paperScale.value = 1;
        return;
    }
    const style = getComputedStyle(parent);
    const availableWidth = parent.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    const fitScale = Math.min(1, Math.max(0.01, availableWidth / 730));
    paperScale.value = fitScale * zoomFactor.value;
}
function observePaperSheet(sheet) {
    paperResizeObserver?.disconnect();
    if (!sheet?.parentElement || !paperResizeObserver)
        return;
    paperResizeObserver.observe(sheet.parentElement);
    updatePaperScale();
}
watch(paperSheet, observePaperSheet, { flush: 'post' });
async function copyPublishedUrl() {
    try {
        await navigator.clipboard.writeText(publishedUrl.value);
        saveMessage.value = '公開URLをコピーしました';
    }
    catch (error) {
        console.error('公開URLをコピーできませんでした。', error);
    }
}
onBeforeUnmount(() => {
    paperResizeObserver?.disconnect();
    if (saveTimer)
        clearTimeout(saveTimer);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', stopPointerDrag);
    window.removeEventListener('pointercancel', stopPointerDrag);
    window.removeEventListener('mouseup', stopPointerDrag);
    window.removeEventListener('keydown', handleEditorKeydown);
    document.removeEventListener('pointerdown', handleCanvasOutsidePointerDown, true);
    editor.value?.destroy();
});
</script>

<template>
  <div class="editor-app">
    <header class="editor-topbar">
      <div class="editor-top-left"><RouterLink to="/" class="editor-brand"><img class="brand-mark" :src="logoUrl" alt="" /><b>NU<span class="brand-accent">Y</span>E</b></RouterLink><span class="top-divider"></span><RouterLink to="/me" class="editor-back"><ArrowLeft :size="15" /><span>マイページ</span></RouterLink></div>
      <div class="editor-save-status" :class="{ 'save-failed': saveError }"><span class="save-dot"></span>{{ saveError || saveMessage }}</div>
      <div class="editor-top-actions"><button type="button" class="editor-preview-button memo-chat-toggle" :class="{ selected: memoChatOpen }" :aria-expanded="memoChatOpen" title="編集中の下書き本文を読んで質問に答えるAI" @click="memoChatOpen = !memoChatOpen"><MessageCircle :size="15" /><span>下書きAI</span></button><button class="editor-preview-button editor-transform-button" @click="openDraftTransform"><Sparkles :size="15" />文体変換</button><button class="editor-preview-button" @click="openPreview"><Eye :size="15" />プレビュー</button><button class="button button-publish" :disabled="saving" @click="publishArticle">公開する <ArrowRight :size="15" /></button></div>
    </header>

    <div class="editor-workspace">
      <aside class="editor-sidebar">
        <div class="sidebar-heading"><span>記事の設定</span><button aria-label="設定を折りたたむ"><ChevronDown :size="15" /></button></div>
        <label class="field-label" for="article-title">タイトル</label>
        <input id="article-title" v-model="title" class="title-input" placeholder="記事タイトル" />
        <label class="field-label" for="article-summary">概要</label>
        <textarea id="article-summary" v-model="summary" class="sidebar-textarea" rows="3" placeholder="記事の概要"></textarea>
        <div class="summary-setting">
          <label class="summary-setting-toggle">
            <input v-model="autoSummaryEnabled" type="checkbox" />
            <span><Sparkles :size="14" /><b>AIによる概要作成</b></span>
            <small>{{ autoSummaryEnabled ? '有効' : '無効' }}</small>
          </label>
          <button type="button" class="summary-generate-button" :disabled="summaryBusy" @click="generateSummary">{{ summaryBusy ? '生成中…' : 'キャンバスから概要を作成' }}</button>
          <small v-if="summaryError" class="summary-generation-error" role="alert">{{ summaryError }}</small>
        </div>
        <label class="field-label" for="article-category">カテゴリ</label>
        <select id="article-category" v-model="category" class="sidebar-select"><option>テクノロジー</option><option>プログラミング</option><option>デザイン</option><option>AI</option><option>お知らせ</option></select>
        <label class="field-label" for="article-tags">タグ <small>カンマ区切り</small></label>
        <input id="article-tags" v-model="tagsInput" class="sidebar-input" placeholder="例: Vue, はじめて" />
        <div v-if="tags.length" class="editor-tags"><span v-for="tag in tags" :key="tag">#{{ tag }}</span></div>
        <div class="side-separator"></div>
        <div class="side-section-title">カバー画像 <span>任意</span></div>
        <button class="cover-upload" @click="coverInput?.click()"><img v-if="cover" :src="cover" alt="カバー画像" /><template v-else><ImagePlus :size="18" /><span>画像を追加</span><small>5MBまで</small></template></button>
        <input ref="coverInput" type="file" accept="image/*" class="hidden" @change="setCoverImage" />
        <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="insertImage" />
        <div class="editor-sidebar-bottom"><button @click="saveDraft" class="side-save"><Save :size="15" />下書きとして保存</button><span>画像はブラウザ内に保存されます</span></div>
      </aside>

      <section class="editor-main">
          <div class="editor-toolbar-wrap">
            <div class="editor-toolbar">
              <button title="選択・移動" :class="{ selected: activeTool === 'select' }" @click="activeTool = 'select'"><MousePointer2 :size="17" /></button>
              <button title="投げ縄で複数選択" :class="{ selected: activeTool === 'lasso' }" @click="activeTool = 'lasso'"><MousePointer2 :size="17" /></button>
              <button title="ペン" :class="{ selected: activeTool === 'pen' }" @click="activeTool = 'pen'"><Pencil :size="17" /></button>
              <button type="button" :class="{ selected: drawModeActive }" :aria-pressed="drawModeActive" :title="drawModeActive ? 'Dキーでフリードローを終了' : 'Dキーでマウスを押さずに描画'" @click="toggleDrawMode()"><Pencil :size="17" /><span class="draw-mode-label">D</span></button>
              <button title="蛍光ペン" :class="{ selected: activeTool === 'highlighter' }" @click="activeTool = 'highlighter'"><Highlighter :size="17" /></button>
              <button title="ストローク消しゴム" :class="{ selected: activeTool === 'eraser' }" @click="activeTool = 'eraser'"><Eraser :size="17" /></button>
              <button title="オブジェクト消しゴム" :class="{ selected: activeTool === 'object-eraser' }" @click="activeTool = 'object-eraser'"><X :size="17" /></button>
              <span class="toolbar-separator"></span>
              <button title="四角形を描く" :class="{ selected: activeTool === 'shape-rectangle' }" @click="activeTool = 'shape-rectangle'"><Square :size="17" /></button>
              <button title="楕円を描く" :class="{ selected: activeTool === 'shape-ellipse' }" @click="activeTool = 'shape-ellipse'"><Circle :size="17" /></button>
              <label class="text-style-control" title="ペンの色"><span>色</span><input v-model="penColor" type="color" aria-label="ペンの色" /></label>
              <label class="text-style-control" title="ペンの太さ"><span>太さ</span><input v-model.number="penWidth" type="number" min="0.5" max="30" step="0.5" aria-label="ペンの太さ（ピクセル）" /><span>px</span></label>
              <label class="text-style-control" title="インクの透明度"><span>透明度</span><input v-model.number="inkOpacity" type="range" min="0.1" max="1" step="0.05" aria-label="インクの透明度" /></label>
              <div class="ink-palette" role="group" aria-label="インクの色パレット">
                <button v-for="color in inkPalette" :key="color" type="button" :title="`${color}を選ぶ`" :aria-label="`${color}を選ぶ`" :class="{ selected: penColor === color }" :style="{ backgroundColor: color }" @click="penColor = color"></button>
              </div>
              <label class="text-style-control" title="キャンバスの背景色"><span>背景</span><input v-model="canvasBackground" type="color" aria-label="キャンバスの背景色" /></label>
              <select v-model="canvasPattern" aria-label="キャンバスの背景パターン"><option value="plain">無地</option><option value="grid">方眼</option><option value="dots">ドット</option></select>
            </div>
          </div>
          <div v-if="activeCanvasTextEditor" class="editor-toolbar-wrap">
            <div class="editor-toolbar">
              <button title="元に戻す" :disabled="!formattingEditor?.can().undo()" @mousedown.prevent @click="formattingEditor?.chain().focus().undo().run()"><Undo2 :size="17" /></button>
              <button title="やり直す" :disabled="!formattingEditor?.can().redo()" @mousedown.prevent @click="formattingEditor?.chain().focus().redo().run()"><Redo2 :size="17" /></button>
              <select aria-label="テキストスタイル" @change="(event) => { const val = event.target.value; if (val === 'p') formattingEditor?.chain().focus().setParagraph().run(); else formattingEditor?.chain().focus().toggleHeading({ level: Number(val) }).run() }"><option value="p">本文</option><option value="1">見出し 1</option><option value="2">見出し 2</option><option value="3">見出し 3</option></select>
              <button title="太字" :class="{ selected: formattingEditor?.isActive('bold') }" @mousedown.prevent @click="formattingEditor?.chain().focus().toggleBold().run()"><Bold :size="17" /></button>
              <button title="斜体" :class="{ selected: formattingEditor?.isActive('italic') }" @mousedown.prevent @click="formattingEditor?.chain().focus().toggleItalic().run()"><Italic :size="17" /></button>
              <button title="蛍光ペン" :class="{ selected: formattingEditor?.isActive('highlight') }" @mousedown.prevent @click="applyHighlight"><Highlighter :size="17" /></button>
              <label class="text-style-control" title="蛍光ペンの色"><span>蛍光色</span><input v-model="highlightColor" type="color" aria-label="蛍光ペンの色" @input="applyHighlightColor" /></label>
              <button title="下線" :class="{ selected: formattingEditor?.isActive('underline') }" @mousedown.prevent @click="formattingEditor?.chain().focus().toggleUnderline().run()"><Underline :size="17" /></button>
              <label class="text-style-control" title="文字色"><span>文字色</span><input type="color" aria-label="文字色" value="#46413c" @input="applyBodyTextStyle('color', $event)" /></label>
              <button title="箇条書き" :class="{ selected: formattingEditor?.isActive('bulletList') }" @mousedown.prevent @click="formattingEditor?.chain().focus().toggleBulletList().run()"><List :size="17" /></button>
              <button title="番号付きリスト" :class="{ selected: formattingEditor?.isActive('orderedList') }" @mousedown.prevent @click="formattingEditor?.chain().focus().toggleOrderedList().run()"><ListOrdered :size="17" /></button>
              <button title="引用" @mousedown.prevent @click="formattingEditor?.chain().focus().toggleBlockquote().run()"><MessageSquareQuote :size="17" /></button>
              <button title="コードブロック" @mousedown.prevent @click="formattingEditor?.chain().focus().toggleCodeBlock().run()"><Code2 :size="17" /></button>
              <button title="吹き出しを追加" @click="insertSpeechBubble"><span class="bubble-tool">•••</span></button>
            </div>
          </div>
          <div class="sheet-item-tools">
            <span>シートに追加</span>
            <button @click="addCanvasItem('text')"><Plus :size="13" />テキスト</button>
            <button @click="addCanvasItem('shape', 'rectangle')">四角</button>
            <button @click="addCanvasItem('shape', 'ellipse')">円</button>
            <button @click="addCanvasItem('shape', 'triangle')">三角</button>
            <button @click="addCanvasItem('shape', 'arrow')">矢印</button>
            <button @click="addCanvasItem('shape', 'line')">線</button>
            <button @click="activeTool = 'pen'"><Pencil :size="13" />手書き</button>
            <button title="画像をキャンバスに追加" @click="fileInput?.click()"><ImagePlus :size="13" />画像</button>
            <button title="YouTube、Vimeo、動画URLを追加" @click="openVideoDialog">動画</button>
            <button @click="addCanvasItem('code')"><Code2 :size="13" />コード</button>
            <button @click="addCanvasItem('quote')">吹き出し</button>
            <button @click="addQuizQuestion"><Sparkles :size="13" />クイズ</button>
            <button title="選択中の要素をコピー" :disabled="!getSelectedCanvasItem()" @click="copySelectedCanvasItem"><Copy :size="13" />コピー</button>
            <button title="選択中の要素を切り取り" :disabled="!getSelectedCanvasItem()" @click="cutSelectedCanvasItem"><Scissors :size="13" />切り取り</button>
            <button title="要素を貼り付け" :disabled="!canvasClipboard" @click="pasteCanvasItem"><ClipboardPaste :size="13" />貼り付け</button>
            <button title="選択した要素を削除" :disabled="!getSelectedCanvasItem() && !selectedCanvasStrokeIds.length" @click="deleteSelectedCanvasItem"><X :size="13" />削除</button>
            <button title="選択したテキストだけをAIで整形・提案" :disabled="!hasSelectedText" @click="openSelectionAiDialog"><Sparkles :size="13" />選択部分AI</button>
            <button title="選択中の要素を最前面へ" :disabled="!getSelectedCanvasItem()" @click="changeSelectedCanvasLayer('front')">最前面</button>
            <button title="選択中の要素を最背面へ" :disabled="!getSelectedCanvasItem()" @click="changeSelectedCanvasLayer('back')">最背面</button>
            <button title="独立した表を追加" @mousedown.prevent @click="addTable"><Table2 :size="13" />表</button>
            <button v-if="lassoBounds" type="button" class="expanded-input-toggle" :class="{ selected: expandedInputOpen }" @click="toggleExpandedInput">{{ expandedInputOpen ? '拡大入力を閉じる' : '選択範囲を拡大入力' }}</button>
            <span class="toolbar-separator"></span>
            <button title="キャンバスの元に戻す" :disabled="!canvasUndoStack.length" @click="undoCanvasChange"><Undo2 :size="13" />戻す</button>
            <button title="キャンバスのやり直し" :disabled="!canvasRedoStack.length" @click="redoCanvasChange"><Redo2 :size="13" />やり直し</button>
            <button title="手書き線を自然に整形" @click="refineHandwriting">整形</button>
            <button title="元の手書きに戻す" @click="restoreHandwriting">元の筆跡</button>
            <button title="メモ全体を分析して図解を提案" :disabled="suggestionBusy" @click="analyzeCanvas"><Sparkles :size="13" />{{ suggestionBusy ? '分析中…' : 'AIで図解提案' }}</button>
          </div>
          <div class="canvas-scroll">
            <div v-if="!preview" class="paper-sheet-frame" :style="paperFrameStyle">
            <div ref="paperSheet" class="paper-sheet" :class="`canvas-background-${canvasPattern}`" :style="paperStyle">
              <div ref="canvasSurface" class="canvas-surface paper-canvas" :class="[`tool-${activeTool}`, { 'draw-mode-active': drawModeActive }]" @pointerdown.capture="beginCanvasPointer" @pointerdown.self="clearCanvasSelection" @dblclick.stop.prevent="addTextAtCanvas">
                <CanvasInk :strokes="canvasStrokes" :selected-stroke-ids="selectedCanvasStrokeIds" :height="paperSheetHeight" />
                <svg v-if="lassoPath.length" class="canvas-lasso-preview" :viewBox="`0 0 730 ${paperSheetHeight}`" preserveAspectRatio="none" aria-hidden="true">
                  <polyline :points="lassoPath.map((point) => `${point.x},${point.y}`).join(' ')" />
                </svg>
                <div v-if="lassoBounds" class="canvas-lasso-bounds" :style="{ left: `${lassoBounds.x}px`, top: `${lassoBounds.y}px`, width: `${lassoBounds.w}px`, height: `${lassoBounds.h}px` }" aria-hidden="true"></div>
                <div v-if="tableOutlinePosition" class="table-selection-outline" :style="{ left: `${tableOutlinePosition.left}px`, top: `${tableOutlinePosition.top}px`, width: `${tableOutlinePosition.width}px`, height: `${tableOutlinePosition.height}px` }" aria-hidden="true"></div>
                <div v-if="tableMenuPosition" class="table-floating-menu" :style="{ left: `${tableMenuPosition.left}px`, top: `${tableMenuPosition.top}px` }" aria-label="表の編集" @pointerdown.stop>
                  <button type="button" title="行を上に追加" @pointerdown.prevent @click="selectedTableEditor?.chain().focus().addRowBefore().run()">行＋上</button>
                  <button type="button" title="行を下に追加" @pointerdown.prevent @click="selectedTableEditor?.chain().focus().addRowAfter().run()">行＋下</button>
                  <button type="button" title="選択行を削除" @pointerdown.prevent @click="selectedTableEditor?.chain().focus().deleteRow().run()">行－</button>
                  <button type="button" title="列を左に追加" @pointerdown.prevent @click="selectedTableEditor?.chain().focus().addColumnBefore().run()">列＋左</button>
                  <button type="button" title="列を右に追加" @pointerdown.prevent @click="selectedTableEditor?.chain().focus().addColumnAfter().run()">列＋右</button>
                  <button type="button" title="選択列を削除" @pointerdown.prevent @click="selectedTableEditor?.chain().focus().deleteColumn().run()">列－</button>
                  <label title="選択セルの塗りつぶし色">塗<input type="color" value="#ffffff" @pointerdown.stop @input="selectedTableEditor?.chain().focus().setCellAttribute('backgroundColor', ($event.target).value).run()" /></label>
                  <label title="選択セルの枠線の太さ">枠<input type="number" min="0" max="20" value="1" @pointerdown.stop @change="selectedTableEditor?.chain().focus().setCellAttribute('borderWidth', Number(($event.target).value)).run()" />px</label>
                  <button type="button" title="表を削除" @pointerdown.prevent @click="selectedTableEditor?.chain().focus().deleteTable().run()">表－</button>
                </div>
                <div v-if="selectionBounds" class="canvas-selection-group" :style="{ left: `${selectionBounds.x}px`, top: `${selectionBounds.y}px`, width: `${selectionBounds.w}px`, height: `${selectionBounds.h}px` }">
                  <div class="canvas-selection-group-header" @pointerdown="startSelectionDrag">
                    <span>選択 {{ selectedCanvasItemIds.length + selectedCanvasStrokeIds.length }} 件 · ドラッグで移動</span>
                    <button type="button" :disabled="!hasSelectedText" @pointerdown.stop @click="openSelectionAiDialog">選択部分AI</button>
                    <button type="button" @pointerdown.stop @click="deleteSelectedCanvasItem">削除</button>
                  </div>
                  <button type="button" class="canvas-selection-resize-handle" aria-label="選択範囲の拡大・縮小" @pointerdown="startSelectionResize"></button>
                </div>
                <div v-for="(item, index) in canvasItems" :key="item.id" class="canvas-item" :class="[`canvas-item-${item.type}`, `canvas-shape-${item.shape ?? 'rectangle'}`, { selected: selectedCanvasItemIds.includes(item.id) || activeCanvasItemId === item.id }]" :style="{ left: `${item.x}px`, top: `${item.y}px`, width: `${item.w}px`, height: `${item.h}px`, zIndex: item.zIndex ?? index + 1 }" @pointerdown="selectCanvasItem(item, $event)">
                  <div v-if="activeCanvasItemId === item.id" class="canvas-item-header" @pointerdown.stop="startCanvasDrag(item, $event)">
                    <span title="ドラッグで位置を調整" aria-label="ドラッグで位置を調整">⠿</span>
                    <template v-if="item.type === 'shape'">
                      <select v-model="item.shape" aria-label="図形の種類" @pointerdown.stop>
                        <option value="rectangle">四角</option><option value="ellipse">円</option><option value="triangle">三角</option><option value="arrow">矢印</option><option value="line">線</option>
                      </select>
                      <label title="枠線の色"><span>枠</span><input :value="item.color || '#b96c50'" type="color" aria-label="図形の枠線の色" @input="item.color = ($event.target).value" @pointerdown.stop /></label>
                      <label title="塗りつぶし"><span>塗り</span><input :value="item.fillColor || '#ffffff'" type="color" aria-label="図形の塗りつぶし色" @input="item.fillColor = ($event.target).value" @pointerdown.stop /></label>
                      <label title="枠線の太さ"><span>太さ</span><input v-model.number="item.strokeWidth" type="number" min="0" max="30" aria-label="枠線の太さ" @pointerdown.stop /></label>
                      <label title="角の丸さ"><span>角</span><input v-model.number="item.cornerRadius" type="number" min="0" max="100" aria-label="角の丸さ" @pointerdown.stop /></label>
                    </template>
                    <template v-else-if="item.type === 'text' || item.type === 'quote' || item.type === 'code'">
                      <label title="文字色"><span>文字</span><input :value="item.textColor || '#3a3430'" type="color" aria-label="テキストボックスの文字色" @input="item.textColor = ($event.target).value" @pointerdown.stop /></label>
                      <label title="文字サイズ（px）"><span>サイズ</span><input v-model.number="item.fontSize" type="number" min="1" max="200" aria-label="テキストボックスの文字サイズ（ピクセル）" @pointerdown.stop /></label>
                    </template>
                    <template v-else-if="item.type === 'drawing'">
                      <label title="手書きのインク色"><span>インク</span><input v-model="item.color" type="color" aria-label="手書きのインク色" @pointerdown.stop /></label>
                      <label title="手書きの太さ（px）"><span>太さ</span><input v-model.number="item.strokeWidth" type="number" min="0.5" max="30" step="0.5" aria-label="手書きのインクの太さ（ピクセル）" @pointerdown.stop /></label>
                    </template>
                    <label v-else-if="item.type === 'video'" title="動画のURL"><span>URL</span><input v-model="item.content" type="url" aria-label="動画のURL" @pointerdown.stop /></label>
                    <label title="重なり順"><span>前後</span><input v-model.number="item.zIndex" type="number" step="1" aria-label="要素の重なり順" @pointerdown.stop /></label>
                    <button type="button" class="canvas-item-delete" @pointerdown.stop @click="deleteCanvasItem(item)">削除</button>
                  </div>
                  <CanvasTextEditor v-if="item.type === 'text' || item.type === 'quote' || item.type === 'table'" :item="item" :style="{ color: item.textColor || '#3a3430', fontSize: `${item.fontSize ?? 14}px` }" @activate="activateCanvasTextEditor(item, $event)" @selection-update="updateCanvasTableMenu(item, $event)" @table-pointer-down="(currentEditor, wrapper) => selectCanvasTable(item, currentEditor, wrapper)" />
                  <textarea v-else-if="item.type === 'code' && activeCanvasItemId === item.id" v-model="item.content" class="canvas-item-editor" placeholder="コードを記述" @pointerdown.stop></textarea>
                  <div v-else-if="item.type === 'code'" class="canvas-code-preview" :style="{ color: item.textColor || '#efede5', fontSize: `${item.fontSize ?? 14}px` }">{{ item.content }}</div>
                  <img v-else-if="item.type === 'image' && item.content" class="canvas-image-preview" :src="item.content" :alt="item.alt || ''" />
                  <div v-else-if="item.type === 'image'" class="canvas-image-placeholder">画像URLを設定</div>
                  <div v-else-if="item.type === 'video'" class="canvas-video-frame">
                    <video v-if="getVideoSource(item.content)?.kind === 'video'" :src="getVideoSource(item.content).src" controls preload="metadata"></video>
                    <iframe v-else-if="getVideoSource(item.content)?.kind === 'embed'" :src="getVideoSource(item.content).src" title="埋め込み動画" loading="lazy" allow="fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation" allowfullscreen></iframe>
                    <div v-else class="canvas-video-placeholder">有効な動画URLを入力してください</div>
                  </div>
                  <svg v-else-if="item.type === 'shape'" class="canvas-shape" :style="{ stroke: item.color || '#b96c50', fill: item.fillColor || 'rgba(198,111,81,.08)', strokeWidth: item.strokeWidth ?? 2 }" viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden="true">
                    <rect v-if="item.shape === 'rectangle'" x="12" y="12" width="136" height="76" :rx="item.cornerRadius ?? 8" />
                    <ellipse v-else-if="item.shape === 'ellipse'" cx="80" cy="50" rx="66" ry="36" />
                    <polygon v-else-if="item.shape === 'triangle'" points="80,10 148,88 12,88" />
                    <line v-else-if="item.shape === 'line'" x1="12" y1="50" x2="148" y2="50" />
                    <g v-else><line x1="12" y1="50" x2="138" y2="50" /><polyline points="116,28 140,50 116,72" /></g>
                  </svg>
                  <svg v-else-if="item.type === 'drawing'" class="canvas-drawing" :data-drawing-id="item.id" viewBox="0 0 240 120" preserveAspectRatio="none" aria-label="手書きボックス" @pointerdown="startDrawing(item, $event)">
                    <polyline v-for="(stroke, index) in item.strokes ?? []" :key="index" :points="stroke.map((point) => `${point.x},${point.y}`).join(' ')" :style="{ stroke: item.color || '#7f6658', strokeWidth: item.strokeWidth ?? 3 }" />
                  </svg>
                  <div v-else-if="item.type === 'quiz' && getQuizQuestion(item)" class="canvas-quiz-editor" @pointerdown.stop="activeCanvasItemId = item.id">
                    <select v-model="getQuizQuestion(item).type" aria-label="クイズの回答形式" @pointerdown.stop>
                      <option value="choice">選択肢式</option><option value="text">短答式</option>
                    </select>
                    <textarea v-model="getQuizQuestion(item).prompt" rows="2" placeholder="問題文を入力" aria-label="クイズの問題文"></textarea>
                    <template v-if="getQuizQuestion(item).type === 'choice'">
                      <label v-for="(option, optionIndex) in getQuizQuestion(item).options" :key="optionIndex" class="canvas-quiz-option">
                        <input v-model="getQuizQuestion(item).answerIndex" type="radio" :name="`canvas-answer-${getQuizQuestion(item).id}`" :value="optionIndex" :aria-label="`選択肢${optionIndex + 1}を正解にする`" />
                        <input v-model="getQuizQuestion(item).options[optionIndex]" :placeholder="`選択肢 ${optionIndex + 1}`" />
                        <button type="button" class="canvas-quiz-remove-option" :disabled="getQuizQuestion(item).options.length <= 2" :aria-label="`選択肢${optionIndex + 1}を削除`" @click="removeQuizOption(getQuizQuestion(item), optionIndex)">×</button>
                      </label>
                      <button type="button" class="canvas-quiz-add-option" @click="getQuizQuestion(item).options.push('')">選択肢を追加</button>
                    </template>
                    <input v-else v-model="getQuizQuestion(item).answerText" class="canvas-quiz-short-answer" placeholder="答えを入力" />
                    <input v-model="getQuizQuestion(item).explanation" class="canvas-quiz-explanation" placeholder="解説（任意）" />
                  </div>
                  <template v-if="activeCanvasItemId === item.id && !selectionBounds">
                    <span v-for="corner in ['nw', 'ne', 'sw', 'se']" :key="corner" class="canvas-resize-handle" :class="`resize-${corner}`" :aria-label="`サイズ変更 ${corner}`" @pointerdown="startCanvasResize(item, corner, $event)"></span>
                  </template>
                </div>
              </div>
              </div>
            </div>
          </div>
          <section v-if="expandedInputOpen && lassoBounds" class="expanded-input-dock" aria-label="投げ縄選択範囲の拡大入力">
            <div class="expanded-input-heading">
              <div><b>選択範囲を拡大入力</b><span>{{ Math.round(lassoBounds.w) }} × {{ Math.round(lassoBounds.h) }} px の領域に反映</span></div>
              <div class="expanded-input-modes" role="group" aria-label="入力方法">
                <button type="button" :class="{ selected: expandedInputMode === 'pen' }" @click="expandedInputMode = 'pen'">手書き</button>
                <button type="button" :class="{ selected: expandedInputMode === 'text' }" @click="expandedInputMode = 'text'">文字</button>
                <button type="button" :class="{ selected: expandedInputMode === 'shape' }" @click="expandedInputMode = 'shape'">図形</button>
                <button type="button" :class="{ selected: expandedInputMode === 'edit' }" @click="expandedInputMode = 'edit'">編集</button>
                <button type="button" class="expanded-input-close" aria-label="拡大入力を閉じる" @click="toggleExpandedInput">閉じる</button>
              </div>
            </div>
            <div class="expanded-input-controls">
              <template v-if="expandedInputMode === 'text'">
                <input v-model="expandedText" type="text" placeholder="文字を入力（拡大欄をクリックして位置を選択）" aria-label="ノートに追加する文字" @keydown.enter.prevent="addExpandedText" />
                <button type="button" class="expanded-input-apply" :disabled="!expandedText.trim()" @click="addExpandedText">選択範囲に追加</button>
              </template>
              <template v-else-if="expandedInputMode === 'shape'">
                <select v-model="expandedShape" aria-label="追加する図形">
                  <option value="rectangle">四角</option><option value="ellipse">円</option><option value="triangle">三角</option><option value="arrow">矢印</option><option value="line">線</option>
                </select>
                <span>拡大欄をドラッグして図形を描きます</span>
              </template>
              <span v-else-if="expandedInputMode === 'edit'">要素をドラッグで移動、右下をドラッグでサイズ変更</span>
              <span v-else>選択した範囲に線を描きます</span>
            </div>
            <div class="expanded-input-stage">
              <CanvasInk :strokes="canvasStrokes" :height="lassoBounds.h" :view-box="`${lassoBounds.x} ${lassoBounds.y} ${lassoBounds.w} ${lassoBounds.h}`" />
              <div v-for="item in expandedInputItems" :key="item.id" class="expanded-input-preview-item" :class="`expanded-input-preview-${item.type}`" :style="{ left: `${(item.x - lassoBounds.x) / lassoBounds.w * 100}%`, top: `${(item.y - lassoBounds.y) / lassoBounds.h * 100}%`, width: `${item.w / lassoBounds.w * 100}%`, height: `${item.h / lassoBounds.h * 100}%`, fontSize: `${Math.max(7, (item.fontSize ?? 14) * (expandedInputSurface?.clientHeight ?? 118) / lassoBounds.h)}px`, color: item.textColor || '#3a3430', borderColor: item.color || '#b96c50', backgroundColor: item.fillColor || 'transparent' }">
                <div v-if="item.type === 'text' || item.type === 'quote' || item.type === 'table'" v-html="canvasTextHtml(item)"></div>
                <img v-else-if="item.type === 'image' && item.content" :src="item.content" :alt="item.alt || ''" />
                <pre v-else-if="item.type === 'code'">{{ item.content }}</pre>
                <span v-else-if="item.type === 'shape'">{{ item.shape }}</span>
                <svg v-else-if="item.type === 'drawing'" viewBox="0 0 240 120" preserveAspectRatio="none" aria-hidden="true">
                  <polyline v-for="(stroke, index) in item.strokes ?? []" :key="index" :points="stroke.map((point) => `${point.x},${point.y}`).join(' ')" :style="{ stroke: item.color || '#7f6658', strokeWidth: item.strokeWidth ?? 3 }" />
                </svg>
                <span v-else>{{ item.type === 'video' ? '動画' : item.type === 'quiz' ? 'クイズ' : item.type }}</span>
              </div>
              <svg ref="expandedInputSurface" class="expanded-input-surface" viewBox="0 0 365 100" preserveAspectRatio="none" :class="`expanded-input-${expandedInputMode}`" :aria-label="expandedInputMode === 'edit' ? '投げ縄選択範囲の要素を編集' : '投げ縄選択範囲の拡大入力欄'" @pointerdown="beginExpandedInput" @pointerup="finishExpandedInput" @pointercancel="finishExpandedInput">
                <polyline v-if="expandedInputState?.kind === 'pen'" :points="expandedInputState.stroke.points.map((point) => `${point.x},${point.y}`).join(' ')" />
                <template v-if="expandedInputState?.kind === 'shape'">
                  <rect v-if="expandedShape === 'rectangle'" :x="Math.min(expandedInputState.start.x, expandedInputState.end.x)" :y="Math.min(expandedInputState.start.y, expandedInputState.end.y)" :width="Math.abs(expandedInputState.end.x - expandedInputState.start.x)" :height="Math.abs(expandedInputState.end.y - expandedInputState.start.y)" />
                  <ellipse v-else-if="expandedShape === 'ellipse'" :cx="(expandedInputState.start.x + expandedInputState.end.x) / 2" :cy="(expandedInputState.start.y + expandedInputState.end.y) / 2" :rx="Math.abs(expandedInputState.end.x - expandedInputState.start.x) / 2" :ry="Math.abs(expandedInputState.end.y - expandedInputState.start.y) / 2" />
                  <polygon v-else-if="expandedShape === 'triangle'" :points="`${(expandedInputState.start.x + expandedInputState.end.x) / 2},${Math.min(expandedInputState.start.y, expandedInputState.end.y)} ${Math.max(expandedInputState.start.x, expandedInputState.end.x)},${Math.max(expandedInputState.start.y, expandedInputState.end.y)} ${Math.min(expandedInputState.start.x, expandedInputState.end.x)},${Math.max(expandedInputState.start.y, expandedInputState.end.y)}`" />
                  <line v-else :x1="expandedInputState.start.x" :y1="expandedInputState.start.y" :x2="expandedInputState.end.x" :y2="expandedInputState.end.y" />
                </template>
                <circle v-if="expandedInputMode === 'text'" :cx="expandedTextPosition.x" :cy="expandedTextPosition.y" r="4" />
              </svg>
            </div>
          </section>
          <div class="editor-bottom-bar">
            <span><span class="green-dot"></span>自動保存オン</span>
            <span>{{ canvasStrokes.length }} 筆跡</span>
            <span v-if="drawModeActive" class="draw-mode-status">D フリードロー中 · D / Escで終了</span>
            <span class="bottom-spacer"></span>
            <button type="button" aria-label="ズームアウト" @click="setZoom(zoomFactor - 0.1)">−</button>
            <span class="zoom-label">{{ Math.round(zoomFactor * 100) }}%</span>
            <button type="button" aria-label="ズームイン" @click="setZoom(zoomFactor + 0.1)">＋</button>
            <button type="button" :class="{ selected: zoomLocked }" :aria-pressed="zoomLocked" :title="zoomLocked ? 'ズーム固定を解除' : 'ズームを固定'" @click="zoomLocked = !zoomLocked">{{ zoomLocked ? '固定中' : '固定' }}</button>
          </div>
      </section>
    </div>

    <aside v-if="memoChatOpen && !preview" class="memo-chat-panel" aria-label="下書きAIチャット">
      <header class="memo-chat-header">
        <div><span class="memo-chat-icon"><Sparkles :size="15" /></span><div><strong>下書きAI</strong><small>編集中の本文を読んで、内容や構成を一緒に考えます</small></div></div>
        <button type="button" aria-label="下書きAIチャットを閉じる" @click="memoChatOpen = false"><X :size="17" /></button>
      </header>
      <div class="memo-chat-messages" aria-live="polite">
        <div v-if="!memoChatMessages.length" class="memo-chat-welcome">
          <strong>記事の下書きについて相談できます</strong>
          <p>要点の整理、構成の見直し、説明の補足などを手伝います。</p>
        </div>
        <article v-for="(message, index) in memoChatMessages" :key="`${index}-${message.role}`" class="memo-chat-message" :class="`message-${message.role}`">
          <span>{{ message.role === 'user' ? 'あなた' : '下書きAI' }}</span>
          <p>{{ message.content }}</p>
          <button v-if="message.role === 'assistant'" type="button" class="memo-chat-add" @click="addMemoChatAnswer(message.content)"><Plus :size="13" />下書きに追加して編集</button>
        </article>
        <div v-if="memoChatBusy" class="memo-chat-thinking" role="status"><Sparkles :size="14" />下書きを読んで考えています…</div>
      </div>
      <p v-if="memoChatError" class="memo-chat-error" role="alert">{{ memoChatError }}</p>
      <form class="memo-chat-compose" @submit.prevent="sendMemoChatMessage">
        <textarea v-model="memoChatInput" rows="2" maxlength="1000" placeholder="下書きについて質問する…" aria-label="下書きAIへの質問" :disabled="memoChatBusy" @keydown.enter.exact.prevent="sendMemoChatMessage"></textarea>
        <button type="submit" aria-label="送信" :disabled="memoChatBusy || !memoChatInput.trim()"><Send :size="16" /></button>
      </form>
      <small class="memo-chat-hint">回答は「下書きに追加」からシート上で編集できます</small>
    </aside>

    <div v-if="preview" class="preview-overlay">
      <header class="preview-header"><button class="back-link" @click="preview = false"><X :size="17" />編集に戻る</button><span>プレビュー <small>読者にはこのように表示されます</small></span><button class="button button-publish" @click="publishArticle">公開する <ArrowRight :size="15" /></button></header>
      <article class="reader preview-reader">
        <div class="paper-sheet-frame preview-sheet-frame" :style="paperFrameStyle">
        <div ref="paperSheet" class="paper-sheet preview-sheet">
          <div class="paper-meta"><span class="paper-category">{{ category }}</span><span>·</span><span>約{{ Math.max(1, Math.ceil(getCanvasText().length / 400)) }}分で読めます</span></div>
          <h1 class="paper-title">{{ getCanvasTitle() }}</h1>
          <div v-if="getCanvasSummary()" class="paper-summary">{{ getCanvasSummary() }}</div>
          <div class="paper-author"><span class="avatar avatar-tiny">M</span><span>あなた</span><span class="paper-date">プレビュー</span></div>
          <div class="paper-rule"></div>
          <div v-if="cover" class="reader-cover"><img :src="cover" alt="" /></div>
          <div ref="previewCanvasAnchor" aria-hidden="true"></div>
          <div class="preview-canvas" :style="previewCanvasStyle">
            <CanvasInk :strokes="canvasStrokes" :height="paperSheetHeight" />
            <div v-for="(item, index) in canvasItems" :key="item.id" class="reader-canvas-item" :class="[`canvas-item-${item.type}`, `canvas-shape-${item.shape ?? 'rectangle'}`]" :style="{ left: `${item.x}px`, top: `${item.y}px`, width: `${item.w}px`, height: `${item.h}px`, zIndex: item.zIndex ?? index + 1, color: item.textColor || '#3a3430', fontSize: `${item.fontSize ?? 14}px` }">
              <div v-if="item.type === 'text' || item.type === 'quote' || item.type === 'table'" :class="item.type === 'table' ? 'canvas-item-editor canvas-rich-text' : 'canvas-item-editor canvas-rich-text reader-canvas-markdown canvas-markdown-preview'" :style="{ color: item.textColor || '#3a3430', fontSize: `${item.fontSize ?? 14}px` }" v-html="canvasTextHtml(item)"></div>
              <pre v-else-if="item.type === 'code'">{{ item.content }}</pre>
              <img v-else-if="item.type === 'image' && item.content" class="canvas-image-preview" :src="item.content" :alt="item.alt || ''" />
              <div v-else-if="item.type === 'image'" class="reader-canvas-placeholder">{{ item.content || '画像' }}</div>
              <div v-else-if="item.type === 'video'" class="canvas-video-frame">
                <video v-if="getVideoSource(item.content)?.kind === 'video'" :src="getVideoSource(item.content).src" controls preload="metadata"></video>
                <iframe v-else-if="getVideoSource(item.content)?.kind === 'embed'" :src="getVideoSource(item.content).src" title="埋め込み動画" loading="lazy" allow="fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation" allowfullscreen></iframe>
              </div>
              <svg v-else-if="item.type === 'shape'" class="canvas-shape" :style="{ stroke: item.color || '#b96c50', fill: item.fillColor || 'rgba(198,111,81,.08)', strokeWidth: item.strokeWidth ?? 2 }" viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden="true">
                <rect v-if="item.shape === 'rectangle'" x="12" y="12" width="136" height="76" :rx="item.cornerRadius ?? 8" />
                <ellipse v-else-if="item.shape === 'ellipse'" cx="80" cy="50" rx="66" ry="36" />
                <polygon v-else-if="item.shape === 'triangle'" points="80,10 148,88 12,88" />
                <line v-else-if="item.shape === 'line'" x1="12" y1="50" x2="148" y2="50" />
                <g v-else><line x1="12" y1="50" x2="138" y2="50" /><polyline points="116,28 140,50 116,72" /></g>
              </svg>
              <svg v-else-if="item.type === 'drawing'" class="reader-canvas-drawing" viewBox="0 0 240 120" preserveAspectRatio="none" aria-label="手書き">
                <polyline v-for="(stroke, index) in item.strokes ?? []" :key="index" :points="stroke.map((point) => `${point.x},${point.y}`).join(' ')" :style="{ stroke: item.color || '#7f6658', strokeWidth: item.strokeWidth ?? 3 }" />
              </svg>
              <div v-else-if="item.type === 'quiz' && getQuizQuestion(item)" class="reader-canvas-quiz">
                <span>クイズ · {{ getQuizQuestion(item).type === 'text' ? '短答式' : '選択肢式' }}</span>
                <p>{{ getQuizQuestion(item).prompt || '問題文' }}</p>
                <div v-if="getQuizQuestion(item).type !== 'text'" class="quiz-options">
                  <button
                    v-for="(option, index) in getQuizQuestion(item).options"
                    :key="index"
                    :class="{ selected: getPreviewQuizResponse(getQuizQuestion(item)).selectedIndex === index, correct: getPreviewQuizResponse(getQuizQuestion(item)).submitted && index === getQuizQuestion(item).answerIndex, wrong: getPreviewQuizResponse(getQuizQuestion(item)).submitted && getPreviewQuizResponse(getQuizQuestion(item)).selectedIndex === index && index !== getQuizQuestion(item).answerIndex }"
                    :disabled="getPreviewQuizResponse(getQuizQuestion(item)).submitted"
                    @click="getPreviewQuizResponse(getQuizQuestion(item)).selectedIndex = index"
                  >{{ option || `選択肢 ${index + 1}` }}</button>
                </div>
                <input v-else v-model="getPreviewQuizResponse(getQuizQuestion(item)).text" class="quiz-answer-input" placeholder="回答を入力してください" :disabled="getPreviewQuizResponse(getQuizQuestion(item)).submitted" />
                <button class="button button-primary quiz-submit" :disabled="getPreviewQuizResponse(getQuizQuestion(item)).submitted || (getQuizQuestion(item).type === 'text' ? !getPreviewQuizResponse(getQuizQuestion(item)).text.trim() : getPreviewQuizResponse(getQuizQuestion(item)).selectedIndex === null)" @click="submitPreviewQuiz(getQuizQuestion(item))">
                  {{ getPreviewQuizResponse(getQuizQuestion(item)).submitted ? '提出済み' : '提出' }}
                </button>
                <div v-if="getPreviewQuizResponse(getQuizQuestion(item)).submitted" class="quiz-feedback">
                  <strong>{{ isPreviewQuizCorrect(getQuizQuestion(item)) ? '正解です！' : '不正解です。' }}</strong>
                  <span>答え：{{ getQuizQuestion(item).type === 'text' ? getQuizQuestion(item).answerText : getQuizQuestion(item).options[getQuizQuestion(item).answerIndex] }}</span>
                  <span>{{ getQuizQuestion(item).explanation }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
        <div class="reader-end"><span>✳</span><p>最後まで読んでいただき、ありがとうございます。</p></div>
      </article>
    </div>

    <div v-if="videoDialogOpen" class="suggestion-modal-backdrop" role="dialog" aria-modal="true" aria-label="動画を追加" @click.self="videoDialogOpen = false">
      <form class="suggestion-modal media-insert-modal" @submit.prevent="insertVideo">
        <button type="button" class="modal-close" aria-label="閉じる" @click="videoDialogOpen = false"><X :size="18" /></button>
        <div class="eyebrow"><span class="eyebrow-line"></span>動画を追加</div>
        <h2>動画URL</h2>
        <p>YouTube、Vimeo、HTTPSの動画ファイルURLを指定できます。</p>
        <input v-model="videoUrlInput" type="url" required autofocus placeholder="https://youtu.be/..." aria-label="動画URL" />
        <p v-if="videoError" class="suggestion-error" role="alert">{{ videoError }}</p>
        <div class="suggestion-actions">
          <button type="button" class="button" @click="videoDialogOpen = false">キャンセル</button>
          <button type="submit" class="button button-primary">キャンバスに追加</button>
        </div>
      </form>
    </div>

    <div v-if="selectionAiDialogOpen" class="suggestion-modal-backdrop" role="dialog" aria-modal="true" aria-label="選択範囲をAIで編集" @click.self="selectionAiDialogOpen = false">
      <div class="suggestion-modal selection-ai-modal">
        <button type="button" class="modal-close" aria-label="閉じる" @click="selectionAiDialogOpen = false"><X :size="18" /></button>
        <div class="eyebrow"><span class="eyebrow-line"></span>選択範囲だけをAIで処理</div>
        <h2>文章を整形・提案</h2>
        <p>キャンバスで選択したテキストだけを送信します。結果を確認してから適用できます。</p>
        <label class="selection-ai-label">処理
          <select v-model="selectionAiMode" :disabled="selectionAiBusy">
            <option value="polish">文章を整える</option>
            <option value="suggest">改善案を提案する</option>
          </select>
        </label>
        <label class="selection-ai-label">追加指示（任意・文体や対象読者など）
          <textarea v-model="selectionAiInstruction" rows="2" maxlength="1000" :disabled="selectionAiBusy" placeholder="例：初心者向けに、やさしい口調で"></textarea>
        </label>
        <div class="selection-ai-source"><b>送信する選択範囲</b><p>{{ selectionAiText }}</p></div>
        <p v-if="selectionAiError" class="suggestion-error" role="alert">{{ selectionAiError }}</p>
        <button type="button" class="button button-primary selection-ai-generate" :disabled="selectionAiBusy" @click="generateSelectionAi">
          <Sparkles :size="14" />{{ selectionAiBusy ? '生成中…' : selectionAiMode === 'polish' ? '選択範囲を整形' : '選択範囲の提案を作成' }}
        </button>
        <label v-if="selectionAiResult" class="selection-ai-label">AIの結果（編集してから適用できます）
          <textarea v-model="selectionAiResult" rows="8"></textarea>
        </label>
        <div v-if="selectionAiResult" class="suggestion-actions">
          <button type="button" class="button" @click="selectionAiDialogOpen = false">適用せず閉じる</button>
          <button type="button" class="button button-primary" @click="applySelectionAi">
            {{ selectionAiMode === 'polish' && selectionAiSourceIds.length === 1 ? '選択内容を置き換える' : '結果を新しいテキストとして追加' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="draftTransformOpen" class="suggestion-modal-backdrop" role="dialog" aria-modal="true" aria-label="下書きを文体変換" @click.self="draftTransformOpen = false">
      <div class="suggestion-modal selection-ai-modal draft-transform-modal">
        <button type="button" class="modal-close" aria-label="閉じる" :disabled="draftTransformBusy" @click="draftTransformOpen = false"><X :size="18" /></button>
        <div class="eyebrow"><span class="eyebrow-line"></span>下書きをAIで文体変換</div>
        <h2>記事の読み方を変える</h2>
        <p>タイトル・概要・本文をもとに変換します。元の下書きは残し、適用すると変換後の文章を新しいテキストブロックとして追加します。</p>
        <label class="selection-ai-label">変換スタイル
          <select v-model="draftTransformStyle" :disabled="draftTransformBusy">
            <option v-for="style in articleStyles" :key="style.id" :value="style.id">{{ style.label }}</option>
          </select>
        </label>
        <p v-if="draftTransformError" class="suggestion-error" role="alert">{{ draftTransformError }}</p>
        <button type="button" class="button button-primary selection-ai-generate" :disabled="draftTransformBusy" @click="generateDraftTransformation">
          <Sparkles :size="14" />{{ draftTransformBusy ? '変換しています…' : '下書きを変換' }}
        </button>
        <label v-if="draftTransformText" class="selection-ai-label">変換結果（編集してから追加できます）
          <textarea v-model="draftTransformText" rows="10"></textarea>
        </label>
        <div v-if="draftTransformText" class="suggestion-actions">
          <button type="button" class="button" @click="draftTransformOpen = false">追加せず閉じる</button>
          <button type="button" class="button button-primary" @click="addDraftTransformation">記事に追加する</button>
        </div>
      </div>
    </div>

    <div v-if="suggestionBusy || suggestion || suggestionError" class="suggestion-modal-backdrop" role="dialog" aria-modal="true" aria-label="AI図解提案">
      <div class="suggestion-modal">
        <button class="modal-close" aria-label="提案を閉じる" @click="cancelSuggestion"><X :size="18" /></button>
        <div v-if="suggestionBusy" class="suggestion-loading">
          <Sparkles :size="22" />
          <strong>メモの構造を分析しています…</strong>
          <button type="button" class="button" @click="cancelSuggestion">キャンセル</button>
        </div>
        <template v-else>
          <div v-if="suggestionError" class="suggestion-error" role="alert">{{ suggestionError }}</div>
          <template v-if="suggestion">
            <div class="eyebrow"><span class="eyebrow-line"></span>図解提案</div>
            <h2>{{ suggestion.diagramType === 'causal' ? '因果関係図' : suggestion.diagramType === 'tree' ? 'ツリー図' : suggestion.diagramType === 'flowchart' ? 'フローチャート' : 'グループ化された図解' }}</h2>
            <div class="suggestion-grid">
              <section>
                <b>理解した内容</b>
                <p>{{ suggestion.summary }}</p>
                <b>推測した意図</b>
                <p>{{ suggestion.inferredIntent }}</p>
              </section>
              <section>
                <b>変更理由</b>
                <p>{{ suggestion.reason }}</p>
                <b>分かりやすくなる点</b>
                <ul><li v-for="benefit in suggestion.benefits" :key="benefit">{{ benefit }}</li></ul>
              </section>
            </div>
            <div v-if="suggestion.uncertainties?.length" class="suggestion-uncertain">
              <b>不確実な解釈</b>
              <p v-for="uncertainty in suggestion.uncertainties" :key="uncertainty">{{ uncertainty }}</p>
            </div>
            <div class="suggestion-preview" aria-label="変更後のプレビュー">
              <span>変更後のプレビュー</span>
              <div v-for="(operation, index) in suggestion.operations" :key="index" class="suggestion-preview-node">
                {{ operation.type === 'addShape' ? (operation.label || operation.shapeType || '図形') : operation.type === 'moveShape' ? '位置を調整' : operation.type === 'removeShape' ? '不要な配置を整理' : '接続を整理' }}
              </div>
            </div>
            <div class="suggestion-actions">
              <button type="button" class="button" @click="cancelSuggestion">現在のメモを維持</button>
              <button type="button" class="button button-primary" :disabled="suggestion.sourceRevision !== String(canvasRevision)" @click="applySuggestion">提案を適用</button>
            </div>
          </template>
          <template v-else-if="!suggestionError">
            <p>提案がありません。</p>
          </template>
        </template>
      </div>
    </div>

    <div v-if="publishedUrl" class="publish-modal-backdrop" @click.self="publishedUrl = ''">
      <div class="publish-modal"><button class="modal-close" aria-label="閉じる" @click="publishedUrl = ''"><X :size="18" /></button><div class="published-check"><Check :size="24" /></div><div class="eyebrow"><span class="eyebrow-line"></span> IT'S OUT THERE</div><h2>記事を公開しました！</h2><p>あなたの知識が、誰かの「わかった！」になりますように。</p><div class="published-url">{{ publishedUrl }}</div><button class="button button-primary modal-copy" @click="copyPublishedUrl">URLをコピー <ArrowRight :size="15" /></button><RouterLink :to="`/articles/${slugify(getCanvasTitle())}`" class="text-link">公開記事を見る</RouterLink></div>
    </div>
  </div>
</template>
