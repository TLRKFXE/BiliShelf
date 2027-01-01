<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  CheckCircle2,
  CircleStop,
  CloudUpload,
  RefreshCcw,
  TriangleAlert,
} from "lucide-vue-next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogScrollContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  fetchPushToBilibiliStatus,
  previewPushToBilibili,
  startPushToBilibili,
  stopPushToBilibili,
  type PushPreviewResult,
  type PushToBiliStatus,
} from "@/lib/api/push-to-bili";

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  completed: [];
}>();

const loadingPreview = ref(false);
const starting = ref(false);
const stopping = ref(false);
const isPublic = ref(false);
const includeReview = ref(false);
const preview = ref<PushPreviewResult | null>(null);
const previewError = ref("");
const status = ref<PushToBiliStatus | null>(null);
let pollTimer: number | null = null;

const isRunning = computed(() => status.value?.phase === "running");
const progressPercent = computed(() => {
  const s = status.value;
  if (!s || s.totalBatches <= 0) return 0;
  return Math.min(100, Math.round((s.doneBatches / s.totalBatches) * 100));
});
const estimatedMinutes = computed(() => {
  if (!preview.value) return "0.0";
  return (preview.value.estimatedSeconds / 60).toFixed(1);
});

function stopPolling() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPolling() {
  stopPolling();
  pollTimer = window.setInterval(() => {
    void refreshStatus();
  }, 1500);
}

async function refreshStatus() {
  try {
    const next = await fetchPushToBilibiliStatus();
    const wasRunning = status.value?.phase === "running";
    status.value = next;
    if (next.phase === "running") {
      if (pollTimer === null) startPolling();
    } else {
      stopPolling();
      if (wasRunning && next.phase === "completed") {
        emit("completed");
      }
    }
  } catch {
    // keep current UI state on transient poll error
  }
}

async function loadPreview() {
  loadingPreview.value = true;
  previewError.value = "";
  try {
    preview.value = await previewPushToBilibili({
      includeReview: includeReview.value,
    });
  } catch (error) {
    previewError.value = error instanceof Error ? error.message : String(error);
  } finally {
    loadingPreview.value = false;
  }
}

async function handleStart() {
  if (starting.value || isRunning.value) return;
  starting.value = true;
  previewError.value = "";
  try {
    status.value = await startPushToBilibili({
      isPublic: isPublic.value,
      includeReview: includeReview.value,
    });
    if (status.value.phase === "running") {
      startPolling();
    } else if (status.value.phase === "completed") {
      emit("completed");
    }
  } catch (error) {
    previewError.value = error instanceof Error ? error.message : String(error);
  } finally {
    starting.value = false;
  }
}

async function handleStop() {
  if (stopping.value) return;
  stopping.value = true;
  try {
    status.value = await stopPushToBilibili();
  } finally {
    stopping.value = false;
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      void refreshStatus();
      void loadPreview();
    } else {
      stopPolling();
    }
  },
);

watch(includeReview, () => {
  if (props.open && !isRunning.value) {
    void loadPreview();
  }
});

