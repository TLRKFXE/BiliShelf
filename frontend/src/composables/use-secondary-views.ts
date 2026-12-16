import { ref, type ComputedRef, type Ref } from "vue";
import {
  createArticleFolder,
  deleteArticleFolder,
  deleteFavoriteArticle,
  deleteFavoriteComment,
  fetchArticleFolders,
  fetchFavoriteArticles,
  fetchFavoriteComments,
  fetchFollowingUpImportStatus,
  fetchFollowingUps,
  reorderArticleFolders,
  startFollowingUpImport,
  updateArticleFolder,
} from "../lib/api";
import type {
  ArticleFolder,
  FavoriteArticle,
  FavoriteComment,
  FollowedUp,
  FollowingUpImportStatus,
  Pagination,
} from "../types";
import type {
  NotifyErrorFn,
  NotifySuccessFn,
  OpenConfirmDialogFn,
  TranslateFn,
} from "./shared-types";

type UseSecondaryViewsParams = {
  t: TranslateFn;
  notifySuccess: NotifySuccessFn;
  notifyError: NotifyErrorFn;
  openConfirmDialog: OpenConfirmDialogFn;
  articlesMode: ComputedRef<boolean>;
  selectedFolderId: Ref<number | null>;
  maybeNotifyExportReminder: () => void;
  handleRemoveFolder: (id: number) => Promise<void>;
};

function clampPaginationPage(page: number, pagination: Pagination) {
  const totalPages = Math.max(
    1,
    Math.ceil(pagination.total / pagination.pageSize),
  );
  return Math.min(Math.max(1, Math.trunc(page)), totalPages);
}

