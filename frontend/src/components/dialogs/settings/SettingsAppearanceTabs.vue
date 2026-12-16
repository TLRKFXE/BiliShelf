<script setup lang="ts">
import { ref, watch } from "vue";
import { Languages, Moon, Sun } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TabsContent } from "@/components/ui/tabs";
import {
  VIDEO_CARD_WIDTH_MAX,
  VIDEO_CARD_WIDTH_MIN,
  type Locale,
} from "@/stores/app-ui";

const props = defineProps<{
  t: (key: string, vars?: Record<string, string | number>) => string;
  locale: Locale;
  isDark: boolean;
  videoCardWidth: number;
  commentCardWidth: number;
  articleCardWidth: number;
}>();

const emit = defineEmits<{
  setLocale: [value: Locale];
  setTheme: [value: "light" | "dark"];
  setVideoCardWidth: [value: number];
  setCommentCardWidth: [value: number];
  setArticleCardWidth: [value: number];
}>();

const localVideoCardWidth = ref(String(props.videoCardWidth));
const localCommentCardWidth = ref(String(props.commentCardWidth));
const localArticleCardWidth = ref(String(props.articleCardWidth));

function normalizeLocalCardWidth(value: unknown, fallback: number) {
  const parsed = Number.parseInt(String(value ?? "").trim(), 10);
  if (!Number.isFinite(parsed)) return String(fallback);
  return String(
    Math.min(VIDEO_CARD_WIDTH_MAX, Math.max(VIDEO_CARD_WIDTH_MIN, parsed)),
  );
}

function commitVideoCardWidth() {
  const normalized = normalizeLocalCardWidth(
    localVideoCardWidth.value,
    props.videoCardWidth,
  );
  localVideoCardWidth.value = normalized;
  emit("setVideoCardWidth", Number(normalized));
}

function commitCommentCardWidth() {
  const normalized = normalizeLocalCardWidth(
    localCommentCardWidth.value,
    props.commentCardWidth,
  );
  localCommentCardWidth.value = normalized;
  emit("setCommentCardWidth", Number(normalized));
}

function commitArticleCardWidth() {
  const normalized = normalizeLocalCardWidth(
    localArticleCardWidth.value,
    props.articleCardWidth,
  );
  localArticleCardWidth.value = normalized;
  emit("setArticleCardWidth", Number(normalized));
}

watch(
  () => props.videoCardWidth,
  (value) => {
    localVideoCardWidth.value = String(value);
  },
  { immediate: true },
);

watch(
  () => props.commentCardWidth,
  (value) => {
    localCommentCardWidth.value = String(value);
  },
  { immediate: true },
);

watch(
  () => props.articleCardWidth,
  (value) => {
    localArticleCardWidth.value = String(value);
  },
  { immediate: true },
);
</script>

<template>
  <TabsContent value="language" class="mt-4">
    <section class="panel-surface space-y-3 rounded-lg border p-4">
      <p class="text-sm font-medium">{{ t("settings.languageTitle") }}</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <Button
          :variant="locale === 'zh-CN' ? 'default' : 'outline'"
          class="justify-start"
          @click="emit('setLocale', 'zh-CN')"
        >
          <Languages class="h-4 w-4" /> 简体中文
        </Button>
        <Button
          :variant="locale === 'en-US' ? 'default' : 'outline'"
          class="justify-start"
          @click="emit('setLocale', 'en-US')"
        >
          <Languages class="h-4 w-4" /> English
        </Button>
      </div>
    </section>
  </TabsContent>

  <TabsContent value="theme" class="mt-4">
    <section class="panel-surface space-y-3 rounded-lg border p-4">
      <p class="text-sm font-medium">{{ t("settings.themeTitle") }}</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <Button
          :variant="!isDark ? 'default' : 'outline'"
          class="justify-start"
          @click="emit('setTheme', 'light')"
        >
          <Sun class="h-4 w-4" /> {{ t("settings.light") }}
        </Button>
        <Button
          :variant="isDark ? 'default' : 'outline'"
          class="justify-start"
          @click="emit('setTheme', 'dark')"
        >
          <Moon class="h-4 w-4" /> {{ t("settings.dark") }}
        </Button>
      </div>
    </section>
  </TabsContent>

  <TabsContent value="cards" class="mt-4">
    <section class="panel-surface space-y-4 rounded-lg border p-4">
      <div>
        <p class="text-sm font-medium">
          {{ t("settings.cardSizeTitle") }}
        </p>
        <p class="mt-1 text-xs text-muted-foreground">
          {{ t("settings.cardSizeDescription") }}
        </p>
      </div>
      <div class="grid gap-3 sm:grid-cols-3">
        <label class="space-y-1.5">
          <span class="text-xs text-muted-foreground">{{
            t("video.cardSize")
          }}</span>
          <div class="flex items-center gap-2">
            <Input
              v-model="localVideoCardWidth"
              type="number"
              inputmode="numeric"
              :min="VIDEO_CARD_WIDTH_MIN"
              :max="VIDEO_CARD_WIDTH_MAX"
              step="1"
              class="tabular-nums"
              @keydown.enter.prevent="commitVideoCardWidth"
              @blur="commitVideoCardWidth"
            />
            <span class="shrink-0 text-sm text-muted-foreground">px</span>
          </div>
          <Button
            class="w-full"
            size="sm"
            @click="commitVideoCardWidth"
            >{{ t("common.apply") }}</Button
          >
        </label>
        <label class="space-y-1.5">
          <span class="text-xs text-muted-foreground">{{
            t("comments.cardSize")
          }}</span>
          <div class="flex items-center gap-2">
            <Input
              v-model="localCommentCardWidth"
              type="number"
              inputmode="numeric"
              :min="VIDEO_CARD_WIDTH_MIN"
              :max="VIDEO_CARD_WIDTH_MAX"
              step="1"
              class="tabular-nums"
              @keydown.enter.prevent="commitCommentCardWidth"
              @blur="commitCommentCardWidth"
            />
            <span class="shrink-0 text-sm text-muted-foreground">px</span>
          </div>
          <Button
            class="w-full"
            size="sm"
            @click="commitCommentCardWidth"
            >{{ t("common.apply") }}</Button
          >
        </label>
        <label class="space-y-1.5">
          <span class="text-xs text-muted-foreground">{{
            t("articles.cardSize")
          }}</span>
          <div class="flex items-center gap-2">
            <Input
              v-model="localArticleCardWidth"
              type="number"
              inputmode="numeric"
              :min="VIDEO_CARD_WIDTH_MIN"
              :max="VIDEO_CARD_WIDTH_MAX"
              step="1"
              class="tabular-nums"
              @keydown.enter.prevent="commitArticleCardWidth"
              @blur="commitArticleCardWidth"
            />
            <span class="shrink-0 text-sm text-muted-foreground">px</span>
          </div>
          <Button
            class="w-full"
            size="sm"
            @click="commitArticleCardWidth"
            >{{ t("common.apply") }}</Button
          >
        </label>
      </div>
      <p class="text-[11px] text-muted-foreground">
        {{
          t("settings.cardSizeHint", {
            min: VIDEO_CARD_WIDTH_MIN,
            max: VIDEO_CARD_WIDTH_MAX,
          })
        }}
      </p>
    </section>
  </TabsContent>
</template>