onBeforeUnmount(() => {
  stopPolling();
});
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogScrollContent class="max-w-2xl">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <CloudUpload class="h-5 w-5" />
          推送分类到 B 站线上收藏夹
        </DialogTitle>
      </DialogHeader>

      <div class="space-y-4">
        <p class="text-xs leading-5 text-muted-foreground">
          将本地 BiliShelf 中的新文件夹与分类结果安全同步到你的 B 站账号（每批 10 条、间隔 3–5 秒防风控，遇 412/-352 自动停止）。
        </p>

        <div class="grid gap-2.5 sm:grid-cols-2">
          <label class="panel-surface flex items-start gap-2.5 rounded-lg border p-3">
            <Checkbox
              :model-value="!isPublic"
              :disabled="isRunning"
              class="mt-0.5"
              @update:model-value="isPublic = $event !== true"
            />
            <div class="min-w-0">
              <p class="text-xs font-medium">新建文件夹设为私密（推荐）</p>
              <p class="mt-0.5 text-[11px] text-muted-foreground">
                勾选后仅自己可见，取消勾选则为公开收藏夹。
              </p>
            </div>
          </label>
          <label class="panel-surface flex items-start gap-2.5 rounded-lg border p-3">
            <Checkbox
              :model-value="includeReview"
              :disabled="isRunning"
              class="mt-0.5"
              @update:model-value="includeReview = $event === true"
            />
            <div class="min-w-0">
              <p class="text-xs font-medium">包含「待确认」文件夹</p>
              <p class="mt-0.5 text-[11px] text-muted-foreground">
                默认跳过「待确认」，保留在原收藏夹中。
              </p>
            </div>
          </label>
        </div>

        <div
          v-if="previewError"
          class="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400"
        >
          <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" />
          <span>{{ previewError }}</span>
        </div>

        <!-- Live Execution Status -->
        <div
          v-if="status && status.phase !== 'idle'"
          class="panel-surface space-y-2.5 rounded-lg border p-3.5"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-sm font-medium">
              <CheckCircle2
                v-if="status.phase === 'completed'"
                class="h-4 w-4 text-emerald-500"
              />
              <span v-if="status.phase === 'running'">
                正在推送：{{ status.currentFolderName || "准备中..." }}
              </span>
              <span v-else-if="status.phase === 'completed'">
                推送完成！共搬运 {{ status.movedVideos }} 条视频
              </span>
              <span v-else-if="status.phase === 'stopped'">
                已手动停止（已完成 {{ status.movedVideos }}/{{ status.totalVideos }} 条）
              </span>
              <span v-else>
                推送中断（已完成 {{ status.movedVideos }}/{{ status.totalVideos }} 条）
              </span>
            </div>
            <Badge variant="secondary">
              {{ status.doneBatches }}/{{ status.totalBatches }} 批 · {{ progressPercent }}%
            </Badge>
          </div>
          <Progress :model-value="progressPercent" />
          <div class="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>新建夹：{{ status.createdFolders }}/{{ status.totalFoldersToCreate }}</span>
            <span>已搬运：{{ status.movedVideos }}/{{ status.totalVideos }}</span>
            <span v-if="status.failedBatches > 0" class="text-amber-500">
              失败批次：{{ status.failedBatches }}
            </span>
          </div>
          <p
            v-if="status.lastError"
            class="text-xs text-amber-600 dark:text-amber-400"
          >
            {{ status.lastError }}
          </p>
        </div>

        <!-- Dry-Run Preview Summary -->
        <div v-if="preview" class="space-y-3">
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div class="panel-surface rounded-lg border p-2.5">
              <p class="text-[11px] text-muted-foreground">待搬运视频</p>
              <p class="mt-0.5 text-base font-bold tabular-nums">{{ preview.totalMoves }}</p>
            </div>
            <div class="panel-surface rounded-lg border p-2.5">
              <p class="text-[11px] text-muted-foreground">新建线上夹</p>
              <p class="mt-0.5 text-base font-bold tabular-nums">{{ preview.totalFoldersToCreate }}</p>
            </div>
            <div class="panel-surface rounded-lg border p-2.5">
              <p class="text-[11px] text-muted-foreground">复用已有夹</p>
              <p class="mt-0.5 text-base font-bold tabular-nums">{{ preview.totalFoldersToReuse }}</p>
            </div>
            <div class="panel-surface rounded-lg border p-2.5">
              <p class="text-[11px] text-muted-foreground">预计耗时</p>
              <p class="mt-0.5 text-base font-bold tabular-nums">~{{ estimatedMinutes }} 分钟</p>
            </div>
          </div>

          <div
            v-if="preview.folders.length > 0"
            class="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border p-2.5"
          >
            <div
              v-for="item in preview.folders"
              :key="item.folderId"
              class="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted/40"
            >
              <div class="flex min-w-0 items-center gap-2">
                <Badge :variant="item.action === 'create' ? 'default' : 'secondary'" class="text-[10px]">
                  {{ item.action === "create" ? "新建" : "复用" }}
                </Badge>
                <span class="truncate font-medium">{{ item.name }}</span>
              </div>
              <span class="shrink-0 tabular-nums text-muted-foreground">
                {{ item.videoCount }} 条
              </span>
            </div>
          </div>
          <p v-else class="text-center text-xs text-muted-foreground py-4">
            当前没有需要推送的新分类视频（可能已经全部同步到 B 站线上）。
          </p>
        </div>
      </div>

      <DialogFooter class="flex flex-wrap justify-between gap-2 border-t pt-4">
        <Button
          variant="outline"
          :disabled="loadingPreview || isRunning"
          @click="loadPreview"
        >
          <RefreshCcw class="h-3.5 w-3.5" />
          刷新预览
        </Button>
        <div class="flex flex-wrap gap-2">
          <Button
            v-if="isRunning"
            variant="destructive"
            :disabled="stopping"
            @click="handleStop"
          >
            <CircleStop class="h-3.5 w-3.5" />
            停止推送
          </Button>
          <Button
            v-else
            :disabled="loadingPreview || starting || !preview || preview.totalMoves === 0"
            @click="handleStart"
          >
            <CloudUpload class="h-3.5 w-3.5" />
            开始推送到 B 站
          </Button>
          <Button variant="outline" @click="emit('update:open', false)">
            关闭
          </Button>
        </div>
      </DialogFooter>
    </DialogScrollContent>
  </Dialog>
</template>