/** Manages following UPs, favorite comments, and favorite articles views. */
export function useSecondaryViews(params: UseSecondaryViewsParams) {
  const {
    t,
    notifySuccess,
    notifyError,
    openConfirmDialog,
    articlesMode,
    selectedFolderId,
    maybeNotifyExportReminder,
    handleRemoveFolder,
  } = params;

  const followingUps = ref<FollowedUp[]>([]);
  const followingUpKeyword = ref("");
  const followingUpLoading = ref(false);
  const followingUpImportStatus = ref<FollowingUpImportStatus | null>(null);
  const followingUpImportDialogOpen = ref(false);
  let followingUpImportPollTimer: number | null = null;

  const favoriteComments = ref<FavoriteComment[]>([]);
  const favoriteCommentKeyword = ref("");
  const favoriteCommentAppliedKeyword = ref("");
  const favoriteCommentLoading = ref(false);
  const favoriteCommentPagination = ref<Pagination>({
    page: 1,
    pageSize: 20,
    total: 0,
  });
  let favoriteCommentFetchToken = 0;

  const favoriteArticles = ref<FavoriteArticle[]>([]);
  const articleFolders = ref<ArticleFolder[]>([]);
  const favoriteArticleKeyword = ref("");
  const favoriteArticleAppliedKeyword = ref("");
  const favoriteArticleLoading = ref(false);
  const favoriteArticlePagination = ref<Pagination>({
    page: 1,
    pageSize: 20,
    total: 0,
  });
  let favoriteArticleFetchToken = 0;

  function stopFollowingUpImportPolling() {
    if (followingUpImportPollTimer !== null) {
      window.clearTimeout(followingUpImportPollTimer);
      followingUpImportPollTimer = null;
    }
  }

  async function loadFollowingUps() {
    followingUpLoading.value = true;
    try {
      followingUps.value = await fetchFollowingUps();
    } catch (error) {
      notifyError(t("toast.followingUpsLoadFail"), error);
    } finally {
      followingUpLoading.value = false;
    }
  }

  async function refreshFollowingUpImportStatus() {
    try {
      followingUpImportStatus.value = await fetchFollowingUpImportStatus();
      if (followingUpImportStatus.value.running) {
        stopFollowingUpImportPolling();
        followingUpImportPollTimer = window.setTimeout(
          refreshFollowingUpImportStatus,
          2000,
        );
        return;
      }
      stopFollowingUpImportPolling();
      await loadFollowingUps();
      if (followingUpImportStatus.value.current > 0) {
        notifySuccess(t("toast.followingUpsImportDone"));
      }
    } catch (error) {
      stopFollowingUpImportPolling();
      notifyError(t("toast.followingUpsImportFail"), error);
    }
  }

  async function handleStartFollowingUpImport() {
    try {
      const response = await startFollowingUpImport();
      followingUpImportStatus.value = response.status;
      if (response.status.running || response.started) {
        stopFollowingUpImportPolling();
        followingUpImportPollTimer = window.setTimeout(
          refreshFollowingUpImportStatus,
          1200,
        );
      } else {
        await loadFollowingUps();
        notifySuccess(t("toast.followingUpsImportDone"));
      }
    } catch (error) {
      notifyError(t("toast.followingUpsImportFail"), error);
    }
  }

  function openFollowingUpSpace(record: FollowedUp) {
    window.open(record.spaceUrl, "_blank", "noopener,noreferrer");
  }

  async function refreshArticleFolders() {
    try {
      articleFolders.value = await fetchArticleFolders();
      if (
        articlesMode.value &&
        selectedFolderId.value !== null &&
        !articleFolders.value.some((folder) => folder.id === selectedFolderId.value)
      ) {
        selectedFolderId.value = null;
      }
    } catch (error) {
      notifyError(t("toast.articleFoldersLoadFail"), error);
    }
  }

  async function loadFavoriteCommentCount() {
    try {
      const result = await fetchFavoriteComments({ page: 1, pageSize: 1 });
      favoriteCommentPagination.value.total = result.pagination.total;
      maybeNotifyExportReminder();
    } catch (error) {
      console.warn("[comments] count failed:", error);
    }
  }

  async function loadFavoriteArticleCount() {
    try {
      const result = await fetchFavoriteArticles({ page: 1, pageSize: 1 });
      favoriteArticlePagination.value.total = result.pagination.total;
      maybeNotifyExportReminder();
    } catch (error) {
      console.warn("[articles] count failed:", error);
    }
  }

  async function loadFavoriteComments() {
    const token = ++favoriteCommentFetchToken;
    favoriteCommentLoading.value = true;
    try {
      const result = await fetchFavoriteComments({
        q: favoriteCommentAppliedKeyword.value,
        page: favoriteCommentPagination.value.page,
        pageSize: favoriteCommentPagination.value.pageSize,
      });
      if (token !== favoriteCommentFetchToken) return;
      favoriteComments.value = result.items;
      favoriteCommentPagination.value = result.pagination;
      maybeNotifyExportReminder();
    } catch (error) {
      if (token !== favoriteCommentFetchToken) return;
      notifyError(t("toast.commentsLoadFail"), error);
    } finally {
      if (token === favoriteCommentFetchToken) {
        favoriteCommentLoading.value = false;
      }
    }
  }

  async function searchFavoriteComments() {
    favoriteCommentAppliedKeyword.value = favoriteCommentKeyword.value.trim();
    favoriteCommentPagination.value.page = 1;
    await loadFavoriteComments();
  }

  async function changeFavoriteCommentPage(page: number) {
    favoriteCommentPagination.value.page = clampPaginationPage(
      page,
      favoriteCommentPagination.value,
    );
    await loadFavoriteComments();
  }

  async function changeFavoriteCommentPageSize(pageSize: number) {
    favoriteCommentPagination.value.page = 1;
    favoriteCommentPagination.value.pageSize = pageSize;
    await loadFavoriteComments();
  }

  async function removeFavoriteComment(comment: FavoriteComment) {
    const confirmed = await openConfirmDialog({
      title: t("comments.deleteTitle"),
      description: t("comments.deleteDescription", {
        author: comment.authorName,
      }),
      confirmText: t("common.delete"),
      variant: "destructive",
    });
    if (!confirmed) return;

    favoriteCommentLoading.value = true;
    try {
      await deleteFavoriteComment(comment.id);
      if (
        favoriteComments.value.length === 1 &&
        favoriteCommentPagination.value.page > 1
      ) {
        favoriteCommentPagination.value.page -= 1;
      }
      await loadFavoriteComments();
      notifySuccess(t("toast.commentDeleted"));
    } catch (error) {
      notifyError(t("toast.commentDeleteFail"), error);
    } finally {
      favoriteCommentLoading.value = false;
    }
  }

  async function loadFavoriteArticles() {
    const token = ++favoriteArticleFetchToken;
    favoriteArticleLoading.value = true;
    try {
      const result = await fetchFavoriteArticles({
        q: favoriteArticleAppliedKeyword.value,
        page: favoriteArticlePagination.value.page,
        pageSize: favoriteArticlePagination.value.pageSize,
        folderId: selectedFolderId.value ?? undefined,
      });
      if (token !== favoriteArticleFetchToken) return;
      favoriteArticles.value = result.items;
      favoriteArticlePagination.value = result.pagination;
      maybeNotifyExportReminder();
    } catch (error) {
      if (token === favoriteArticleFetchToken) {
        notifyError(t("toast.articlesLoadFail"), error);
      }
    } finally {
      if (token === favoriteArticleFetchToken) {
        favoriteArticleLoading.value = false;
      }
    }
  }

  async function handleCreateArticleFolder(payload: {
    name: string;
    description?: string;
    groupName?: string | null;
  }) {
    try {
      await createArticleFolder(payload);
      await refreshArticleFolders();
      notifySuccess(t("toast.articleFolderCreated"));
    } catch (error) {
      notifyError(t("toast.articleFolderCreateFail"), error);
    }
  }

  async function handleUpdateArticleFolder(payload: {
    id: number;
    name?: string;
    description?: string | null;
    groupName?: string | null;
  }) {
    try {
      await updateArticleFolder(payload.id, payload);
      await refreshArticleFolders();
      notifySuccess(t("toast.articleFolderUpdated"));
    } catch (error) {
      notifyError(t("toast.articleFolderUpdateFail"), error);
    }
  }

  async function handleRemoveArticleFolder(id: number) {
    const confirmed = await openConfirmDialog({
      title: t("articles.deleteFolderTitle"),
      description: t("articles.deleteFolderDescription"),
      confirmText: t("common.delete"),
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteArticleFolder(id);
      if (selectedFolderId.value === id) selectedFolderId.value = null;
      await Promise.all([refreshArticleFolders(), loadFavoriteArticles()]);
      notifySuccess(t("toast.articleFolderDeleted"));
    } catch (error) {
      notifyError(t("toast.articleFolderDeleteFail"), error);
    }
  }

  async function handleReorderArticleFolders(folderIds: number[]) {
    if (folderIds.length === 0) return;
    try {
      await reorderArticleFolders(folderIds);
      await refreshArticleFolders();
    } catch (error) {
      notifyError(t("toast.articleFolderReorderFail"), error);
    }
  }

  async function removeFolderFromManager(id: number) {
    await handleRemoveFolder(id);
    if (articlesMode.value) await loadFavoriteArticles();
  }

  async function searchFavoriteArticles() {
    favoriteArticleAppliedKeyword.value = favoriteArticleKeyword.value.trim();
    favoriteArticlePagination.value.page = 1;
    await loadFavoriteArticles();
  }

  async function changeFavoriteArticlePage(page: number) {
    favoriteArticlePagination.value.page = clampPaginationPage(
      page,
      favoriteArticlePagination.value,
    );
    await loadFavoriteArticles();
  }

  async function changeFavoriteArticlePageSize(pageSize: number) {
    favoriteArticlePagination.value.page = 1;
    favoriteArticlePagination.value.pageSize = pageSize;
    await loadFavoriteArticles();
  }

  async function removeFavoriteArticle(article: FavoriteArticle) {
    const confirmed = await openConfirmDialog({
      title: t("articles.deleteTitle"),
      description: t("articles.deleteDescription", { title: article.title }),
      confirmText: t("common.delete"),
      variant: "destructive",
    });
    if (!confirmed) return;
    favoriteArticleLoading.value = true;
    try {
      await deleteFavoriteArticle(article.id);
      if (
        favoriteArticles.value.length === 1 &&
        favoriteArticlePagination.value.page > 1
      ) {
        favoriteArticlePagination.value.page -= 1;
      }
      await loadFavoriteArticles();
      notifySuccess(t("toast.articleDeleted"));
    } catch (error) {
      notifyError(t("toast.articleDeleteFail"), error);
    } finally {
      favoriteArticleLoading.value = false;
    }
  }

  return {
    followingUps,
    followingUpKeyword,
    followingUpLoading,
    followingUpImportStatus,
    followingUpImportDialogOpen,
    favoriteComments,
    favoriteCommentKeyword,
    favoriteCommentAppliedKeyword,
    favoriteCommentLoading,
    favoriteCommentPagination,
    favoriteArticles,
    articleFolders,
    favoriteArticleKeyword,
    favoriteArticleAppliedKeyword,
    favoriteArticleLoading,
    favoriteArticlePagination,
    loadFollowingUps,
    refreshFollowingUpImportStatus,
    handleStartFollowingUpImport,
    stopFollowingUpImportPolling,
    openFollowingUpSpace,
    refreshArticleFolders,
    loadFavoriteCommentCount,
    loadFavoriteArticleCount,
    loadFavoriteComments,
    searchFavoriteComments,
    changeFavoriteCommentPage,
    changeFavoriteCommentPageSize,
    removeFavoriteComment,
    loadFavoriteArticles,
    handleCreateArticleFolder,
    handleUpdateArticleFolder,
    handleRemoveArticleFolder,
    handleReorderArticleFolders,
    removeFolderFromManager,
    searchFavoriteArticles,
    changeFavoriteArticlePage,
    changeFavoriteArticlePageSize,
    removeFavoriteArticle,
  };
}
