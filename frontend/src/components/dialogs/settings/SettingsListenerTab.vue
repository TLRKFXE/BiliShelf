<script setup lang="ts">
import { ref, watch } from "vue";
import { RefreshCcw } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { BidirectionalSyncSettings } from "@/lib/api";

const props = defineProps<{
  open: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  loading: boolean;
  settings: BidirectionalSyncSettings | null;
}>();

const emit = defineEmits<{
  reload: [];
  save: [
    payload: {
      biliToLocalEnabled: boolean;
      biliDeleteToLocalEnabled: boolean;
    },
  ];
}>();

const localBiliToLocalEnabled = ref(false);
const localBiliDeleteToLocalEnabled = ref(true);

watch(
  () => [props.open, props.settings] as const,
  () => {
    localBiliToLocalEnabled.value = Boolean(props.settings?.biliToLocalEnabled);
    localBiliDeleteToLocalEnabled.value =
      props.settings?.biliDeleteToLocalEnabled !== false;
  },
  { immediate: true },
);

function handleSave() {
  if (props.loading) return;
  emit("save", {
    biliToLocalEnabled: localBiliToLocalEnabled.value,
    biliDeleteToLocalEnabled: localBiliDeleteToLocalEnabled.value,
  });
}
</script>

<template>
  <label class="panel-surface flex items-start gap-3 rounded-lg border p-4">
    <Checkbox
      :model-value="localBiliToLocalEnabled"
      :disabled="loading"
      class="mt-0.5"
      @update:model-value="localBiliToLocalEnabled = $event === true"
    />
    <div class="min-w-0">
      <p class="text-sm font-medium">
        {{ t("sync.settings.biliToLocalTitle") }}
      </p>
      <p class="mt-1 text-xs leading-5 text-muted-foreground">
        {{ t("sync.settings.biliToLocalDesc") }}
      </p>
    </div>
  </label>
  <label class="panel-surface flex items-start gap-3 rounded-lg border p-4">
    <Checkbox
      :model-value="localBiliDeleteToLocalEnabled"
      :disabled="loading"
      class="mt-0.5"
      @update:model-value="localBiliDeleteToLocalEnabled = $event === true"
    />
    <div class="min-w-0">
      <p class="text-sm font-medium">
        {{ t("sync.settings.biliDeleteToLocalTitle") }}
      </p>
      <p class="mt-1 text-xs leading-5 text-muted-foreground">
        {{ t("sync.settings.biliDeleteToLocalDesc") }}
      </p>
    </div>
  </label>
  <div class="flex flex-wrap justify-end gap-2 border-t pt-4">
    <Button
      variant="outline"
      :disabled="loading"
      @click="emit('reload')"
    >
      <RefreshCcw class="h-3.5 w-3.5" />
      {{ t("sync.settings.reload") }}
    </Button>
    <Button :disabled="loading" @click="handleSave">{{
      t("settings.saveListener")
    }}</Button>
  </div>
</template>
