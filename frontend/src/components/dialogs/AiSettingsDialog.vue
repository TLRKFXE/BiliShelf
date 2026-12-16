<script setup lang="ts">
import { ref, watch } from "vue";
import {
  Bot,
  Info,
  Languages,
  LayoutGrid,
  Moon,
  RadioTower,
  Settings,
  Tags,
} from "lucide-vue-next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  BidirectionalSyncSettings,
  ExtensionUpdateStatus,
  TagEnrichmentSettings,
} from "@/lib/api";
import type { AiSettings } from "@/types";
import type { Locale } from "@/stores/app-ui";
import SettingsAboutTab from "./settings/SettingsAboutTab.vue";
import SettingsAiTab from "./settings/SettingsAiTab.vue";
import SettingsAppearanceTabs from "./settings/SettingsAppearanceTabs.vue";
import SettingsListenerTab from "./settings/SettingsListenerTab.vue";
import SettingsTagEnrichmentTab from "./settings/SettingsTagEnrichmentTab.vue";

type SettingsSection =
  | "ai"
  | "listener"
  | "tags"
  | "language"
  | "theme"
  | "cards"
  | "about";

const props = defineProps<{
  open: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  loading: boolean;
  settings: AiSettings | null;
  section?: SettingsSection;
  listenerLoading: boolean;
  listenerSettings: BidirectionalSyncSettings | null;
  tagEnrichmentLoading: boolean;
  tagEnrichmentSettings: TagEnrichmentSettings | null;
  showAi: boolean;
  showListener: boolean;
  showTagEnrichment: boolean;
  locale: Locale;
  isDark: boolean;
  videoCardWidth: number;
  commentCardWidth: number;
  articleCardWidth: number;
  updateStatus: ExtensionUpdateStatus | null;
  updateLoading: boolean;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  save: [
    payload: {
      provider: AiSettings["provider"];
      customProviderName?: string;
      baseUrl: string;
      apiKey?: string;
      model: string;
      enabled: boolean;
    },
  ];
  reload: [];
  test: [
    payload: {
      provider: AiSettings["provider"];
      customProviderName?: string;
      baseUrl: string;
      apiKey?: string;
      model: string;
      enabled: boolean;
    },
  ];
  "update:section": [value: SettingsSection];
  saveListener: [
    payload: {
      biliToLocalEnabled: boolean;
      biliDeleteToLocalEnabled: boolean;
    },
  ];
  reloadListener: [];
  saveTagEnrichment: [payload: { batchSize: number; intervalSeconds: number }];
  setLocale: [value: Locale];
  setTheme: [value: "light" | "dark"];
  setVideoCardWidth: [value: number];
  setCommentCardWidth: [value: number];
  setArticleCardWidth: [value: number];
  checkUpdate: [];
  dismissUpdate: [];
  clearDismissUpdate: [];
  setAutoCheckUpdate: [value: boolean];
}>();

const activeSection = ref<SettingsSection>(props.section ?? "ai");

function updateSection(value: string | number) {
  const next = String(value) as SettingsSection;
  activeSection.value = next;
  emit("update:section", next);
}

watch(
  () => [props.open, props.section] as const,
  ([open, section]) => {
    if (!open) return;
    activeSection.value = section ?? (props.showAi ? "ai" : "listener");
  },
  { immediate: true },
);
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="top-[6dvh] max-h-[88dvh] max-w-4xl translate-y-0 overflow-y-auto"
    >
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <span
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary"
          >
            <Settings class="h-4.5 w-4.5" />
          </span>
          {{ t("settings.title") }}
        </DialogTitle>
      </DialogHeader>

      <Tabs :model-value="activeSection" @update:model-value="updateSection">
        <TabsList
          class="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-7"
        >
          <TabsTrigger v-if="showAi" value="ai" class="gap-1.5 py-2.5">
            <Bot class="h-3.5 w-3.5" />
            {{ t("settings.ai") }}
          </TabsTrigger>
          <TabsTrigger
            v-if="showListener"
            value="listener"
            class="gap-1.5 py-2.5"
          >
            <RadioTower class="h-3.5 w-3.5" />
            {{ t("settings.listener") }}
          </TabsTrigger>
          <TabsTrigger
            v-if="showTagEnrichment"
            value="tags"
            class="gap-1.5 py-2.5"
          >
            <Tags class="h-3.5 w-3.5" />
            {{ t("settings.tagEnrichment") }}
          </TabsTrigger>
          <TabsTrigger value="language" class="gap-1.5 py-2.5">
            <Languages class="h-3.5 w-3.5" />
            {{ t("settings.language") }}
          </TabsTrigger>
          <TabsTrigger value="theme" class="gap-1.5 py-2.5">
            <Moon class="h-3.5 w-3.5" />
            {{ t("settings.theme") }}
          </TabsTrigger>
          <TabsTrigger value="cards" class="gap-1.5 py-2.5">
            <LayoutGrid class="h-3.5 w-3.5" />
            {{ t("settings.cardSize") }}
          </TabsTrigger>
          <TabsTrigger value="about" class="relative gap-1.5 py-2.5">
            <Info class="h-3.5 w-3.5" />
            {{ t("settings.about") }}
            <span
              v-if="updateStatus?.hasActionableUpdate"
              class="h-2 w-2 rounded-full bg-amber-500"
              aria-hidden="true"
            />
          </TabsTrigger>
        </TabsList>

        <TabsContent v-if="showAi" value="ai" class="mt-4 space-y-4">
          <SettingsAiTab
            :open="open"
            :t="t"
            :loading="loading"
            :settings="settings"
            @reload="emit('reload')"
            @test="emit('test', $event)"
            @save="emit('save', $event)"
          />
        </TabsContent>

        <TabsContent v-if="showListener" value="listener" class="mt-4 space-y-4">
          <SettingsListenerTab
            :open="open"
            :t="t"
            :loading="listenerLoading"
            :settings="listenerSettings"
            @reload="emit('reloadListener')"
            @save="emit('saveListener', $event)"
          />
        </TabsContent>

        <TabsContent v-if="showTagEnrichment" value="tags" class="mt-4">
          <SettingsTagEnrichmentTab
            :open="open"
            :t="t"
            :loading="tagEnrichmentLoading"
            :settings="tagEnrichmentSettings"
            @save="emit('saveTagEnrichment', $event)"
          />
        </TabsContent>

        <SettingsAppearanceTabs
          :t="t"
          :locale="locale"
          :is-dark="isDark"
          :video-card-width="videoCardWidth"
          :comment-card-width="commentCardWidth"
          :article-card-width="articleCardWidth"
          @set-locale="emit('setLocale', $event)"
          @set-theme="emit('setTheme', $event)"
          @set-video-card-width="emit('setVideoCardWidth', $event)"
          @set-comment-card-width="emit('setCommentCardWidth', $event)"
          @set-article-card-width="emit('setArticleCardWidth', $event)"
        />

        <TabsContent value="about" class="mt-4">
          <SettingsAboutTab
            :t="t"
            :update-status="updateStatus"
            :update-loading="updateLoading"
            @check-update="emit('checkUpdate')"
            @dismiss-update="emit('dismissUpdate')"
            @clear-dismiss-update="emit('clearDismissUpdate')"
            @set-auto-check-update="emit('setAutoCheckUpdate', $event)"
          />
        </TabsContent>
      </Tabs>
    </DialogContent>
  </Dialog>
</template>
