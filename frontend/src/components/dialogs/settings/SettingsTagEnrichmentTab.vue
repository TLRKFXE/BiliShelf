<script setup lang="ts">
import { ref, watch } from "vue";
import { Timer } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TagEnrichmentSettings } from "@/lib/api";

const props = defineProps<{
  open: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  loading: boolean;
  settings: TagEnrichmentSettings | null;
}>();

const emit = defineEmits<{
  save: [payload: { batchSize: number; intervalSeconds: number }];
}>();

const localTagBatchSize = ref(String(props.settings?.batchSize ?? 5));
const localTagIntervalSeconds = ref(
  String(props.settings?.intervalSeconds ?? 20),
);

function normalizeBoundedInteger(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const parsed = Number.parseInt(String(value ?? "").trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

function handleSave() {
  if (props.loading) return;
  const settings = props.settings;
  const batchSize = normalizeBoundedInteger(
    localTagBatchSize.value,
    settings?.batchSize ?? 5,
    settings?.batchSizeMin ?? 1,
    settings?.batchSizeMax ?? 10,
  );
  const intervalSeconds = normalizeBoundedInteger(
    localTagIntervalSeconds.value,
    settings?.intervalSeconds ?? 20,
    settings?.intervalSecondsMin ?? 20,
    settings?.intervalSecondsMax ?? 300,
  );
  localTagBatchSize.value = String(batchSize);
  localTagIntervalSeconds.value = String(intervalSeconds);
  emit("save", { batchSize, intervalSeconds });
}

watch(
  () => [props.open, props.settings] as const,
  ([open, settings]) => {
    if (!open || !settings) return;
    localTagBatchSize.value = String(settings.batchSize);
    localTagIntervalSeconds.value = String(settings.intervalSeconds);
  },
  { immediate: true },
);
</script>

<template>
  <section class="panel-surface space-y-4 rounded-lg border p-4">
    <div class="flex items-start gap-3">
      <span
        class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground"
      >
        <Timer class="h-4 w-4" />
      </span>
      <div>
        <p class="text-sm font-medium">
          {{ t("settings.tagEnrichmentTitle") }}
        </p>
        <p class="mt-1 text-xs leading-5 text-muted-foreground">
          {{ t("settings.tagEnrichmentDescription") }}
        </p>
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <label class="space-y-1.5">
        <span class="text-xs text-muted-foreground">{{
          t("settings.tagBatchSize")
        }}</span>
        <Input
          v-model="localTagBatchSize"
          type="number"
          inputmode="numeric"
          :min="settings?.batchSizeMin ?? 1"
          :max="settings?.batchSizeMax ?? 10"
          step="1"
          class="tabular-nums"
          :disabled="loading"
        />
      </label>
      <label class="space-y-1.5">
        <span class="text-xs text-muted-foreground">{{
          t("settings.tagInterval")
        }}</span>
        <div class="flex items-center gap-2">
          <Input
            v-model="localTagIntervalSeconds"
            type="number"
            inputmode="numeric"
            :min="settings?.intervalSecondsMin ?? 20"
            :max="settings?.intervalSecondsMax ?? 300"
            step="1"
            class="tabular-nums"
            :disabled="loading"
          />
          <span class="shrink-0 text-sm text-muted-foreground">s</span>
        </div>
      </label>
    </div>

    <p class="text-[11px] leading-5 text-muted-foreground">
      {{
        t("settings.tagEnrichmentLimits", {
          batchMin: settings?.batchSizeMin ?? 1,
          batchMax: settings?.batchSizeMax ?? 10,
          intervalMin: settings?.intervalSecondsMin ?? 20,
          intervalMax: settings?.intervalSecondsMax ?? 300,
        })
      }}
    </p>
    <div class="flex justify-end border-t pt-4">
      <Button :disabled="loading" @click="handleSave">
        {{ t("settings.saveTagEnrichment") }}
      </Button>
    </div>
  </section>
</template>
