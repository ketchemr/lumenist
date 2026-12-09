"use client";

import { useState, useEffect, useRef } from "react";
import exifr from "exifr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BulkImportPanel from "@/components/BulkImportPanel";
import {
  Upload,
  FileSpreadsheet,
  Camera,
  MapPin,
  Tag,
  Folder,
  CheckCircle2,
  Lock,
  LogOut,
  Sparkles,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Sliders,
  Settings as SettingsIcon,
  Palette,
  ArrowUpDown,
  Clock,
  Save,
  Plus,
  Pencil,
  X,
  Trash2,
  Search,
  Image as ImageIcon,
  AlertTriangle,
  CheckSquare,
  Square,
  MinusSquare,
  FolderPlus,
  Filter,
  Compass,
  Columns2,
  Film,
  Link2,
  Copy,
  Check,
  Terminal,
  Download,
} from "lucide-react";
import { AdminMapPicker } from "@/components/AdminMapPicker";
import { EditPhotoModal } from "@/components/EditPhotoModal";
import {
  TagInputWithTray,
  loadRecentTagsFromStorage,
  saveRecentTagsToStorage,
} from "@/components/TagInputWithTray";
import {
  parseCoordinates,
  formatDMS,
} from "@/lib/coordinates";
import {
  IMAGE_ACCEPT_ATTR,
  VIDEO_ACCEPT_ATTR,
  isSupportedImageFilename,
  isSupportedVideoFilename,
  parseVideoEmbed,
  buildGenericVideoCliScript,
} from "@/lib/media";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import {
  THEME_PRESETS,
  BACKGROUND_PRESETS,
  SiteSettings,
  SocialLink,
  DEFAULT_SETTINGS,
  isLightBackground,
  isLightModeActive,
  getResolvedSocialLinks,
} from "@/types/settings";

interface MetadataResponse {
  albums: string[];
  popularTags: { tag: string; count: number }[];
  allTags: string[];
  commonTripods: string[];
}

export default function AdminUploadPage() {
  const router = useRouter();

  // Navigation tab
  const [activeTab, setActiveTab] = useState<
    "upload" | "import" | "manage" | "albums" | "settings"
  >("upload");

  // Manage / Catalog state
  const [catalogPhotos, setCatalogPhotos] = useState<any[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogAlbumFilter, setCatalogAlbumFilter] = useState("all");
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPageSize, setCatalogPageSize] = useState<number | "all">(50);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogTotalPages, setCatalogTotalPages] = useState(1);
  const [availableAlbums, setAvailableAlbums] = useState<string[]>([]);

  // Selection state
  const [selectedPhotoIDs, setSelectedPhotoIDs] = useState<string[]>([]);

  // Bulk actions state
  const [activeBulkModal, setActiveBulkModal] = useState<
    "addAlbum" | "removeAlbum" | "addTags" | "removeTag" | "delete" | null
  >(null);
  const [bulkAlbumChoice, setBulkAlbumChoice] = useState("");
  const [bulkCustomAlbum, setBulkCustomAlbum] = useState("");
  const [bulkTagsInput, setBulkTagsInput] = useState("");
  const [bulkRemoveTagInput, setBulkRemoveTagInput] = useState("");
  const [isExecutingBulk, setIsExecutingBulk] = useState(false);
  const [bulkStatusMsg, setBulkStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Single delete confirmation
  const [confirmDelete, setConfirmDelete] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [isDeletingPhoto, setIsDeletingPhoto] = useState(false);
  const [deleteSuccessMsg, setDeleteSuccessMsg] = useState("");
  const [editingPhotoID, setEditingPhotoID] = useState<string | null>(null);

  // Album Management states
  const [adminAlbums, setAdminAlbums] = useState<
    {
      name: string;
      slug: string;
      count: number;
      coverPhoto?: {
        photoID: string;
        title: string;
        imageDesktop: string;
        size: string;
      };
    }[]
  >([]);
  const [isLoadingAlbums, setIsLoadingAlbums] = useState(false);
  const [albumActionMsg, setAlbumActionMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [unassignedPhotoCount, setUnassignedPhotoCount] = useState<number>(0);
  const [renamingAlbum, setRenamingAlbum] = useState<string | null>(null);
  const [renameNewName, setRenameNewName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [deletingAlbum, setDeletingAlbum] = useState<{
    name: string;
    count: number;
  } | null>(null);
  const [isDeletingAlbum, setIsDeletingAlbum] = useState(false);
  const [isCreateAlbumOpen, setIsCreateAlbumOpen] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState("");
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false);

  // Authentication states
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Metadata from backend (albums A-Z, tags, tripods)
  const [metadata, setMetadata] = useState<MetadataResponse>({
    albums: [],
    popularTags: [],
    allTags: [],
    commonTripods: [],
  });
  const [recentTags, setRecentTags] = useState<string[]>([]);

  // Upload & File states
  const [mediaType, setMediaType] = useState<"photo" | "video">("photo");
  const [videoMode, setVideoMode] = useState<"self-hosted" | "embed">("self-hosted");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [syncedVideoFilename, setSyncedVideoFilename] = useState("");
  const [videoEmbedUrl, setVideoEmbedUrl] = useState("");
  const [copiedCliScript, setCopiedCliScript] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Form & EXIF states
  const [photoID, setPhotoID] = useState("");
  const [idSourceNote, setIdSourceNote] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [captureDate, setCaptureDate] = useState("");

  // Creation Date states (year, month, day, hour, minute, second)
  const getInitialCreationDate = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const y = String(now.getFullYear());
    const m = pad(now.getMonth() + 1);
    const d = pad(now.getDate());
    const h = pad(now.getHours());
    const min = pad(now.getMinutes());
    const s = pad(now.getSeconds());
    return {
      year: y,
      month: m,
      day: d,
      hour: h,
      minute: min,
      second: s,
      iso: `${y}-${m}-${d}T${h}:${min}:${s}`,
    };
  };

  const [createdDate, setCreatedDate] = useState(() => getInitialCreationDate().iso);
  const [createdYear, setCreatedYear] = useState(() => getInitialCreationDate().year);
  const [createdMonth, setCreatedMonth] = useState(() => getInitialCreationDate().month);
  const [createdDay, setCreatedDay] = useState(() => getInitialCreationDate().day);
  const [createdHour, setCreatedHour] = useState(() => getInitialCreationDate().hour);
  const [createdMinute, setCreatedMinute] = useState(() => getInitialCreationDate().minute);
  const [createdSecond, setCreatedSecond] = useState(() => getInitialCreationDate().second);

  const handleCreatedDateChange = (isoVal: string) => {
    setCreatedDate(isoVal);
    if (isoVal) {
      const d = new Date(isoVal);
      if (!isNaN(d.getTime())) {
        const pad = (n: number) => String(n).padStart(2, "0");
        setCreatedYear(String(d.getFullYear()));
        setCreatedMonth(pad(d.getMonth() + 1));
        setCreatedDay(pad(d.getDate()));
        setCreatedHour(pad(d.getHours()));
        setCreatedMinute(pad(d.getMinutes()));
        setCreatedSecond(pad(d.getSeconds()));
      }
    }
  };

  const updateCreationParts = (
    y: string,
    m: string,
    d: string,
    h: string,
    min: string,
    s: string
  ) => {
    setCreatedYear(y);
    setCreatedMonth(m);
    setCreatedDay(d);
    setCreatedHour(h);
    setCreatedMinute(min);
    setCreatedSecond(s);
    const pad = (v: string) => v.padStart(2, "0");
    const numY = parseInt(y, 10);
    const numM = parseInt(m, 10);
    const numD = parseInt(d, 10);
    if (!isNaN(numY) && numY > 1900 && !isNaN(numM) && !isNaN(numD)) {
      setCreatedDate(
        `${String(numY).padStart(4, "0")}-${pad(m)}-${pad(d)}T${pad(h || "00")}:${pad(min || "00")}:${pad(s || "00")}`
      );
    }
  };

  const setCreationToNow = () => {
    const fresh = getInitialCreationDate();
    setCreatedYear(fresh.year);
    setCreatedMonth(fresh.month);
    setCreatedDay(fresh.day);
    setCreatedHour(fresh.hour);
    setCreatedMinute(fresh.minute);
    setCreatedSecond(fresh.second);
    setCreatedDate(fresh.iso);
  };

  const setCreationToCapture = () => {
    if (!captureDate) return;
    const d = new Date(captureDate);
    if (isNaN(d.getTime())) return;
    const pad = (n: number) => String(n).padStart(2, "0");
    const y = String(d.getFullYear());
    const m = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const h = pad(d.getHours());
    const min = pad(d.getMinutes());
    const s = pad(d.getSeconds());
    setCreatedYear(y);
    setCreatedMonth(m);
    setCreatedDay(day);
    setCreatedHour(h);
    setCreatedMinute(min);
    setCreatedSecond(s);
    setCreatedDate(`${y}-${m}-${day}T${h}:${min}:${s}`);
  };
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [coordInput, setCoordInput] = useState<string>("");
  const [coordError, setCoordError] = useState<string>("");
  const [coordFeedback, setCoordFeedback] = useState<string>("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [newCategoryInput, setNewCategoryInput] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [tripod, setTripod] = useState("");
  const [availability, setAvailability] = useState("Available for Order");
  const [fullWidth, setFullWidth] = useState("");
  const [fullHeight, setFullHeight] = useState("");

  // Detected technical details
  const [detectedCamera, setDetectedCamera] = useState<any>(null);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [publishedResult, setPublishedResult] = useState<any>(null);
  const [touchedTitle, setTouchedTitle] = useState(false);
  const [touchedPhotoID, setTouchedPhotoID] = useState(false);

  // Settings states
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [gearText, setGearText] = useState("");
  const [supportGearText, setSupportGearText] = useState("");
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);

  // Change password states
  const [currentPasswordChange, setCurrentPasswordChange] = useState("");
  const [newPasswordChange, setNewPasswordChange] = useState("");
  const [confirmPasswordChange, setConfirmPasswordChange] = useState("");
  const [passwordChangeError, setPasswordChangeError] = useState("");
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropzoneRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const photoIdInputRef = useRef<HTMLInputElement>(null);
  const descriptionInputRef = useRef<HTMLTextAreaElement>(null);
  const albumsSectionRef = useRef<HTMLDivElement>(null);
  const tagsInputRef = useRef<HTMLTextAreaElement>(null);
  const locationSectionRef = useRef<HTMLDivElement>(null);

  const jumpToField = (ref: React.RefObject<HTMLElement | null>) => {
    const el = ref.current;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      el.focus?.({ preventScroll: true });
    }, 150);
  };

  // Check auth and load metadata on mount
  useEffect(() => {
    fetch("/api/admin/auth")
      .then((res) => res.json())
      .then((data) => {
        setIsAuthenticated(!!data.authenticated);
      })
      .catch(() => {
        setIsAuthenticated(false);
      });

    // Load metadata (albums, tags, tripods)
    fetch("/api/admin/metadata")
      .then((res) => res.json())
      .then((data: MetadataResponse) => {
        setMetadata(data);
      })
      .catch(() => {});

    // Load settings
    fetch("/api/admin/settings")
      .then((res) => res.json())
      .then((data: SiteSettings) => {
        setSettings(data);
        setSocialLinks(getResolvedSocialLinks(data));
        setGearText((data.gearList || []).join("\n"));
        setSupportGearText((data.supportGearList || []).join("\n"));
      })
      .catch(() => {});

    // Load recent tags & tripod from localStorage
    try {
      const storedTripod = localStorage.getItem("lumenist_last_tripod");
      if (storedTripod) {
        setTripod(storedTripod);
      } else {
        setTripod("None");
      }

      setRecentTags(loadRecentTagsFromStorage());
    } catch {}
  }, []);

  const loadCatalog = async (
    page = catalogPage,
    query = catalogSearch,
    album = catalogAlbumFilter,
    size = catalogPageSize
  ) => {
    setIsLoadingCatalog(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(size));
      if (query.trim()) params.set("q", query.trim());
      if (album && album !== "all") params.set("album", album.trim());

      const res = await fetch(`/api/admin/photos?${params.toString()}`);
      const data = await res.json();
      if (data.photos) {
        setCatalogPhotos(data.photos);
        setCatalogTotal(data.total || 0);
        setCatalogTotalPages(data.totalPages || 1);
        setCatalogPage(data.page || 1);
        if (data.allAlbums) {
          setAvailableAlbums(data.allAlbums);
        }
        if (typeof data.unassignedCount === "number") {
          setUnassignedPhotoCount(data.unassignedCount);
        }
      }
    } catch {
      console.warn("Failed to load catalog");
    } finally {
      setIsLoadingCatalog(false);
    }
  };

  const loadAlbums = async () => {
    setIsLoadingAlbums(true);
    try {
      const res = await fetch("/api/admin/albums");
      if (res.ok) {
        const data = await res.json();
        if (data.albums) {
          setAdminAlbums(data.albums);
        }
        if (typeof data.unassignedCount === "number") {
          setUnassignedPhotoCount(data.unassignedCount);
        }
      }
    } catch {
      console.warn("Failed to load albums");
    } finally {
      setIsLoadingAlbums(false);
    }
  };

  const handleRenameAlbum = async () => {
    if (!renamingAlbum || !renameNewName.trim()) return;
    if (renamingAlbum.trim() === renameNewName.trim()) {
      setRenamingAlbum(null);
      return;
    }

    setIsRenaming(true);
    setAlbumActionMsg(null);
    try {
      const res = await fetch("/api/admin/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rename",
          oldName: renamingAlbum,
          newName: renameNewName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to rename album");
      }
      setAlbumActionMsg({
        type: "success",
        text:
          data.message ||
          `Album "${renamingAlbum}" renamed to "${renameNewName.trim()}".`,
      });
      setRenamingAlbum(null);
      setRenameNewName("");
      await Promise.all([
        loadAlbums(),
        loadCatalog(catalogPage, catalogSearch, catalogAlbumFilter, catalogPageSize),
      ]);
    } catch (err: any) {
      setAlbumActionMsg({
        type: "error",
        text: err.message || "An error occurred while renaming the album.",
      });
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDeleteAlbum = async () => {
    if (!deletingAlbum) return;

    setIsDeletingAlbum(true);
    setAlbumActionMsg(null);
    try {
      const res = await fetch("/api/admin/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          name: deletingAlbum.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete album");
      }
      setAlbumActionMsg({
        type: "success",
        text:
          data.message ||
          `Album "${deletingAlbum.name}" deleted. Photographs remain in All Photographs.`,
      });
      setDeletingAlbum(null);
      await Promise.all([
        loadAlbums(),
        loadCatalog(catalogPage, catalogSearch, catalogAlbumFilter, catalogPageSize),
      ]);
    } catch (err: any) {
      setAlbumActionMsg({
        type: "error",
        text: err.message || "An error occurred while deleting the album.",
      });
    } finally {
      setIsDeletingAlbum(false);
    }
  };

  const handleCreateAlbum = async () => {
    if (!newAlbumName.trim()) return;

    setIsCreatingAlbum(true);
    setAlbumActionMsg(null);
    try {
      const res = await fetch("/api/admin/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: newAlbumName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create album");
      }
      setAlbumActionMsg({
        type: "success",
        text:
          data.message ||
          `Album "${newAlbumName.trim()}" created successfully.`,
      });
      setNewAlbumName("");
      setIsCreateAlbumOpen(false);
      await Promise.all([
        loadAlbums(),
        loadCatalog(catalogPage, catalogSearch, catalogAlbumFilter, catalogPageSize),
      ]);
    } catch (err: any) {
      setAlbumActionMsg({
        type: "error",
        text: err.message || "An error occurred while creating the album.",
      });
    } finally {
      setIsCreatingAlbum(false);
    }
  };

  useEffect(() => {
    if ((activeTab === "manage" || activeTab === "albums") && isAuthenticated) {
      loadCatalog(catalogPage, catalogSearch, catalogAlbumFilter, catalogPageSize);
      loadAlbums();
    }
  }, [activeTab, isAuthenticated, catalogPage, catalogAlbumFilter, catalogPageSize]);

  // Debounced search when query changes
  useEffect(() => {
    if (activeTab !== "manage" || !isAuthenticated) return;
    const timer = setTimeout(() => {
      setCatalogPage(1);
      loadCatalog(1, catalogSearch, catalogAlbumFilter, catalogPageSize);
    }, 280);
    return () => clearTimeout(timer);
  }, [catalogSearch]);

  // Selection helpers
  const isAllCurrentPageSelected =
    catalogPhotos.length > 0 &&
    catalogPhotos.every((p) => selectedPhotoIDs.includes(p.photoID));

  const toggleSelectPhoto = (id: string) => {
    setSelectedPhotoIDs((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllCurrentPage = () => {
    if (isAllCurrentPageSelected) {
      const currentIds = new Set(catalogPhotos.map((p) => p.photoID));
      setSelectedPhotoIDs((prev) => prev.filter((id) => !currentIds.has(id)));
    } else {
      const combined = Array.from(
        new Set([...selectedPhotoIDs, ...catalogPhotos.map((p) => p.photoID)])
      );
      setSelectedPhotoIDs(combined);
    }
  };

  const selectAllMatching = async () => {
    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("limit", "all");
      if (catalogSearch.trim()) params.set("q", catalogSearch.trim());
      if (catalogAlbumFilter && catalogAlbumFilter !== "all") {
        params.set("album", catalogAlbumFilter.trim());
      }
      const res = await fetch(`/api/admin/photos?${params.toString()}`);
      const data = await res.json();
      if (data.photos) {
        setSelectedPhotoIDs(data.photos.map((p: any) => p.photoID));
      }
    } catch {
      alert("Failed to select all photographs");
    }
  };

  const clearSelection = () => setSelectedPhotoIDs([]);

  const [isExporting, setIsExporting] = useState(false);

  const handleExportPhotos = async (
    format: "json" | "csv",
    scope: "selected" | "filtered"
  ) => {
    if (scope === "selected" && selectedPhotoIDs.length === 0) return;
    if (scope === "filtered" && catalogTotal === 0) return;

    setIsExporting(true);
    try {
      const payload =
        scope === "selected"
          ? { format, ids: selectedPhotoIDs }
          : {
              format,
              q: catalogSearch.trim(),
              album: catalogAlbumFilter,
            };

      const res = await fetch("/api/admin/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to export photographs");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] ||
        `lumenist-export-${new Date().toISOString().slice(0, 10)}.${format}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setBulkStatusMsg({
        type: "error",
        text: err?.message || "Export failed",
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Bulk actions executor
  const handleExecuteBulkAction = async () => {
    if (!activeBulkModal || selectedPhotoIDs.length === 0) return;
    setIsExecutingBulk(true);
    setBulkStatusMsg(null);

    try {
      const body: any = {
        action: activeBulkModal,
        photoIDs: selectedPhotoIDs,
      };

      if (activeBulkModal === "addAlbum") {
        const finalAlbum = bulkAlbumChoice.trim() || availableAlbums[0];
        if (!finalAlbum) throw new Error("Please select an album");
        body.album = finalAlbum;
      } else if (activeBulkModal === "removeAlbum") {
        if (!bulkAlbumChoice.trim()) {
          throw new Error("Please select an album to remove");
        }
        body.album = bulkAlbumChoice.trim();
      } else if (activeBulkModal === "addTags") {
        const tags = bulkTagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
        if (tags.length === 0) throw new Error("Please enter at least one tag");
        body.tags = tags;
      } else if (activeBulkModal === "removeTag") {
        if (!bulkRemoveTagInput.trim()) {
          throw new Error("Please specify a tag to remove");
        }
        body.tag = bulkRemoveTagInput.trim();
      }

      const res = await fetch("/api/admin/photos/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Bulk action failed");
      }

      let msg = "";
      if (activeBulkModal === "delete") {
        msg = `Permanently deleted ${data.affectedCount} photographs and associated files.`;
        setSelectedPhotoIDs([]);
      } else if (activeBulkModal === "addAlbum") {
        msg = `Added album "${body.album}" to ${data.affectedCount} photograph${data.affectedCount === 1 ? "" : "s"}.`;
      } else if (activeBulkModal === "removeAlbum") {
        msg = `Removed album "${body.album}" from ${data.affectedCount} photograph${data.affectedCount === 1 ? "" : "s"}.`;
      } else if (activeBulkModal === "addTags") {
        msg = `Added tags [${body.tags.join(", ")}] to ${data.affectedCount} photograph${data.affectedCount === 1 ? "" : "s"}.`;
      } else if (activeBulkModal === "removeTag") {
        msg = `Removed tag "${body.tag}" from ${data.affectedCount} photograph${data.affectedCount === 1 ? "" : "s"}.`;
      }

      setBulkStatusMsg({ type: "success", text: msg });
      setActiveBulkModal(null);
      await loadCatalog(catalogPage, catalogSearch, catalogAlbumFilter, catalogPageSize);
      router.refresh();
      setTimeout(() => setBulkStatusMsg(null), 5500);
    } catch (err: any) {
      setBulkStatusMsg({
        type: "error",
        text: err.message || "Failed to complete bulk action",
      });
    } finally {
      setIsExecutingBulk(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!confirmDelete) return;
    setIsDeletingPhoto(true);

    try {
      const res = await fetch(
        `/api/admin/photo/${encodeURIComponent(confirmDelete.id)}`,
        {
          method: "DELETE",
        }
      );
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to delete photograph");
      }

      setCatalogPhotos((prev) =>
        prev.filter((p) => p.photoID !== confirmDelete.id)
      );
      setSelectedPhotoIDs((prev) =>
        prev.filter((id) => id !== confirmDelete.id)
      );
      setCatalogTotal((prev) => Math.max(0, prev - 1));
      setDeleteSuccessMsg(
        `Deleted "${confirmDelete.title}" (${confirmDelete.id}) and all associated files.`
      );
      setTimeout(() => setDeleteSuccessMsg(""), 4500);
      setConfirmDelete(null);
      router.refresh();
    } catch (err: any) {
      alert(err.message || "Failed to delete photo");
    } finally {
      setIsDeletingPhoto(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setAuthError("");

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (data.success) {
        setIsAuthenticated(true);
        setPasswordInput("");
      } else {
        setAuthError(data.error || "Incorrect password");
      }
    } catch {
      setAuthError("Network error during login");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setIsAuthenticated(false);
  };

  // Process dropped or selected image file
  const handleFileSelect = async (file: File) => {
    const isImageMime = file.type.startsWith("image/");
    if (!isImageMime && !isSupportedImageFilename(file.name)) {
      alert("Please upload a supported image file (.jpg, .jpeg, .png, .webp, .avif, .gif, or .tiff)");
      return;
    }

    setSelectedFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setSubmitError("");
    setPublishedResult(null);

    const baseName = file.name
      .replace(/\.[^/.]+$/, "")
      .replace(/_desktop|_original/i, "");

    // 1. Check if filename matches standard photoID format (e.g. d20261027151131, s00000613, v20261121103000)
    const isConvention = /^[dsv]\d+/i.test(baseName);

    // Extract EXIF in browser
    try {
      const exif = await exifr.parse(file, {
        tiff: true,
        xmp: true,
        gps: true,
      });

      if (exif) {
        const dateObj: Date | undefined = exif.DateTimeOriginal || exif.CreateDate;
        const now = dateObj instanceof Date && !isNaN(dateObj.getTime()) ? dateObj : new Date();

        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        const hour = String(now.getHours()).padStart(2, "0");
        const minute = String(now.getMinutes()).padStart(2, "0");
        const second = String(now.getSeconds()).padStart(2, "0");

        setCaptureDate(`${year}-${month}-${day}T${hour}:${minute}:${second}`);

        if (isConvention) {
          setPhotoID(baseName);
          setIdSourceNote(`Extracted from filename "${file.name}"`);
        } else if (exif.DateTimeOriginal || exif.CreateDate) {
          const generatedId = `d${year}${month}${day}${hour}${minute}${second}`;
          setPhotoID(generatedId);
          setIdSourceNote(
            `Auto-derived from EXIF capture time (${year}-${month}-${day} ${hour}:${minute}:${second})`
          );
        } else {
          const generatedId = `d${year}${month}${day}${hour}${minute}${second}`;
          setPhotoID(generatedId);
          setIdSourceNote("Defaulted to current date/time (no EXIF timestamp)");
        }

        // Coordinates
        if (exif.latitude !== undefined && exif.longitude !== undefined) {
          const lat = parseFloat(exif.latitude.toFixed(6));
          const lon = parseFloat(exif.longitude.toFixed(6));
          setLatitude(lat);
          setLongitude(lon);
          setCoordInput(`${lat}, ${lon}`);
          setCoordFeedback("Detected from EXIF metadata");
          setCoordError("");
        }

        // Camera Details
        setDetectedCamera({
          make: exif.Make,
          model: exif.Model,
          lens: exif.LensModel || exif.Lens,
          focalLength: exif.FocalLength
            ? `${Math.round(exif.FocalLength)} mm`
            : undefined,
          shutter: exif.ExposureTime
            ? exif.ExposureTime >= 1
              ? `${exif.ExposureTime}s`
              : `1/${Math.round(1 / exif.ExposureTime)} ss`
            : undefined,
          aperture: exif.FNumber ? `f${exif.FNumber}` : undefined,
          iso: exif.ISO ? `ISO ${exif.ISO}` : undefined,
          exposureComp:
            exif.ExposureCompensation !== undefined
              ? `${exif.ExposureCompensation} Ev`
              : undefined,
          whiteBalance: exif.WhiteBalance || "Auto",
        });

        // Set initial title if file has a friendly name (not an ID)
        if (!isConvention && baseName.length > 2) {
          setTitle(baseName.replace(/[-_]/g, " "));
        }
      } else {
        // No EXIF
        if (isConvention) {
          setPhotoID(baseName);
          setIdSourceNote(`Extracted from filename "${file.name}"`);
        } else {
          const now = new Date();
          const generatedId = `d${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
          setPhotoID(generatedId);
          setIdSourceNote("Generated from current date & time");
        }
      }
    } catch (err) {
      console.warn("Could not read EXIF:", err);
      if (isConvention) {
        setPhotoID(baseName);
        setIdSourceNote(`Extracted from filename "${file.name}"`);
      }
    }
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const addCustomCategory = () => {
    const trimmed = newCategoryInput.trim();
    if (trimmed && !selectedCategories.includes(trimmed)) {
      setSelectedCategories((prev) => [...prev, trimmed]);
      setNewCategoryInput("");
    }
  };

  const handleVideoFileSelect = (file: File) => {
    if (!file.type.startsWith("video/") && !isSupportedVideoFilename(file.name)) {
      alert("Please select a supported video file (.mp4, .webm, .mov, or .m4v)");
      return;
    }
    setSelectedVideoFile(file);
    setSyncedVideoFilename("");
    setSubmitError("");
    setPublishedResult(null);

    if (!photoID.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, "");
      if (/^[dsv]\d+/i.test(baseName)) {
        setPhotoID(baseName);
        setIdSourceNote("Matched video filename");
      } else {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, "0");
        setPhotoID(
          `v${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
        );
        setIdSourceNote("Generated video ID");
      }
    }
  };

  const isMediaStepComplete = () => {
    if (mediaType === "photo") return Boolean(selectedFile);
    if (videoMode === "embed") return Boolean(parseVideoEmbed(videoEmbedUrl));
    return Boolean(selectedVideoFile || syncedVideoFilename.trim());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mediaType === "photo" && !selectedFile) {
      setSubmitError("Please choose an image file to upload first.");
      jumpToField(dropzoneRef);
      return;
    }
    if (mediaType === "video" && videoMode === "embed" && !parseVideoEmbed(videoEmbedUrl)) {
      setSubmitError("Please enter a valid YouTube or Vimeo URL.");
      jumpToField(dropzoneRef);
      return;
    }
    if (
      mediaType === "video" &&
      videoMode === "self-hosted" &&
      !selectedVideoFile &&
      !syncedVideoFilename.trim()
    ) {
      setSubmitError("Please select a video file or enter the CLI-synced video filename.");
      jumpToField(dropzoneRef);
      return;
    }
    if (!title.trim()) {
      setTouchedTitle(true);
      setSubmitError("Please provide a title.");
      jumpToField(titleInputRef);
      return;
    }
    if (!photoID.trim()) {
      setTouchedPhotoID(true);
      setSubmitError("Please provide a Photo / Media ID.");
      jumpToField(photoIdInputRef);
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");

    const formData = new FormData();
    formData.append("mediaType", mediaType);
    if (selectedFile) {
      formData.append("file", selectedFile);
    }
    if (mediaType === "video") {
      formData.append("videoMode", videoMode);
      if (videoMode === "embed") {
        formData.append("videoEmbedUrl", videoEmbedUrl.trim());
      } else {
        if (selectedVideoFile) {
          formData.append("videoFile", selectedVideoFile);
        }
        if (syncedVideoFilename.trim()) {
          formData.append("videoFilename", syncedVideoFilename.trim());
        }
      }
    }
    formData.append("photoID", photoID.trim());
    formData.append("title", title.trim());
    formData.append("description", description.trim());
    formData.append("albums", selectedCategories.join(","));
    formData.append("tags", tagsInput.trim());
    formData.append("tripod", tripod.trim() || "None");
    formData.append("availability", availability);
    if (fullWidth.trim() && fullHeight.trim()) {
      formData.append("fullWidth", fullWidth.trim());
      formData.append("fullHeight", fullHeight.trim());
    }

    if (captureDate) {
      const d = new Date(captureDate);
      if (!isNaN(d.getTime())) {
        formData.append("year", String(d.getFullYear()));
        formData.append("month", String(d.getMonth() + 1));
        formData.append("day", String(d.getDate()));
        formData.append("hour", String(d.getHours()));
        formData.append("minute", String(d.getMinutes()));
        formData.append("second", String(d.getSeconds()));
      }
    }

    // Append creation date info (year, month, day, hour, minute, second)
    const padVal = (v: string | number) => String(v).padStart(2, "0");
    const safeCYear = createdYear.trim() || String(new Date().getFullYear());
    const safeCMonth = padVal(createdMonth.trim() || 1);
    const safeCDay = padVal(createdDay.trim() || 1);
    const safeCHour = padVal(createdHour.trim() || 0);
    const safeCMin = padVal(createdMinute.trim() || 0);
    const safeCSec = padVal(createdSecond.trim() || 0);
    const formattedCreatedTimestamp = `${safeCYear}${safeCMonth}${safeCDay}${safeCHour}${safeCMin}${safeCSec}`;

    formData.append("createdTimestamp", formattedCreatedTimestamp);
    formData.append("createdYear", safeCYear);
    formData.append("createdMonth", safeCMonth);
    formData.append("createdDay", safeCDay);
    formData.append("createdHour", safeCHour);
    formData.append("createdMinute", safeCMin);
    formData.append("createdSecond", safeCSec);
    formData.append("creationDate", createdDate);

    if (latitude !== null && longitude !== null) {
      formData.append("latitude", String(latitude));
      formData.append("longitude", String(longitude));
      formData.append("hasLocation", "true");
    } else {
      formData.append("latitude", "");
      formData.append("longitude", "");
      formData.append("hasLocation", "false");
    }

    try {
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to process photo");
      }

      // Remember tripod and tags in localStorage
      if (tripod.trim()) {
        try {
          localStorage.setItem("lumenist_last_tripod", tripod.trim());
        } catch {}
      }

      setRecentTags((prev) => saveRecentTagsToStorage(tagsInput, prev));

      setPublishedResult(data);

      // Immediately refresh catalog, albums, and metadata so counts and selectors update without full reload
      try {
        await Promise.all([
          loadAlbums(),
          loadCatalog(1, "", "all", catalogPageSize),
          fetch("/api/admin/metadata")
            .then((res) => res.json())
            .then((d: MetadataResponse) => setMetadata(d))
            .catch(() => {}),
        ]);
        router.refresh();
      } catch (refreshErr) {
        console.warn("Post-upload refresh error:", refreshErr);
      }
    } catch (err: any) {
      setSubmitError(err.message || "Failed to upload photo");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMapCoordinatesChange = (lat: number, lon: number) => {
    setLatitude(lat);
    setLongitude(lon);
    setCoordInput(`${lat}, ${lon}`);
    setCoordError("");
    setCoordFeedback("Pin position selected from interactive map");
  };

  const handleCoordInputChange = (val: string) => {
    setCoordInput(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setLatitude(null);
      setLongitude(null);
      setCoordError("");
      setCoordFeedback("");
      return;
    }
    const parsed = parseCoordinates(val);
    if (parsed) {
      setLatitude(parsed.latitude);
      setLongitude(parsed.longitude);
      setCoordError("");
      setCoordFeedback(`Coordinates applied: ${parsed.latitude}, ${parsed.longitude}`);
    }
  };

  const handleApplyCoordinates = () => {
    const trimmed = coordInput.trim();
    if (!trimmed) {
      setLatitude(null);
      setLongitude(null);
      setCoordError("");
      setCoordFeedback("");
      return;
    }
    const parsed = parseCoordinates(coordInput);
    if (parsed) {
      setLatitude(parsed.latitude);
      setLongitude(parsed.longitude);
      setCoordInput(`${parsed.latitude}, ${parsed.longitude}`);
      setCoordError("");
      setCoordFeedback(`Coordinates applied: ${parsed.latitude}, ${parsed.longitude}`);
    } else {
      setCoordError("Unrecognized format. Enter as 'lat, lon' (e.g. 35.799292, -82.954774), DMS, or map URL.");
    }
  };

  const handleCoordInputBlur = () => {
    const trimmed = coordInput.trim();
    if (!trimmed) {
      setCoordError("");
      return;
    }
    const parsed = parseCoordinates(coordInput);
    if (parsed) {
      setLatitude(parsed.latitude);
      setLongitude(parsed.longitude);
      setCoordInput(`${parsed.latitude}, ${parsed.longitude}`);
      setCoordError("");
    } else {
      setCoordError("Unrecognized format. Enter as 'lat, lon' (e.g. 35.799292, -82.954774), DMS, or map URL.");
    }
  };

  const handleClearCoordinates = () => {
    setLatitude(null);
    setLongitude(null);
    setCoordInput("");
    setCoordError("");
    setCoordFeedback("");
  };

  const handleResetForm = () => {
    setSelectedFile(null);
    setImagePreviewUrl(null);
    setSelectedVideoFile(null);
    setSyncedVideoFilename("");
    setVideoEmbedUrl("");
    if (videoInputRef.current) videoInputRef.current.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";
    setPhotoID("");
    setIdSourceNote("");
    setTitle("");
    setDescription("");
    setLatitude(null);
    setLongitude(null);
    setCoordInput("");
    setCoordError("");
    setCoordFeedback("");
    setSelectedCategories([]);
    setTagsInput("");
    setDetectedCamera(null);
    setPublishedResult(null);
    setSubmitError("");
    setTouchedTitle(false);
    setTouchedPhotoID(false);
    setFullWidth("");
    setFullHeight("");
  };

  const handleAddSocialLink = () => {
    setSocialLinks((prev) => [...prev, { name: "", url: "" }]);
  };

  const handleUpdateSocialLink = (
    index: number,
    field: keyof SocialLink,
    value: string
  ) => {
    setSocialLinks((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveSocialLink = (index: number) => {
    setSocialLinks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsSuccess(false);

    try {
      const cleanedSocialLinks = socialLinks
        .map((link) => ({
          name: link.name.trim(),
          url: link.url.trim(),
        }))
        .filter((link) => link.url.length > 0);
      const payload: SiteSettings = {
        ...settings,
        socialLinks: cleanedSocialLinks,
        gearList: gearText.split("\n").map((s) => s.trim()).filter(Boolean),
        supportGearList: supportGearText.split("\n").map((s) => s.trim()).filter(Boolean),
      };
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setSettingsSuccess(true);
        if (data.settings) {
          setSettings(data.settings);
          setSocialLinks(getResolvedSocialLinks(data.settings));
        } else {
          setSocialLinks(cleanedSocialLinks);
        }
        // Apply theme variables immediately to active document
        const isLight = isLightModeActive(settings);
        document.documentElement.className = isLight ? "light" : "dark";
        document.documentElement.setAttribute(
          "data-theme",
          isLight ? "light" : "dark"
        );
        document.documentElement.style.setProperty(
          "--accent",
          settings.themeAccent
        );
        document.documentElement.style.setProperty(
          "--accent-light",
          settings.themeAccentLight
        );
        document.documentElement.style.setProperty(
          "--accent-dark",
          settings.themeAccentDark
        );
        document.documentElement.style.setProperty(
          "--background",
          settings.themeBackground || "#000000"
        );
        document.documentElement.style.setProperty(
          "--surface",
          settings.themeSurface || (isLight ? "#ffffff" : "#111111")
        );
        document.documentElement.style.setProperty(
          "--surface-border",
          settings.themeBorder || (isLight ? "#cbd5e1" : "#262626")
        );
        document.documentElement.style.setProperty(
          "--foreground",
          isLight ? "#0f172a" : "#f8fafc"
        );
        document.documentElement.style.setProperty(
          "--text-muted",
          isLight ? "#64748b" : "#94a3b8"
        );
        router.refresh();
        setTimeout(() => setSettingsSuccess(false), 3500);
      }
    } catch {
      alert("Failed to save settings");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeError("");
    setPasswordChangeSuccess("");

    if (!currentPasswordChange) {
      setPasswordChangeError("Please enter your current password");
      return;
    }
    if (newPasswordChange.length < 6) {
      setPasswordChangeError("New password must be at least 6 characters long");
      return;
    }
    if (newPasswordChange !== confirmPasswordChange) {
      setPasswordChangeError("New passwords do not match");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currentPasswordChange,
          newPassword: newPasswordChange,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to update password");
      }

      setPasswordChangeSuccess("Password updated successfully!");
      setCurrentPasswordChange("");
      setNewPasswordChange("");
      setConfirmPasswordChange("");
      setTimeout(() => setPasswordChangeSuccess(""), 5000);
    } catch (err: any) {
      setPasswordChangeError(err.message || "Failed to update password");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Loading state
  if (isAuthenticated === null) {
    return (
      <div className="py-24 text-center text-muted font-mono text-xs">
        Checking admin authentication...
      </div>
    );
  }

  // 1. Password Login View
  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 rounded-full bg-surface border border-surface-border text-accent mb-2">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-light text-foreground tracking-tight">
            Lumenist Admin
          </h1>
          <p className="text-xs text-muted">
            Enter your admin passphrase to manage and publish photographs.
          </p>
        </div>

        <form
          onSubmit={handleLogin}
          className="bg-surface border border-surface-border rounded-sm p-6 space-y-4 shadow-xl"
        >
          <div>
            <label className="block text-xs text-foreground font-medium mb-1.5">
              Admin Password
            </label>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="••••••••••••"
              required
              className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent"
            />
          </div>

          {authError && (
            <p className="text-xs text-red-400 font-medium">{authError}</p>
          )}

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-2.5 px-4 bg-accent text-accent-contrast font-semibold text-xs uppercase tracking-wider rounded hover:bg-accent-light transition-colors disabled:opacity-50 cursor-pointer shadow-md"
          >
            {isLoggingIn ? "Verifying..." : "Sign In"}
          </button>
        </form>
      </div>
    );
  }

  // All albums strictly alphabetical
  const displayedAlbums = metadata.albums.length > 0 ? metadata.albums : [];

  return (
    <div className="space-y-8 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Header & Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-border pb-4">
        <div>
          <Breadcrumbs
            items={[
              { label: "Admin", href: "/admin/upload" },
              {
                label:
                  activeTab === "upload"
                    ? "Upload Photo"
                    : activeTab === "manage"
                    ? "Manage Catalog"
                    : activeTab === "albums"
                    ? "Albums & Collections"
                    : "Site Settings",
              },
            ]}
          />
          <h1 className="text-2xl sm:text-3xl font-light text-foreground tracking-tight mt-1">
            {activeTab === "upload"
              ? "Publish Fine Art Photograph"
              : activeTab === "manage"
              ? "Manage & Delete Photographs"
              : activeTab === "albums"
              ? "Manage Albums & Collections"
              : "Studio & Site Settings"}
          </h1>
        </div>

        {/* Tab Buttons & Logout */}
        <div className="flex items-center space-x-2">
          <div className="flex items-center bg-surface border border-surface-border rounded-sm p-1 text-xs">
            <button
              onClick={() => setActiveTab("upload")}
              className={`px-3 py-1.5 rounded-sm transition-colors flex items-center space-x-1.5 ${
                activeTab === "upload"
                  ? "bg-surface-hover text-foreground font-medium shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
            <button
              onClick={() => setActiveTab("import")}
              className={`px-3 py-1.5 rounded-sm transition-colors flex items-center space-x-1.5 ${
                activeTab === "import"
                  ? "bg-surface-hover text-foreground font-medium shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Bulk Import</span>
            </button>
            <button
              onClick={() => setActiveTab("manage")}
              className={`px-3 py-1.5 rounded-sm transition-colors flex items-center space-x-1.5 ${
                activeTab === "manage"
                  ? "bg-surface-hover text-foreground font-medium shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Manage ({catalogTotal > 0 ? catalogTotal : "Catalog"})</span>
            </button>
            <button
              onClick={() => setActiveTab("albums")}
              className={`px-3 py-1.5 rounded-sm transition-colors flex items-center space-x-1.5 ${
                activeTab === "albums"
                  ? "bg-surface-hover text-foreground font-medium shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Albums ({adminAlbums.length > 0 ? adminAlbums.length : "Albums"})</span>
            </button>
            <button
              onClick={() => setActiveTab("settings")}
              className={`px-3 py-1.5 rounded-sm transition-colors flex items-center space-x-1.5 ${
                activeTab === "settings"
                  ? "bg-surface-hover text-foreground font-medium shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
          </div>

          <button
            onClick={handleLogout}
            title="Sign Out"
            className="p-2 bg-surface hover:bg-surface-hover border border-surface-border rounded-sm text-muted hover:text-red-400 hover:border-red-400/40 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TAB 1B: BULK IMPORT */}
      {activeTab === "import" && (
        <BulkImportPanel
          onImportComplete={() => {
            loadCatalog();
            loadAlbums();
          }}
        />
      )}

      {/* TAB 1: UPLOAD PHOTOGRAPH */}
      {activeTab === "upload" && (
        <>
          {/* Success Banner */}
          {publishedResult && (
            <div className="bg-surface border border-accent/40 rounded-sm p-6 space-y-4">
              <div className="flex items-center space-x-3 text-accent">
                <CheckCircle2 className="w-6 h-6 flex-shrink-0" />
                <div>
                  <h3 className="text-base font-medium text-foreground">
                    Photograph Published Successfully
                  </h3>
                  <p className="text-xs text-muted">
                    Photo ID:{" "}
                    <code className="text-accent font-mono">
                      {publishedResult.photoID}
                    </code>{" "}
                    is now cataloged, optimized, and mapped.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={publishedResult.url}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 bg-accent text-accent-contrast font-semibold text-xs rounded hover:bg-accent-light transition-colors shadow-sm"
                >
                  <span>View Published Work</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                <button
                  onClick={handleResetForm}
                  className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border text-foreground font-medium text-xs rounded transition-colors cursor-pointer"
                >
                  Upload Another Photograph
                </button>
              </div>
            </div>
          )}

          {!publishedResult && (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Upload Readiness & Quick-Jump Pointers Bar */}
              {(() => {
                const mediaReady = isMediaStepComplete();
                const mediaStepLabel = mediaType === "video" ? "Video Source" : "Photo File";
                const missingRequired = [
                  !mediaReady && { label: mediaStepLabel, ref: dropzoneRef },
                  !title.trim() && { label: "Title", ref: titleInputRef },
                  !photoID.trim() && { label: "Photo ID", ref: photoIdInputRef },
                ].filter(Boolean) as {
                  label: string;
                  ref: React.RefObject<HTMLElement | null>;
                }[];
                const allRequiredDone = missingRequired.length === 0;
                const tagCount = tagsInput
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean).length;

                return (
                  <div className="upload-card rounded-sm p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                        {allRequiredDone ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-500 font-semibold">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Ready to publish</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-accent font-semibold">
                            <AlertTriangle className="w-4 h-4" />
                            <span>
                              {missingRequired.length} required{" "}
                              {missingRequired.length === 1 ? "field" : "fields"}{" "}
                              left to fill
                            </span>
                          </span>
                        )}
                        <span className="text-[11px] text-muted hidden sm:inline">
                          &bull; Click any item below to jump straight to it
                        </span>
                      </div>
                      <span className="text-[11px] text-muted">
                        Empty fields have a{" "}
                        <span className="inline-block w-2 h-2 rounded-full bg-accent align-middle mx-0.5" />{" "}
                        left bar
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted mr-1">
                        Required:
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToField(dropzoneRef)}
                        className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                          mediaReady
                            ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-500 font-medium"
                            : "border-accent bg-accent/15 text-foreground font-semibold hover:bg-accent/25"
                        }`}
                      >
                        {mediaReady ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-accent" />
                        )}
                        <span>1. {mediaStepLabel}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => jumpToField(titleInputRef)}
                        className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                          title.trim()
                            ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-500 font-medium"
                            : "border-accent bg-accent/15 text-foreground font-semibold hover:bg-accent/25"
                        }`}
                      >
                        {title.trim() ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-accent" />
                        )}
                        <span>2. Title</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => jumpToField(photoIdInputRef)}
                        className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                          photoID.trim()
                            ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-500 font-medium"
                            : "border-accent bg-accent/15 text-foreground font-semibold hover:bg-accent/25"
                        }`}
                      >
                        {photoID.trim() ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-accent" />
                        )}
                        <span>3. Photo ID</span>
                      </button>

                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted ml-2 mr-1">
                        Optional:
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToField(descriptionInputRef)}
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border transition-colors cursor-pointer ${
                          description.trim()
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                            : "border-surface-border bg-surface-hover/50 text-muted hover:text-foreground hover:border-accent/50"
                        }`}
                      >
                        {description.trim() && (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        <span>Description</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToField(albumsSectionRef)}
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border transition-colors cursor-pointer ${
                          selectedCategories.length > 0
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                            : "border-surface-border bg-surface-hover/50 text-muted hover:text-foreground hover:border-accent/50"
                        }`}
                      >
                        {selectedCategories.length > 0 && (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        <span>
                          Albums
                          {selectedCategories.length > 0
                            ? ` (${selectedCategories.length})`
                            : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToField(tagsInputRef)}
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border transition-colors cursor-pointer ${
                          tagCount > 0
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                            : "border-surface-border bg-surface-hover/50 text-muted hover:text-foreground hover:border-accent/50"
                        }`}
                      >
                        {tagCount > 0 && <CheckCircle2 className="w-3 h-3" />}
                        <span>Tags{tagCount > 0 ? ` (${tagCount})` : ""}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToField(locationSectionRef)}
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border transition-colors cursor-pointer ${
                          latitude !== null && longitude !== null
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                            : "border-surface-border bg-surface-hover/50 text-muted hover:text-foreground hover:border-accent/50"
                        }`}
                      >
                        {latitude !== null && longitude !== null && (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        <span>Location</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Media Type Selector */}
              <div className="upload-card rounded-sm p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Media Type
                  </span>
                  <span className="text-[11px] text-muted">
                    Upload still photographs, self-hosted videos, or YouTube / Vimeo embeds
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMediaType("photo");
                      setSubmitError("");
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded border text-xs font-medium transition-colors cursor-pointer ${
                      mediaType === "photo"
                        ? "border-accent bg-accent/15 text-foreground"
                        : "border-surface-border bg-surface hover:border-accent/50 text-muted hover:text-foreground"
                    }`}
                  >
                    <ImageIcon className="w-4 h-4 text-accent" />
                    <span>Photograph (JPG, PNG, WebP…)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaType("video");
                      setVideoMode("self-hosted");
                      setSubmitError("");
                      if (!photoID.trim()) {
                        const now = new Date();
                        const pad = (n: number) => String(n).padStart(2, "0");
                        setPhotoID(
                          `v${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
                        );
                        setIdSourceNote("Generated video ID");
                      }
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded border text-xs font-medium transition-colors cursor-pointer ${
                      mediaType === "video" && videoMode === "self-hosted"
                        ? "border-accent bg-accent/15 text-foreground"
                        : "border-surface-border bg-surface hover:border-accent/50 text-muted hover:text-foreground"
                    }`}
                  >
                    <Film className="w-4 h-4 text-accent" />
                    <span>Video (Self-Hosted MP4/WebM)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaType("video");
                      setVideoMode("embed");
                      setSubmitError("");
                      if (!photoID.trim()) {
                        const now = new Date();
                        const pad = (n: number) => String(n).padStart(2, "0");
                        setPhotoID(
                          `v${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
                        );
                        setIdSourceNote("Generated video ID");
                      }
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded border text-xs font-medium transition-colors cursor-pointer ${
                      mediaType === "video" && videoMode === "embed"
                        ? "border-accent bg-accent/15 text-foreground"
                        : "border-surface-border bg-surface hover:border-accent/50 text-muted hover:text-foreground"
                    }`}
                  >
                    <Link2 className="w-4 h-4 text-accent" />
                    <span>Video (YouTube / Vimeo)</span>
                  </button>
                </div>
              </div>

              {/* Video Source Panel (when Video mode is selected) */}
              {mediaType === "video" && videoMode === "embed" && (
                <div
                  ref={dropzoneRef}
                  className="upload-card rounded-sm p-5 space-y-3 border border-accent/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-accent" />
                      Step 1 &mdash; YouTube or Vimeo Video URL
                    </span>
                    {parseVideoEmbed(videoEmbedUrl) ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/40">
                        <CheckCircle2 className="w-3 h-3" />
                        {parseVideoEmbed(videoEmbedUrl)?.provider === "youtube" ? "YouTube Detected" : "Vimeo Detected"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/20 text-accent border border-accent/50">
                        Required
                      </span>
                    )}
                  </div>
                  <input
                    type="url"
                    value={videoEmbedUrl}
                    onChange={(e) => setVideoEmbedUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                    className="w-full bg-surface border border-surface-border rounded px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-accent"
                  />
                  <p className="text-xs text-muted">
                    Supports YouTube (<code className="font-mono">youtube.com</code>, <code className="font-mono">youtu.be</code>, Shorts) and Vimeo links. For YouTube videos, a poster thumbnail is fetched automatically if you leave the custom poster image below blank.
                  </p>
                </div>
              )}

              {mediaType === "video" && videoMode === "self-hosted" && (
                <div
                  ref={dropzoneRef}
                  className="upload-card rounded-sm p-5 space-y-4 border border-accent/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-accent" />
                      Step 1 &mdash; Self-Hosted Video File
                    </span>
                    {selectedVideoFile || syncedVideoFilename.trim() ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/40">
                        <CheckCircle2 className="w-3 h-3" />
                        Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/20 text-accent border border-accent/50">
                        Required
                      </span>
                    )}
                  </div>

                  {/* Direct browser upload for smaller clips */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept={VIDEO_ACCEPT_ATTR}
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          handleVideoFileSelect(e.target.files[0]);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border hover:border-accent text-foreground text-xs font-medium rounded transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-accent" />
                      <span>
                        {selectedVideoFile
                          ? `Selected: ${selectedVideoFile.name} (${(selectedVideoFile.size / 1024 / 1024).toFixed(1)} MB)`
                          : "Choose Video File (.mp4, .webm, .mov)"}
                      </span>
                    </button>
                    {selectedVideoFile && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVideoFile(null);
                          if (videoInputRef.current) videoInputRef.current.value = "";
                        }}
                        className="text-xs text-muted hover:text-red-400 transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Or reference an already-synced large video file */}
                  <div className="space-y-1.5 pt-2 border-t border-surface-border/60">
                    <label className="block text-xs font-medium text-foreground">
                      Or reference a large video already synced via CLI / rsync
                    </label>
                    <input
                      type="text"
                      value={syncedVideoFilename}
                      onChange={(e) => {
                        setSyncedVideoFilename(e.target.value);
                        if (e.target.value.trim()) setSelectedVideoFile(null);
                      }}
                      placeholder={`e.g. ${photoID || "v20261121103000"}.mp4`}
                      className="w-full sm:w-80 bg-surface border border-surface-border rounded px-3 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-accent"
                    />
                    <p className="text-[11px] text-muted">
                      Enter just the filename placed in <code className="font-mono">photos/{captureDate ? new Date(captureDate).getFullYear() : new Date().getFullYear()}/</code>.
                    </p>
                  </div>

                  {/* Generic CLI Upload & Optimization Script Helper */}
                  {(() => {
                    const scriptYear = captureDate && !isNaN(new Date(captureDate).getTime())
                      ? new Date(captureDate).getFullYear()
                      : new Date().getFullYear();
                    const cliScript = buildGenericVideoCliScript({
                      photoID: photoID.trim() || undefined,
                      year: scriptYear,
                    });
                    return (
                      <div className="rounded border border-surface-border bg-black/40 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-accent flex items-center gap-1.5">
                            <Terminal className="w-3.5 h-3.5" />
                            Generic CLI Helper (For Large Videos)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(cliScript);
                              setCopiedCliScript(true);
                              setTimeout(() => setCopiedCliScript(false), 2000);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded bg-surface hover:bg-surface-hover border border-surface-border text-foreground transition-colors cursor-pointer"
                          >
                            {copiedCliScript ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-accent" />
                                <span>Copy Script</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-[11px] text-muted">
                          For videos larger than your reverse proxy&apos;s upload limit (e.g. Nginx/Cloudflare), optimize with <code className="font-mono">ffmpeg</code> and sync directly with <code className="font-mono">rsync</code>:
                        </p>
                        <pre className="text-[11px] leading-relaxed font-mono text-gray-200 bg-black/60 border border-white/10 rounded p-3 overflow-x-auto select-text">
                          {cliScript}
                        </pre>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* File Dropzone (Main Image for Photo mode, Poster Image for Video mode) */}
              <div
                ref={mediaType === "photo" ? dropzoneRef : undefined}
                role="button"
                tabIndex={0}
                aria-label={mediaType === "video" ? "Upload video poster image (optional for YouTube or ffmpeg)" : "Upload photograph (required)"}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.[0]) {
                    handleFileSelect(e.dataTransfer.files[0]);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`relative border-2 border-dashed rounded-sm p-8 text-center cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isDragging
                    ? "border-accent bg-accent/10 scale-[1.005]"
                    : selectedFile
                    ? "border-emerald-500/60 bg-surface hover:border-accent"
                    : mediaType === "video"
                    ? "border-surface-border bg-surface hover:border-accent"
                    : "border-accent/75 bg-accent/[0.04] hover:border-accent hover:bg-accent/[0.08]"
                }`}
              >
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {mediaType === "video"
                      ? "Poster / Cover Image (For Gallery Grids & Map)"
                      : "Step 1 \u2014 Photograph File"}
                  </span>
                  {selectedFile ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/40">
                      <CheckCircle2 className="w-3 h-3" />
                      Selected
                    </span>
                  ) : mediaType === "video" ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-surface-hover text-muted border border-surface-border">
                      {videoMode === "embed" ? "Auto for YouTube / Optional" : "Optional if ffmpeg or CLI poster exists"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/20 text-accent border border-accent/50">
                      Required
                    </span>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={IMAGE_ACCEPT_ATTR}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleFileSelect(e.target.files[0]);
                    }
                  }}
                />

                {imagePreviewUrl ? (
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-6 pt-4">
                    <div className="w-48 aspect-[3/2] bg-surface-hover/50 dark:bg-black rounded overflow-hidden border border-surface-border shadow-lg">
                      <img
                        src={imagePreviewUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="text-left space-y-1 text-xs">
                      <p className="text-foreground font-medium text-sm">
                        {selectedFile?.name}
                      </p>
                      <p className="text-muted">
                        Size:{" "}
                        {((selectedFile?.size || 0) / 1024 / 1024).toFixed(2)}{" "}
                        MB
                      </p>
                      <p className="text-accent flex items-center space-x-1 pt-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          Click or drop another image to replace
                        </span>
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 py-6 pt-8">
                    <div className="inline-flex p-4 rounded-full bg-surface border border-accent/50 text-accent">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm text-foreground font-medium">
                        {mediaType === "video"
                          ? "Drag and drop a poster image here, or click to browse"
                          : "Drag and drop your image here, or click to browse"}
                      </p>
                      <p className="text-xs text-muted pt-1">
                        Supports common image formats (.jpg, .jpeg, .png, .webp, .avif, .gif, .tiff).
                        EXIF, GPS, and optical specs are extracted automatically when present.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Detected Technical Details Badge */}
              {detectedCamera && (
                <div className="upload-card rounded-sm p-4 text-xs space-y-2">
                  <div className="flex items-center space-x-2 text-accent font-medium uppercase tracking-wider text-[11px]">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Auto-Detected Technical Metadata</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-foreground">
                    <div>
                      <span className="text-muted block text-[10px]">
                        Camera
                      </span>
                      <span>
                        {detectedCamera.make} {detectedCamera.model || "Unknown"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px]">Lens</span>
                      <span className="truncate block">
                        {detectedCamera.lens || "Not recorded"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px]">
                        Exposure
                      </span>
                      <span>
                        {detectedCamera.focalLength || ""} &bull;{" "}
                        {detectedCamera.aperture || ""} &bull;{" "}
                        {detectedCamera.shutter || ""}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px]">
                        Sensitivity
                      </span>
                      <span>
                        {detectedCamera.iso || "ISO -"} &bull;{" "}
                        {detectedCamera.exposureComp || "0 Ev"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Title & Description */}
              <div className="space-y-5 upload-card p-6 rounded-sm">
                <div className="flex items-center justify-between border-b border-surface-border pb-2.5">
                  <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Step 2 &mdash; Core Details
                  </span>
                  <span className="text-[11px] text-muted">
                    Title &amp; Photo ID are required
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="upload-title"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Photograph Title{" "}
                      <span className="text-accent" aria-hidden="true">
                        *
                      </span>
                    </label>
                    {title.trim() ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/40">
                        <CheckCircle2 className="w-3 h-3" />
                        Filled
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/20 text-accent border border-accent/50">
                        Required
                      </span>
                    )}
                  </div>
                  <input
                    ref={titleInputRef}
                    id="upload-title"
                    name="title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onBlur={() => setTouchedTitle(true)}
                    onInvalid={() => setTouchedTitle(true)}
                    placeholder="e.g. Mingus Mill in Autumn"
                    required
                    data-needs-attention={!title.trim()}
                    aria-invalid={touchedTitle && !title.trim() ? "true" : "false"}
                    aria-describedby={
                      touchedTitle && !title.trim()
                        ? "upload-title-error"
                        : undefined
                    }
                    className="upload-field-input w-full rounded px-3 py-2.5 text-sm text-foreground"
                  />
                  {touchedTitle && !title.trim() && (
                    <p
                      id="upload-title-error"
                      className="text-xs text-red-500 font-medium"
                    >
                      Please enter a title for this photograph.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="upload-description"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Narrative Story / Description
                    </label>
                    <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border border-surface-border text-muted">
                      {description.trim() ? "Added" : "Optional"}
                    </span>
                  </div>
                  <textarea
                    ref={descriptionInputRef}
                    id="upload-description"
                    name="description"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the atmosphere, historical context, geology, or optical technique..."
                    data-needs-attention={!description.trim()}
                    className="upload-field-input w-full rounded px-3 py-2.5 text-xs text-foreground leading-relaxed"
                  />
                </div>

                {/* Photo ID & Capture Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="upload-photo-id"
                        className="block text-xs font-semibold text-foreground font-mono"
                      >
                        Photo ID{" "}
                        <span className="text-accent" aria-hidden="true">
                          *
                        </span>
                      </label>
                      {photoID.trim() ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/40">
                          <CheckCircle2 className="w-3 h-3" />
                          {idSourceNote && idSourceNote !== "Custom entry"
                            ? "Auto-filled"
                            : "Set"}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/20 text-accent border border-accent/50">
                          Required
                        </span>
                      )}
                    </div>
                    <input
                      ref={photoIdInputRef}
                      id="upload-photo-id"
                      name="photoID"
                      type="text"
                      value={photoID}
                      onChange={(e) => {
                        setPhotoID(e.target.value);
                        setIdSourceNote("Custom entry");
                      }}
                      onBlur={() => setTouchedPhotoID(true)}
                      onInvalid={() => setTouchedPhotoID(true)}
                      placeholder="Auto-filled on file select (e.g. d20261027151131)"
                      required
                      data-needs-attention={!photoID.trim()}
                      aria-invalid={
                        touchedPhotoID && !photoID.trim() ? "true" : "false"
                      }
                      aria-describedby={
                        touchedPhotoID && !photoID.trim()
                          ? "upload-photo-id-error"
                          : undefined
                      }
                      className="upload-field-input w-full rounded px-3 py-2 text-xs font-mono text-accent"
                    />
                    {touchedPhotoID && !photoID.trim() && (
                      <p
                        id="upload-photo-id-error"
                        className="text-xs text-red-500 font-medium"
                      >
                        Please enter a Photo ID (or select a JPEG to auto-fill).
                      </p>
                    )}
                    {idSourceNote && (
                      <p className="text-[11px] text-muted flex items-center space-x-1">
                        <Sparkles className="w-3 h-3 text-accent" />
                        <span>{idSourceNote}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="upload-capture-date"
                        className="block text-xs font-semibold text-foreground"
                      >
                        Capture Date &amp; Time
                      </label>
                      <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border border-surface-border text-muted">
                        {captureDate ? "Set" : "Optional"}
                      </span>
                    </div>
                    <input
                      id="upload-capture-date"
                      name="captureDate"
                      type="datetime-local"
                      step="1"
                      value={captureDate}
                      onChange={(e) => setCaptureDate(e.target.value)}
                      data-needs-attention={!captureDate}
                      className="upload-field-input w-full rounded px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                </div>

                {/* Creation Date & Time (Year, Month, Day, Hour, Minute, Second) */}
                <div className="space-y-3 pt-4 border-t border-surface-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <Clock className="w-3.5 h-3.5 text-accent" />
                        <span className="text-xs font-semibold text-foreground">
                          Creation Date &amp; Time
                        </span>
                        <span className="text-[11px] text-muted font-normal">
                          (Pre-filled &bull; determines &ldquo;Recently Added&rdquo; sort order)
                        </span>
                      </div>
                      <p className="text-[11px] text-muted mt-0.5">
                        Set creation date by year, month, day, hour, minute, and second.
                      </p>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={setCreationToNow}
                        className="px-2.5 py-1 text-[11px] bg-surface-hover hover:bg-surface-border text-foreground rounded border border-surface-border cursor-pointer transition-colors"
                        title="Reset creation date to current date and time"
                      >
                        Now
                      </button>
                      {captureDate && (
                        <button
                          type="button"
                          onClick={setCreationToCapture}
                          className="px-2.5 py-1 text-[11px] bg-surface-hover hover:bg-surface-border text-muted hover:text-foreground rounded border border-surface-border cursor-pointer transition-colors"
                          title="Copy from Capture Date & Time"
                        >
                          Use Capture Time
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 6 Individual inputs: Year, Month, Day, Hour, Minute, Second */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    <div>
                      <label
                        htmlFor="upload-created-year"
                        className="block text-[10px] text-muted uppercase font-mono mb-1"
                      >
                        Year
                      </label>
                      <input
                        id="upload-created-year"
                        type="number"
                        min="1970"
                        max="2100"
                        value={createdYear}
                        onChange={(e) =>
                          updateCreationParts(
                            e.target.value,
                            createdMonth,
                            createdDay,
                            createdHour,
                            createdMinute,
                            createdSecond
                          )
                        }
                        className="upload-field-input w-full rounded px-2.5 py-1.5 text-xs text-center font-mono text-foreground"
                        placeholder="YYYY"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="upload-created-month"
                        className="block text-[10px] text-muted uppercase font-mono mb-1"
                      >
                        Month (1-12)
                      </label>
                      <input
                        id="upload-created-month"
                        type="number"
                        min="1"
                        max="12"
                        value={createdMonth}
                        onChange={(e) =>
                          updateCreationParts(
                            createdYear,
                            e.target.value,
                            createdDay,
                            createdHour,
                            createdMinute,
                            createdSecond
                          )
                        }
                        className="upload-field-input w-full rounded px-2.5 py-1.5 text-xs text-center font-mono text-foreground"
                        placeholder="MM"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="upload-created-day"
                        className="block text-[10px] text-muted uppercase font-mono mb-1"
                      >
                        Day (1-31)
                      </label>
                      <input
                        id="upload-created-day"
                        type="number"
                        min="1"
                        max="31"
                        value={createdDay}
                        onChange={(e) =>
                          updateCreationParts(
                            createdYear,
                            createdMonth,
                            e.target.value,
                            createdHour,
                            createdMinute,
                            createdSecond
                          )
                        }
                        className="upload-field-input w-full rounded px-2.5 py-1.5 text-xs text-center font-mono text-foreground"
                        placeholder="DD"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="upload-created-hour"
                        className="block text-[10px] text-muted uppercase font-mono mb-1"
                      >
                        Hour (0-23)
                      </label>
                      <input
                        id="upload-created-hour"
                        type="number"
                        min="0"
                        max="23"
                        value={createdHour}
                        onChange={(e) =>
                          updateCreationParts(
                            createdYear,
                            createdMonth,
                            createdDay,
                            e.target.value,
                            createdMinute,
                            createdSecond
                          )
                        }
                        className="upload-field-input w-full rounded px-2.5 py-1.5 text-xs text-center font-mono text-foreground"
                        placeholder="HH"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="upload-created-minute"
                        className="block text-[10px] text-muted uppercase font-mono mb-1"
                      >
                        Minute (0-59)
                      </label>
                      <input
                        id="upload-created-minute"
                        type="number"
                        min="0"
                        max="59"
                        value={createdMinute}
                        onChange={(e) =>
                          updateCreationParts(
                            createdYear,
                            createdMonth,
                            createdDay,
                            createdHour,
                            e.target.value,
                            createdSecond
                          )
                        }
                        className="upload-field-input w-full rounded px-2.5 py-1.5 text-xs text-center font-mono text-foreground"
                        placeholder="MM"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="upload-created-second"
                        className="block text-[10px] text-muted uppercase font-mono mb-1"
                      >
                        Second (0-59)
                      </label>
                      <input
                        id="upload-created-second"
                        type="number"
                        min="0"
                        max="59"
                        value={createdSecond}
                        onChange={(e) =>
                          updateCreationParts(
                            createdYear,
                            createdMonth,
                            createdDay,
                            createdHour,
                            createdMinute,
                            e.target.value
                          )
                        }
                        className="upload-field-input w-full rounded px-2.5 py-1.5 text-xs text-center font-mono text-foreground"
                        placeholder="SS"
                      />
                    </div>
                  </div>

                  {/* Datetime picker fallback + formatted YYYYMMDDHHMMSS indicator */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                    <div className="flex items-center space-x-2">
                      <input
                        type="datetime-local"
                        step="1"
                        value={createdDate}
                        onChange={(e) => handleCreatedDateChange(e.target.value)}
                        aria-label="Creation date and time calendar picker"
                        className="upload-field-input rounded px-2.5 py-1 text-xs text-foreground cursor-pointer"
                      />
                      <span className="text-[11px] text-muted hidden sm:inline">
                        Calendar picker
                      </span>
                    </div>
                    <span className="text-[11px] text-muted font-mono">
                      Timestamp:{" "}
                      <span className="text-accent font-semibold">
                        {createdYear}
                        {createdMonth.padStart(2, "0")}
                        {createdDay.padStart(2, "0")}
                        {createdHour.padStart(2, "0")}
                        {createdMinute.padStart(2, "0")}
                        {createdSecond.padStart(2, "0")}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Curated Albums (STRICTLY ALPHABETICAL) */}
              <div
                ref={albumsSectionRef}
                tabIndex={-1}
                className="space-y-3 upload-card p-6 rounded-sm focus:outline-none"
              >
                <div className="flex items-center justify-between border-b border-surface-border pb-2">
                  <div className="flex items-center space-x-2 text-xs font-semibold text-foreground uppercase tracking-wider">
                    <Folder className="w-3.5 h-3.5 text-accent" />
                    <span>Step 3 &mdash; Curated Albums (Alphabetical)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted">
                      {selectedCategories.length} selected
                    </span>
                    <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border border-surface-border text-muted">
                      Optional
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  {displayedAlbums.map((cat) => {
                    const isSelected = selectedCategories.includes(cat);
                    return (
                      <button
                        type="button"
                        key={cat}
                        onClick={() => toggleCategory(cat)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-accent/20 border-accent text-accent font-medium shadow-sm"
                            : "bg-surface hover:bg-surface-hover border-muted/50 text-foreground/80 hover:text-foreground hover:border-accent/60"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Add Custom Album */}
                <div className="flex items-center space-x-2 pt-3">
                  <input
                    id="upload-new-album"
                    type="text"
                    value={newCategoryInput}
                    onChange={(e) => setNewCategoryInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomCategory();
                      }
                    }}
                    placeholder="Add new album name..."
                    aria-label="Add new album name"
                    className="upload-field-input flex-1 rounded px-3 py-1.5 text-xs text-foreground"
                  />
                  <button
                    type="button"
                    onClick={addCustomCategory}
                    className="px-3 py-1.5 bg-surface hover:bg-surface-hover border border-muted/50 rounded text-xs text-foreground hover:text-accent hover:border-accent transition-colors cursor-pointer"
                  >
                    + Add Album
                  </button>
                </div>
              </div>

              {/* Tags with Memory & Fast Popup Tray */}
              <div className="space-y-3 upload-card p-6 rounded-sm">
                <TagInputWithTray
                  headerVariant="upload-step"
                  label="Step 4 — Keywords & Tags"
                  inputId="upload-tags"
                  inputRef={tagsInputRef}
                  value={tagsInput}
                  onChange={setTagsInput}
                  allTags={metadata.allTags}
                  popularTags={metadata.popularTags}
                  recentTags={recentTags}
                  needsAttention={!tagsInput.trim()}
                  inputClassName="upload-field-input w-full rounded px-3 py-2 text-xs text-foreground"
                />
              </div>

              {/* Tripod & Availability */}
              <div className="space-y-4 upload-card p-6 rounded-sm">
                <div className="flex items-center justify-between border-b border-surface-border pb-2">
                  <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Step 5 &mdash; Support Gear &amp; Print Availability
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border border-surface-border text-muted">
                    Optional / Defaults Set
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Tripod Setup with Memory */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="upload-tripod"
                        className="block text-xs font-semibold text-foreground"
                      >
                        Tripod Setup
                      </label>
                      <span className="text-[10px] text-muted">
                        Remembers last used
                      </span>
                    </div>
                    <input
                      id="upload-tripod"
                      name="tripod"
                      type="text"
                      list="tripod-list"
                      value={tripod}
                      onChange={(e) => setTripod(e.target.value)}
                      placeholder="e.g. Manfrotto Befree GT XPRO Carbon, 496 ball head, or None"
                      data-needs-attention={!tripod.trim()}
                      className="upload-field-input w-full rounded px-3 py-2 text-xs text-foreground"
                    />
                    <datalist id="tripod-list">
                      {metadata.commonTripods.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[
                        "None",
                        "Manfrotto Befree GT XPRO Carbon, 496 ball head",
                        "Gitzo GT3542XLS, Really Right Stuff BH-55",
                      ].map((opt) => (
                        <button
                          type="button"
                          key={opt}
                          onClick={() => setTripod(opt)}
                          className={`text-[11px] px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                            tripod === opt
                              ? "bg-accent/20 border-accent text-accent font-medium shadow-sm"
                              : "bg-surface hover:bg-surface-hover border-muted/50 text-muted hover:text-foreground"
                          }`}
                        >
                          {opt.includes(",") ? opt.split(",")[0] : opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Print Availability */}
                  <div className="space-y-2">
                    <label
                      htmlFor="upload-availability"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Print Order Availability
                    </label>
                    <select
                      id="upload-availability"
                      name="availability"
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                      className="upload-field-input w-full rounded px-3 py-2 text-xs text-foreground cursor-pointer"
                    >
                      <option value="Available for Order">
                        Available for Order
                      </option>
                      <option value="Special Edition / By Request">
                        Special Edition / By Request
                      </option>
                      <option value="Archive Only / Not for Sale">
                        Archive Only / Not for Sale
                      </option>
                    </select>
                  </div>

                  {/* Full-Size Resolution (Optional) */}
                  <div className="space-y-2 md:col-span-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-foreground">
                        Full-Size Master Resolution (px, optional)
                      </label>
                      {(() => {
                        const fw = parseInt(fullWidth, 10);
                        const fh = parseInt(fullHeight, 10);
                        if (!isNaN(fw) && fw > 0 && !isNaN(fh) && fh > 0) {
                          return (
                            <span className="text-xs font-mono text-accent">
                              {((fw * fh) / 1_000_000).toFixed(1)} MP
                            </span>
                          );
                        }
                        return (
                          <span className="text-[11px] text-muted">
                            Auto-captured if uploading a file larger than {settings.maxUploadDimension || 1600}px
                          </span>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-2 max-w-sm">
                      <input
                        type="number"
                        min={1}
                        value={fullWidth}
                        onChange={(e) => setFullWidth(e.target.value)}
                        placeholder="Width (e.g. 9504)"
                        className="upload-field-input w-full rounded px-3 py-2 text-xs text-foreground placeholder-muted"
                      />
                      <span className="text-xs text-muted">×</span>
                      <input
                        type="number"
                        min={1}
                        value={fullHeight}
                        onChange={(e) => setFullHeight(e.target.value)}
                        placeholder="Height (e.g. 6336)"
                        className="upload-field-input w-full rounded px-3 py-2 text-xs text-foreground placeholder-muted"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Geographic Location & Coordinates */}
              <div
                ref={locationSectionRef}
                tabIndex={-1}
                className="space-y-4 upload-card p-6 rounded-sm focus:outline-none"
              >
                <div className="flex items-center justify-between border-b border-surface-border pb-2.5">
                  <div className="flex items-center space-x-2 text-xs font-semibold text-foreground uppercase tracking-wider">
                    <MapPin className="w-3.5 h-3.5 text-accent" />
                    <span>Step 6 &mdash; Geographic Location &amp; Coordinates</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {latitude !== null && longitude !== null ? (
                      <span className="text-xs font-mono text-accent font-medium">
                        {latitude.toFixed(6)}, {longitude.toFixed(6)}
                      </span>
                    ) : (
                      <span className="text-xs text-muted">
                        No coordinates set
                      </span>
                    )}
                    <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border border-surface-border text-muted">
                      Optional
                    </span>
                  </div>
                </div>

                <p className="text-xs text-muted leading-relaxed">
                  Enter coordinates manually, paste from Google Maps or GPS, or click anywhere on the map to position or refine the pin.
                </p>

                {/* Unified Coordinates Input */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="upload-coordinates"
                    className="block text-[11px] font-semibold text-muted uppercase tracking-wider"
                  >
                    Coordinates (e.g. 35.799292, -82.954774 or 35°47&apos;57&quot;N 82°57&apos;17&quot;W)
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Compass className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="upload-coordinates"
                        name="coordinates"
                        type="text"
                        value={coordInput}
                        onChange={(e) => handleCoordInputChange(e.target.value)}
                        onBlur={handleCoordInputBlur}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleApplyCoordinates();
                          }
                        }}
                        placeholder="Enter or paste coordinates (lat, lon, DMS, or Google Maps URL)..."
                        data-needs-attention={!coordInput.trim() && latitude === null}
                        className="upload-field-input w-full pl-9 pr-3 py-2 rounded text-xs font-mono text-foreground placeholder-muted"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyCoordinates}
                      className="px-3.5 py-2 bg-surface hover:bg-surface-hover border border-muted/50 hover:border-accent text-foreground text-xs rounded font-medium transition-colors flex-shrink-0 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {/* Validation and feedback messages */}
                {coordError && (
                  <p className="text-xs text-red-400 font-medium">
                    {coordError}
                  </p>
                )}

                {coordFeedback && !coordError && (
                  <p className="text-xs text-accent flex items-center space-x-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{coordFeedback}</span>
                  </p>
                )}

                {/* Interactive Map Picker */}
                <AdminMapPicker
                  latitude={latitude}
                  longitude={longitude}
                  onChange={handleMapCoordinatesChange}
                />

                {/* Actions row: Clear, External Google Maps Link, DMS display */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {latitude !== null && longitude !== null ? (
                    <div className="flex items-center space-x-3">
                      <button
                        type="button"
                        onClick={handleClearCoordinates}
                        className="text-xs text-muted hover:text-red-400 transition-colors cursor-pointer"
                      >
                        Clear coordinates
                      </button>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 text-xs text-accent hover:underline"
                        title="Verify location on Google Maps satellite / terrain"
                      >
                        <span>Open in Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ) : (
                    <span className="text-xs text-muted italic">
                      Tip: Paste from Google Maps (lat, lon) or right-click map pin
                    </span>
                  )}

                  {latitude !== null && longitude !== null && (
                    <span className="text-[11px] font-mono text-muted">
                      {formatDMS(latitude, longitude)}
                    </span>
                  )}
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-4 bg-red-950/40 border border-red-800 rounded text-red-300 text-xs flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 text-red-400" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Submit Button & Live Readiness Summary */}
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  onClick={(e) => {
                    if (!isMediaStepComplete()) {
                      e.preventDefault();
                      setSubmitError(
                        mediaType === "video"
                          ? videoMode === "embed"
                            ? "Please enter a valid YouTube or Vimeo URL first."
                            : "Please choose a video file or enter a CLI-synced video filename first."
                          : "Please choose an image file to upload first."
                      );
                      jumpToField(dropzoneRef);
                    }
                  }}
                  className="w-full sm:w-auto px-8 py-3.5 bg-accent text-accent-contrast font-semibold text-xs uppercase tracking-wider rounded hover:bg-accent-light transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg cursor-pointer"
                >
                  {isSubmitting
                    ? mediaType === "video"
                      ? "Publishing Video & Writing Records..."
                      : "Publishing Photograph & Writing Records..."
                    : mediaType === "video"
                    ? "Publish Video"
                    : "Publish Photograph"}
                </button>
                {(() => {
                  const remaining = [
                    !isMediaStepComplete() && (mediaType === "video" ? "Video Source" : "Photo File"),
                    !title.trim() && "Title",
                    !photoID.trim() && "Photo ID",
                  ].filter(Boolean) as string[];
                  return remaining.length > 0 ? (
                    <span className="text-xs text-muted">
                      Still needed:{" "}
                      <span className="text-foreground font-medium">
                        {remaining.join(", ")}
                      </span>
                    </span>
                  ) : (
                    <span className="text-xs text-emerald-500 font-medium inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      All required fields complete
                    </span>
                  );
                })()}
              </div>
            </form>
          )}
        </>
      )}

      {/* TAB 2: MANAGE & DELETE CATALOG */}
      {activeTab === "manage" && (
        <div className="space-y-6">
          {/* Notification banners */}
          {deleteSuccessMsg && (
            <div className="p-4 bg-emerald-950/40 border border-emerald-700 rounded text-emerald-300 text-xs flex items-center space-x-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>{deleteSuccessMsg}</span>
            </div>
          )}

          {bulkStatusMsg && (
            <div
              className={`p-4 border rounded text-xs flex items-center space-x-2 animate-in fade-in ${
                bulkStatusMsg.type === "success"
                  ? "bg-emerald-950/40 border-emerald-700 text-emerald-300"
                  : "bg-red-950/40 border-red-700 text-red-300"
              }`}
            >
              {bulkStatusMsg.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
              )}
              <span>{bulkStatusMsg.text}</span>
            </div>
          )}

          {/* Search, Album Filter, & Page Size Bar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-surface border border-surface-border p-4 rounded-sm">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search catalog by title, photo ID (e.g. test, d2026...), tag, or year..."
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                className="w-full pl-10 pr-9 py-2 bg-surface border border-surface-border rounded-sm text-xs text-foreground placeholder-muted focus:outline-none focus:border-accent"
              />
              {catalogSearch && (
                <button
                  type="button"
                  onClick={() => setCatalogSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Album Filter */}
            <div className="flex items-center space-x-2">
              <label className="text-xs text-muted flex items-center space-x-1 flex-shrink-0">
                <Filter className="w-3 h-3 text-accent" />
                <span className="hidden sm:inline">Album:</span>
              </label>
              <select
                value={catalogAlbumFilter}
                onChange={(e) => {
                  setCatalogAlbumFilter(e.target.value);
                  setCatalogPage(1);
                }}
                className="bg-surface border border-surface-border text-xs rounded px-2.5 py-2 text-foreground focus:outline-none focus:border-accent max-w-[200px] truncate cursor-pointer"
              >
                <option value="all">All Albums ({catalogTotal})</option>
                {unassignedPhotoCount > 0 && (
                  <option value="__only_all__">
                    Only in &quot;All&quot; ({unassignedPhotoCount})
                  </option>
                )}
                {availableAlbums.map((alb) => (
                  <option key={alb} value={alb}>
                    {alb}
                  </option>
                ))}
              </select>
            </div>

            {/* Items Per Page */}
            <div className="flex items-center space-x-2">
              <label className="text-xs text-muted flex-shrink-0 hidden sm:inline">
                Show:
              </label>
              <select
                value={catalogPageSize}
                onChange={(e) => {
                  const val =
                    e.target.value === "all"
                      ? "all"
                      : parseInt(e.target.value, 10);
                  setCatalogPageSize(val as any);
                  setCatalogPage(1);
                }}
                className="bg-surface border border-surface-border text-xs rounded px-2.5 py-2 text-foreground focus:outline-none focus:border-accent cursor-pointer"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
                <option value={200}>200 / page</option>
                <option value="all">All ({catalogTotal})</option>
              </select>
            </div>

            {(catalogSearch || catalogAlbumFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setCatalogSearch("");
                  setCatalogAlbumFilter("all");
                  setCatalogPage(1);
                }}
                className="px-2.5 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border rounded text-xs text-accent hover:text-accent-light transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}

            {/* Export Filtered / All Catalog */}
            <div className="flex items-center space-x-1.5 flex-shrink-0">
              <button
                type="button"
                disabled={isExporting || catalogTotal === 0}
                onClick={() => handleExportPhotos("json", "filtered")}
                className="px-2.5 py-2 bg-surface hover:bg-surface-hover border border-surface-border hover:border-accent text-foreground rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                title={
                  catalogSearch || catalogAlbumFilter !== "all"
                    ? `Export ${catalogTotal} matching photograph${catalogTotal === 1 ? "" : "s"} as JSON`
                    : `Export all ${catalogTotal} photographs as JSON`
                }
              >
                <Download className="w-3.5 h-3.5 text-accent" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                disabled={isExporting || catalogTotal === 0}
                onClick={() => handleExportPhotos("csv", "filtered")}
                className="px-2.5 py-2 bg-surface hover:bg-surface-hover border border-surface-border hover:border-accent text-foreground rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                title={
                  catalogSearch || catalogAlbumFilter !== "all"
                    ? `Export ${catalogTotal} matching photograph${catalogTotal === 1 ? "" : "s"} as CSV`
                    : `Export all ${catalogTotal} photographs as CSV`
                }
              >
                <Download className="w-3.5 h-3.5 text-muted" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* Bulk Selection Action Bar (Appears when items are selected) */}
          {selectedPhotoIDs.length > 0 && (
            <div className="sticky top-4 z-40 bg-surface border border-accent/60 rounded-sm p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-2xl animate-in fade-in duration-200">
              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={toggleSelectAllCurrentPage}
                  className="p-1 text-foreground hover:text-accent transition-colors cursor-pointer"
                  title={
                    isAllCurrentPageSelected
                      ? "Deselect current page"
                      : "Select all on current page"
                  }
                >
                  {isAllCurrentPageSelected ? (
                    <CheckSquare className="w-4 h-4 text-accent" />
                  ) : (
                    <MinusSquare className="w-4 h-4 text-accent" />
                  )}
                </button>
                <div className="text-xs text-foreground">
                  <strong className="text-accent font-semibold">
                    {selectedPhotoIDs.length}
                  </strong>{" "}
                  photo{selectedPhotoIDs.length === 1 ? "" : "s"} selected
                  {selectedPhotoIDs.length < catalogTotal && (
                    <button
                      type="button"
                      onClick={selectAllMatching}
                      className="ml-2 text-accent hover:underline font-medium cursor-pointer"
                    >
                      Select all {catalogTotal} matching
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="ml-2.5 text-muted hover:text-foreground underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Bulk Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkAlbumChoice(availableAlbums[0] || "");
                    setBulkCustomAlbum("");
                    setActiveBulkModal("addAlbum");
                  }}
                  className="px-2.5 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-foreground hover:border-accent rounded text-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                  title="Add selected photos to an album"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-accent" />
                  <span>Add to Album</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBulkTagsInput("");
                    setActiveBulkModal("addTags");
                  }}
                  className="px-2.5 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-foreground hover:border-accent rounded text-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                  title="Add tag(s) to selected photos"
                >
                  <Tag className="w-3.5 h-3.5 text-accent" />
                  <span>Add Tag(s)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBulkAlbumChoice(availableAlbums[0] || "");
                    setActiveBulkModal("removeAlbum");
                  }}
                  className="px-2.5 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-foreground hover:border-red-400 rounded text-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                  title="Remove selected photos from an album"
                >
                  <Folder className="w-3.5 h-3.5 text-muted" />
                  <span>Remove Album</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBulkRemoveTagInput("");
                    setActiveBulkModal("removeTag");
                  }}
                  className="px-2.5 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-foreground hover:border-red-400 rounded text-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                  title="Remove a tag from selected photos"
                >
                  <Tag className="w-3.5 h-3.5 text-muted" />
                  <span>Remove Tag</span>
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportPhotos("json", "selected")}
                  className="px-2.5 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-foreground hover:border-accent rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  title={`Export ${selectedPhotoIDs.length} selected photograph${selectedPhotoIDs.length === 1 ? "" : "s"} as JSON`}
                >
                  <Download className="w-3.5 h-3.5 text-accent" />
                  <span>Export JSON</span>
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportPhotos("csv", "selected")}
                  className="px-2.5 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-foreground hover:border-accent rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  title={`Export ${selectedPhotoIDs.length} selected photograph${selectedPhotoIDs.length === 1 ? "" : "s"} as CSV`}
                >
                  <Download className="w-3.5 h-3.5 text-muted" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveBulkModal("delete")}
                  className="px-2.5 py-1.5 bg-red-950/20 border border-red-900/60 text-red-400 hover:bg-red-900/40 hover:border-red-500 rounded text-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                  title="Permanently delete all selected photos"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete ({selectedPhotoIDs.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* Top Pagination & Summary Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted">
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={toggleSelectAllCurrentPage}
                className="p-1 text-muted hover:text-foreground transition-colors"
                title={
                  isAllCurrentPageSelected
                    ? "Deselect current page"
                    : "Select all on current page"
                }
              >
                {isAllCurrentPageSelected ? (
                  <CheckSquare className="w-4 h-4 text-accent" />
                ) : selectedPhotoIDs.length > 0 ? (
                  <MinusSquare className="w-4 h-4 text-accent" />
                ) : (
                  <Square className="w-4 h-4 text-muted" />
                )}
              </button>
              <span>
                Showing{" "}
                <strong className="text-foreground">
                  {catalogTotal === 0
                    ? 0
                    : catalogPageSize === "all"
                    ? 1
                    : (catalogPage - 1) * (catalogPageSize as number) + 1}
                  –
                  {catalogPageSize === "all"
                    ? catalogTotal
                    : Math.min(
                        catalogPage * (catalogPageSize as number),
                        catalogTotal
                      )}
                </strong>{" "}
                of <strong className="text-foreground">{catalogTotal}</strong>{" "}
                photographs
              </span>
            </div>

            {/* Pagination Controls */}
            {catalogTotalPages > 1 && catalogPageSize !== "all" && (
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  disabled={catalogPage <= 1}
                  onClick={() => setCatalogPage(1)}
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="First Page"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={catalogPage <= 1}
                  onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Previous Page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                <span className="px-2 py-1 text-xs text-muted">
                  Page <strong className="text-foreground">{catalogPage}</strong> of{" "}
                  {catalogTotalPages}
                </span>

                <button
                  type="button"
                  disabled={catalogPage >= catalogTotalPages}
                  onClick={() =>
                    setCatalogPage((p) => Math.min(catalogTotalPages, p + 1))
                  }
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Next Page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={catalogPage >= catalogTotalPages}
                  onClick={() => setCatalogPage(catalogTotalPages)}
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Last Page"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Loading indicator */}
          {isLoadingCatalog ? (
            <div className="py-20 text-center text-xs text-muted font-mono bg-surface border border-surface-border rounded-sm">
              Loading photograph catalog...
            </div>
          ) : catalogPhotos.length > 0 ? (
            <div className="bg-surface border border-surface-border rounded-sm overflow-hidden divide-y divide-surface-border">
              {catalogPhotos.map((item) => {
                const isSelected = selectedPhotoIDs.includes(item.photoID);
                return (
                  <div
                    key={item.photoID}
                    className={`p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-colors ${
                      isSelected ? "bg-accent/10" : "hover:bg-surface-hover/60"
                    }`}
                  >
                    <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                      {/* Selection Checkbox */}
                      <button
                        type="button"
                        onClick={() => toggleSelectPhoto(item.photoID)}
                        className="p-1 text-muted hover:text-foreground transition-colors flex-shrink-0 cursor-pointer"
                        title={isSelected ? "Deselect" : "Select"}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-accent" />
                        ) : (
                          <Square className="w-4 h-4 text-muted" />
                        )}
                      </button>

                      {/* Thumbnail */}
                      <Link
                        href={`/photo/${encodeURIComponent(item.photoID)}`}
                        target="_blank"
                        className="w-16 h-12 bg-surface-hover rounded overflow-hidden flex-shrink-0 border border-surface-border hover:border-accent transition-colors block"
                      >
                        <img
                          src={`/api/thumbnail?src=${encodeURIComponent(
                            item.imageDesktop
                          )}&w=120`}
                          alt={item.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </Link>

                      {/* Photo details */}
                      <div className="min-w-0 space-y-1">
                        <Link
                          href={`/photo/${encodeURIComponent(item.photoID)}`}
                          target="_blank"
                          className="text-sm font-medium text-foreground truncate block hover:text-accent transition-colors"
                        >
                          {item.title}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          <code className="text-accent font-mono text-[11px]">
                            {item.photoID}
                          </code>
                          <span>&bull;</span>
                          <span>
                            {item.dateTaken?.year}-
                            {String(item.dateTaken?.month || 1).padStart(2, "0")}
                            -{String(item.dateTaken?.day || 1).padStart(2, "0")}
                          </span>
                          {item.categories && item.categories.length > 0 && (
                            <>
                              <span>&bull;</span>
                              <span className="truncate max-w-[240px] text-muted">
                                {item.categories.join(", ")}
                              </span>
                            </>
                          )}
                          {item.keywords && item.keywords.length > 0 && (
                            <>
                              <span>&bull;</span>
                              <span className="truncate max-w-[200px] text-muted text-[11px]">
                                {item.keywords.slice(0, 3).join(", ")}
                                {item.keywords.length > 3
                                  ? ` +${item.keywords.length - 3}`
                                  : ""}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center space-x-2 self-end sm:self-center flex-shrink-0">
                      <Link
                        href={`/photo/${encodeURIComponent(item.photoID)}`}
                        target="_blank"
                        className="px-3 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-foreground hover:border-accent rounded text-xs transition-colors inline-flex items-center space-x-1 cursor-pointer"
                      >
                        <span>View</span>
                        <ExternalLink className="w-3 h-3 text-muted" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setEditingPhotoID(item.photoID)}
                        className="px-3 py-1.5 bg-surface hover:bg-surface-hover border border-surface-border text-accent hover:border-accent rounded text-xs transition-colors inline-flex items-center space-x-1 cursor-pointer"
                        title="Edit photograph details, coordinates, or replace image"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            id: item.photoID,
                            title: item.title,
                          })
                        }
                        className="px-3 py-1.5 bg-red-950/20 border border-red-900/40 text-red-400 hover:bg-red-900/30 hover:border-red-600 rounded text-xs transition-colors inline-flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-20 bg-surface border border-surface-border rounded-sm space-y-2">
              <p className="text-muted text-xs">
                No photographs found matching your search.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCatalogSearch("");
                  setCatalogAlbumFilter("all");
                  setCatalogPage(1);
                }}
                className="text-accent text-xs underline cursor-pointer"
              >
                Clear search filter
              </button>
            </div>
          )}

          {/* Bottom Pagination Controls */}
          {catalogTotalPages > 1 && catalogPageSize !== "all" && (
            <div className="flex items-center justify-between border-t border-surface-border pt-4 text-xs text-muted">
              <div>
                Page <strong className="text-foreground">{catalogPage}</strong> of{" "}
                <strong className="text-foreground">{catalogTotalPages}</strong>
              </div>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  disabled={catalogPage <= 1}
                  onClick={() => setCatalogPage(1)}
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="First Page"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={catalogPage <= 1}
                  onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Previous Page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  disabled={catalogPage >= catalogTotalPages}
                  onClick={() =>
                    setCatalogPage((p) => Math.min(catalogTotalPages, p + 1))
                  }
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Next Page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={catalogPage >= catalogTotalPages}
                  onClick={() => setCatalogPage(catalogTotalPages)}
                  className="p-1.5 rounded border border-surface-border bg-surface hover:bg-surface-hover text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Last Page"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* BULK MODAL: Add to Album */}
          {activeBulkModal === "addAlbum" && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-surface border border-surface-border rounded-sm max-w-md w-full p-6 space-y-5 shadow-2xl">
                <div className="flex items-start space-x-3.5">
                  <div className="p-2.5 rounded-full bg-accent/20 border border-accent/40 text-accent flex-shrink-0">
                    <FolderPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-foreground">
                      Add to Album
                    </h3>
                    <p className="text-xs text-muted mt-1">
                      Add{" "}
                      <strong className="text-foreground">
                        {selectedPhotoIDs.length}
                      </strong>{" "}
                      selected photograph
                      {selectedPhotoIDs.length === 1 ? "" : "s"} to an album.
                    </p>
                  </div>
                </div>

                <div className="space-y-4 text-xs">
                  <div>
                    <label className="block text-foreground font-medium mb-1.5">
                      Choose Existing Album
                    </label>
                    <select
                      value={bulkAlbumChoice}
                      onChange={(e) => {
                        setBulkAlbumChoice(e.target.value);
                      }}
                      className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-foreground focus:outline-none focus:border-accent cursor-pointer"
                    >
                      {availableAlbums.map((alb) => (
                        <option key={alb} value={alb}>
                          {alb}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-muted mt-1.5">
                      To create a new album, use the Create Album action on the Albums tab.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveBulkModal(null)}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border rounded text-xs text-foreground transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteBulkAction}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-accent text-accent-contrast font-semibold rounded text-xs hover:bg-accent-light transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>
                      {isExecutingBulk ? "Adding..." : "Add to Album"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* BULK MODAL: Remove Album */}
          {activeBulkModal === "removeAlbum" && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-surface border border-surface-border rounded-sm max-w-md w-full p-6 space-y-5 shadow-2xl">
                <div className="flex items-start space-x-3.5">
                  <div className="p-2.5 rounded-full bg-red-950/40 border border-red-800 text-red-400 flex-shrink-0">
                    <Folder className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-foreground">
                      Remove from Album
                    </h3>
                    <p className="text-xs text-muted mt-1">
                      Remove an album from{" "}
                      <strong className="text-foreground">
                        {selectedPhotoIDs.length}
                      </strong>{" "}
                      selected photograph
                      {selectedPhotoIDs.length === 1 ? "" : "s"}.
                    </p>
                  </div>
                </div>

                <div className="text-xs space-y-2">
                  <label className="block text-foreground font-medium">
                    Select Album to Remove
                  </label>
                  <select
                    value={bulkAlbumChoice}
                    onChange={(e) => setBulkAlbumChoice(e.target.value)}
                    className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-foreground focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {availableAlbums.map((alb) => (
                      <option key={alb} value={alb}>
                        {alb}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveBulkModal(null)}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border rounded text-xs text-foreground transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteBulkAction}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-medium rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <span>
                      {isExecutingBulk ? "Removing..." : "Remove Album"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* BULK MODAL: Add Tag(s) */}
          {activeBulkModal === "addTags" && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-surface border border-surface-border rounded-sm max-w-md w-full p-6 space-y-5 shadow-2xl">
                <div className="flex items-start space-x-3.5">
                  <div className="p-2.5 rounded-full bg-accent/20 border border-accent/40 text-accent flex-shrink-0">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-foreground">
                      Add Tags
                    </h3>
                    <p className="text-xs text-muted mt-1">
                      Add tags to{" "}
                      <strong className="text-foreground">
                        {selectedPhotoIDs.length}
                      </strong>{" "}
                      selected photograph
                      {selectedPhotoIDs.length === 1 ? "" : "s"}.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-foreground font-medium mb-1.5">
                      Tags (comma-separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. sunrise, ocean, landscape"
                      value={bulkTagsInput}
                      onChange={(e) => setBulkTagsInput(e.target.value)}
                      className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                    />
                  </div>

                  {metadata.popularTags && metadata.popularTags.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] text-muted">
                        Quick add popular tags:
                      </span>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                        {metadata.popularTags.slice(0, 15).map(({ tag }) => (
                          <button
                            type="button"
                            key={tag}
                            onClick={() => {
                              const parts = bulkTagsInput
                                .split(",")
                                .map((t) => t.trim())
                                .filter(Boolean);
                              if (
                                !parts.some(
                                  (p) => p.toLowerCase() === tag.toLowerCase()
                                )
                              ) {
                                setBulkTagsInput([...parts, tag].join(", "));
                              }
                            }}
                            className="px-2 py-0.5 bg-surface hover:bg-surface-hover border border-surface-border rounded text-[11px] text-foreground hover:text-accent hover:border-accent transition-colors cursor-pointer"
                          >
                            +{tag}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveBulkModal(null)}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border rounded text-xs text-foreground transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteBulkAction}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-accent text-accent-contrast font-semibold rounded text-xs hover:bg-accent-light transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>{isExecutingBulk ? "Adding..." : "Add Tags"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* BULK MODAL: Remove Tag */}
          {activeBulkModal === "removeTag" && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-surface border border-surface-border rounded-sm max-w-md w-full p-6 space-y-5 shadow-2xl">
                <div className="flex items-start space-x-3.5">
                  <div className="p-2.5 rounded-full bg-red-950/40 border border-red-800 text-red-400 flex-shrink-0">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-foreground">
                      Remove Tag
                    </h3>
                    <p className="text-xs text-muted mt-1">
                      Remove a tag from{" "}
                      <strong className="text-foreground">
                        {selectedPhotoIDs.length}
                      </strong>{" "}
                      selected photograph
                      {selectedPhotoIDs.length === 1 ? "" : "s"}.
                    </p>
                  </div>
                </div>

                <div className="text-xs space-y-2">
                  <label className="block text-foreground font-medium">
                    Tag Name to Remove
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. mist"
                    value={bulkRemoveTagInput}
                    onChange={(e) => setBulkRemoveTagInput(e.target.value)}
                    className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-foreground focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveBulkModal(null)}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border rounded text-xs text-foreground transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteBulkAction}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-medium rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <span>
                      {isExecutingBulk ? "Removing..." : "Remove Tag"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* BULK MODAL: Bulk Delete Confirmation */}
          {activeBulkModal === "delete" && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-surface border border-surface-border rounded-sm max-w-lg w-full p-6 space-y-5 shadow-2xl">
                <div className="flex items-start space-x-3.5">
                  <div className="p-2.5 rounded-full bg-red-950/40 border border-red-800 text-red-400 flex-shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-foreground">
                      Permanently Delete {selectedPhotoIDs.length} Photographs?
                    </h3>
                    <p className="text-xs text-muted mt-1 leading-relaxed">
                      You are about to permanently delete{" "}
                      <strong className="text-foreground">
                        {selectedPhotoIDs.length}
                      </strong>{" "}
                      photographs from your library and storage.
                    </p>
                  </div>
                </div>

                <div className="bg-red-950/20 border border-red-900/50 rounded p-3 text-xs text-foreground space-y-2">
                  <p className="text-red-400 font-medium text-[11px] uppercase tracking-wider">
                    Permanent File Deletion:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-muted pl-1">
                    <li>
                      All companion <code>_desktop.jpg</code> web images and
                      original fullsize JPEG files will be unlinked from disk.
                    </li>
                    <li>
                      All entries will be permanently removed from{" "}
                      <code>data/photos.json</code>.
                    </li>
                  </ul>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-muted">
                    Selected Photographs ({selectedPhotoIDs.length}):
                  </span>
                  <div className="bg-surface-hover/50 border border-surface-border rounded p-2.5 max-h-36 overflow-y-auto space-y-1 text-xs font-mono text-muted">
                    {selectedPhotoIDs.slice(0, 50).map((id) => {
                      const p = catalogPhotos.find((x) => x.photoID === id);
                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between text-[11px]"
                        >
                          <span className="text-accent">{id}</span>
                          <span className="text-foreground truncate max-w-[240px]">
                            {p ? p.title : ""}
                          </span>
                        </div>
                      );
                    })}
                    {selectedPhotoIDs.length > 50 && (
                      <div className="text-[10px] text-muted pt-1 italic">
                        ...and {selectedPhotoIDs.length - 50} more
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveBulkModal(null)}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border rounded text-xs text-foreground transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteBulkAction}
                    disabled={isExecutingBulk}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-medium rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {isExecutingBulk
                        ? "Deleting..."
                        : `Permanently Delete ${selectedPhotoIDs.length} Photos`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SINGLE PHOTO Confirmation Modal */}
          {confirmDelete && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-surface border border-surface-border rounded-sm max-w-md w-full p-6 space-y-5 shadow-2xl relative">
                <div className="flex items-start space-x-3.5">
                  <div className="p-2.5 rounded-full bg-red-950/40 border border-red-800 text-red-400 flex-shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-medium text-foreground">
                      Permanently Delete Photograph?
                    </h3>
                    <p className="text-xs text-muted leading-relaxed">
                      Are you sure you want to delete{" "}
                      <strong className="text-foreground">
                        &ldquo;{confirmDelete.title}&rdquo;
                      </strong>{" "}
                      (ID:{" "}
                      <code className="text-accent font-mono">
                        {confirmDelete.id}
                      </code>
                      )?
                    </p>
                  </div>
                </div>

                <div className="bg-red-950/20 border border-red-900/50 rounded p-3 text-xs text-foreground space-y-1">
                  <p className="text-red-400 font-medium text-[11px] uppercase tracking-wider">
                    This action will permanently delete:
                  </p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-muted pl-1">
                    <li>Desktop web JPEG and original fullsize file from disk</li>
                    <li>
                      Catalog entry in <code>data/photos.json</code>
                    </li>
                  </ul>
                </div>

                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    disabled={isDeletingPhoto}
                    className="px-4 py-2 bg-surface hover:bg-surface-hover border border-surface-border rounded text-xs text-foreground transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeletePhoto}
                    disabled={isDeletingPhoto}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-medium rounded text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {isDeletingPhoto ? "Deleting..." : "Permanently Delete"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* EDIT PHOTO MODAL */}
          {editingPhotoID && (
            <EditPhotoModal
              photoID={editingPhotoID}
              availableAlbums={availableAlbums}
              availableTags={metadata.allTags}
              popularTags={metadata.popularTags}
              isOpen={!!editingPhotoID}
              onClose={() => setEditingPhotoID(null)}
              onSaved={(savedPhoto) => {
                if (savedPhoto && savedPhoto.photoID !== editingPhotoID) {
                  setSelectedPhotoIDs((prev) =>
                    prev.map((id) => (id === editingPhotoID ? savedPhoto.photoID : id))
                  );
                }
                setRecentTags(loadRecentTagsFromStorage());
                loadCatalog(catalogPage, catalogSearch, catalogAlbumFilter, catalogPageSize);
                loadAlbums();
                fetch("/api/admin/metadata")
                  .then((res) => res.json())
                  .then((d: MetadataResponse) => setMetadata(d))
                  .catch(() => {});
              }}
            />
          )}
        </div>
      )}

      {/* TAB: ALBUM & COLLECTION MANAGEMENT */}
      {activeTab === "albums" && (
        <div className="space-y-6">
          {/* Action notification banner */}
          {albumActionMsg && (
            <div
              className={`p-4 border rounded-sm text-xs flex items-center justify-between space-x-2 animate-in fade-in ${
                albumActionMsg.type === "success"
                  ? "bg-emerald-950/40 border-emerald-700 text-emerald-300"
                  : "bg-red-950/40 border-red-700 text-red-300"
              }`}
            >
              <div className="flex items-center space-x-2">
                {albumActionMsg.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
                )}
                <span>{albumActionMsg.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setAlbumActionMsg(null)}
                className="text-muted hover:text-foreground p-1 cursor-pointer"
                title="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Header Action Bar: Title + Create Album Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface border border-surface-border p-4 rounded-sm">
            <div>
              <h2 className="text-sm font-medium text-foreground tracking-tight flex items-center space-x-2">
                <Folder className="w-4 h-4 text-accent" />
                <span>Albums &amp; Curated Collections</span>
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Create new albums, rename existing labels, or delete album categories.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewAlbumName("");
                setIsCreateAlbumOpen(true);
              }}
              className="px-3.5 py-1.5 bg-accent text-accent-contrast font-medium rounded text-xs hover:bg-accent-light flex items-center space-x-1.5 cursor-pointer shadow-sm self-start sm:self-auto transition-colors"
              title="Create a new album"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Album</span>
            </button>
          </div>

          {/* Album Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-surface border border-surface-border p-4 rounded-sm">
              <div className="text-xs text-muted uppercase tracking-wider">
                Curated Albums
              </div>
              <div className="text-2xl font-light text-foreground mt-1">
                {adminAlbums.filter((a) => a.name.toLowerCase() !== "all").length}
              </div>
              <p className="text-[11px] text-muted mt-1">
                Public gallery groupings
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setCatalogAlbumFilter("all");
                setCatalogPage(1);
                setActiveTab("manage");
              }}
              className="bg-surface hover:bg-surface-hover border border-surface-border hover:border-accent/40 p-4 rounded-sm text-left transition-all group cursor-pointer flex flex-col justify-between"
              title="Click to view all photographs in Manage & Delete Photographs"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted uppercase tracking-wider">
                    All Cataloged Works
                  </span>
                  <span className="text-xs text-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all">
                    &rarr;
                  </span>
                </div>
                <div className="text-2xl font-light text-foreground mt-1">
                  {catalogTotal > 0 ? catalogTotal : "—"}
                </div>
              </div>
              <p className="text-[11px] text-muted mt-1 group-hover:text-foreground/80 transition-colors">
                Total fine art photographs in archive
              </p>
            </button>

            {unassignedPhotoCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCatalogAlbumFilter("__only_all__");
                  setCatalogPage(1);
                  setActiveTab("manage");
                }}
                className="bg-surface hover:bg-surface-hover border border-amber-500/50 hover:border-amber-400 p-4 rounded-sm text-left transition-all group cursor-pointer shadow-sm flex flex-col justify-between"
                title="Click to view photographs only in 'All' in Manage & Delete Photographs"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-amber-400 font-medium uppercase tracking-wider flex items-center space-x-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      <span>Only in &quot;All&quot;</span>
                    </span>
                    <span className="text-xs text-accent group-hover:translate-x-0.5 transition-transform flex items-center space-x-1 font-medium">
                      <span>Manage &rarr;</span>
                    </span>
                  </div>
                  <div className="text-2xl font-light text-foreground mt-1">
                    {unassignedPhotoCount}
                  </div>
                </div>
                <p className="text-[11px] text-muted group-hover:text-foreground/80 mt-1 transition-colors">
                  Click to open Manage filtered to photos only in &quot;All&quot;
                </p>
              </button>
            ) : (
              <div className="bg-surface border border-surface-border p-4 rounded-sm flex flex-col justify-between">
                <div>
                  <div className="text-xs text-muted uppercase tracking-wider">
                    Only in &quot;All&quot;
                  </div>
                  <div className="text-2xl font-light text-foreground mt-1">
                    0
                  </div>
                </div>
                <p className="text-[11px] text-muted mt-1">
                  All photographs are currently assigned to curated albums
                </p>
              </div>
            )}
          </div>

          {/* Explanation Banner */}
          <div className="p-4 bg-surface border border-surface-border rounded-sm flex items-start space-x-3 text-xs text-muted">
            <Folder className="w-4 h-4 text-accent mt-0.5 flex-shrink-0" />
            <div className="space-y-1">
              <p className="text-foreground font-medium">
                Album Deletion and Safety Policy
              </p>
              <p>
                Deleting an album removes the category label from its photos and syncs the metadata.{" "}
                <strong className="text-foreground">
                  Photographs are never deleted when an album is removed.
                </strong>{" "}
                They remain safely stored in your archive and remain fully viewable in the public{" "}
                <em>All Photographs</em> collection and the admin catalog.
              </p>
            </div>
          </div>

          {/* Albums Grid */}
          {isLoadingAlbums ? (
            <div className="text-center py-16 text-muted text-xs">
              Loading albums...
            </div>
          ) : adminAlbums.length === 0 ? (
            <div className="text-center py-16 text-muted text-xs bg-surface border border-surface-border rounded-sm">
              No albums currently found in the catalog.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {adminAlbums.map((album) => (
                <div
                  key={album.name}
                  className="bg-surface border border-surface-border rounded-sm overflow-hidden flex flex-col group hover:border-accent/40 transition-colors"
                >
                  {/* Thumbnail / Cover */}
                  <div className="relative aspect-[16/10] bg-surface-hover overflow-hidden flex items-center justify-center">
                    {album.coverPhoto?.imageDesktop ? (
                      <img
                        src={`/api/thumbnail?src=${encodeURIComponent(
                          album.coverPhoto.imageDesktop
                        )}&w=600&fmt=webp`}
                        alt={album.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-muted/40" />
                    )}
                    <span className="keep-white absolute bottom-2 right-2 bg-black/75 backdrop-blur-sm text-[10px] text-white/90 px-2 py-0.5 rounded border border-white/10">
                      {album.count} {album.count === 1 ? "photo" : "photos"}
                    </span>
                  </div>

                  {/* Body & Actions */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="text-sm font-medium text-foreground tracking-tight line-clamp-1">
                          {album.name}
                        </h3>
                        {album.name.toLowerCase() === "all" && (
                          <span className="text-[10px] bg-accent/20 text-accent border border-accent/30 px-1.5 py-0.5 rounded font-normal">
                            Complete Archive
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted mt-0.5">
                        {album.name.toLowerCase() === "all"
                          ? `Complete collection of all ${album.count} works`
                          : `${album.count} photograph${album.count === 1 ? "" : "s"} assigned`}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-surface-border flex items-center justify-between text-xs">
                      {/* View public gallery */}
                      <Link
                        href={`/galleries/${album.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-muted hover:text-accent flex items-center space-x-1"
                        title="Open public gallery page"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View</span>
                      </Link>

                      {album.name.toLowerCase() === "all" ? (
                        <span className="text-[11px] text-muted italic">
                          Permanent Collection
                        </span>
                      ) : (
                        <div className="flex items-center space-x-1.5">
                          {/* Rename */}
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingAlbum(album.name);
                              setRenameNewName(album.name);
                            }}
                            className="px-2.5 py-1 bg-surface-hover hover:bg-surface-border text-foreground rounded text-[11px] flex items-center space-x-1 cursor-pointer transition-colors"
                            title={`Rename album "${album.name}"`}
                          >
                            <Pencil className="w-3 h-3 text-muted" />
                            <span>Rename</span>
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => {
                              setDeletingAlbum({ name: album.name, count: album.count });
                            }}
                            className="px-2.5 py-1 bg-surface-hover hover:bg-red-950/40 text-muted hover:text-red-400 hover:border-red-800/50 border border-transparent rounded text-[11px] flex items-center space-x-1 cursor-pointer transition-colors"
                            title={`Delete album "${album.name}" (photos are preserved)`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Rename Modal */}
          {renamingAlbum && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-surface border border-surface-border max-w-md w-full p-6 rounded-sm space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-surface-border pb-3">
                  <div className="flex items-center space-x-2">
                    <Pencil className="w-4 h-4 text-accent" />
                    <h3 className="text-sm font-medium text-foreground">
                      Rename Album
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isRenaming) setRenamingAlbum(null);
                    }}
                    className="text-muted hover:text-foreground cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="text-xs text-muted">
                    Current Name:{" "}
                    <strong className="text-foreground font-medium">
                      {renamingAlbum}
                    </strong>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-muted block">
                      New Album Name:
                    </label>
                    <input
                      type="text"
                      value={renameNewName}
                      onChange={(e) => setRenameNewName(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !isRenaming &&
                          renameNewName.trim() &&
                          renameNewName.trim() !== renamingAlbum
                        ) {
                          handleRenameAlbum();
                        }
                      }}
                      autoFocus
                      placeholder="Enter new album name..."
                      className="w-full px-3 py-2 bg-surface-hover border border-surface-border rounded text-xs text-foreground focus:outline-none focus:border-accent"
                    />
                  </div>
                  <p className="text-[11px] text-muted">
                    This updates the album label across all photographs assigned to it in the catalog.
                  </p>
                </div>

                <div className="flex justify-end space-x-2 pt-2 border-t border-surface-border">
                  <button
                    type="button"
                    disabled={isRenaming}
                    onClick={() => setRenamingAlbum(null)}
                    className="px-3 py-1.5 bg-surface-hover text-muted hover:text-foreground rounded text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      isRenaming ||
                      !renameNewName.trim() ||
                      renameNewName.trim() === renamingAlbum
                    }
                    onClick={handleRenameAlbum}
                    className="px-4 py-1.5 bg-accent text-accent-contrast font-medium rounded text-xs hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {isRenaming ? "Renaming..." : "Save New Name"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Delete Confirmation Modal */}
          {deletingAlbum && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-surface border border-surface-border max-w-md w-full p-6 rounded-sm space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-surface-border pb-3">
                  <div className="flex items-center space-x-2 text-red-400">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <h3 className="text-sm font-medium text-foreground">
                      Delete Album &ldquo;{deletingAlbum.name}&rdquo;?
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isDeletingAlbum) setDeletingAlbum(null);
                    }}
                    className="text-muted hover:text-foreground cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <p className="text-foreground">
                    Are you sure you want to delete the album label{" "}
                    <strong className="text-foreground">
                      &ldquo;{deletingAlbum.name}&rdquo;
                    </strong>?
                  </p>
                  <div className="p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-emerald-200 text-[11px] space-y-1">
                    <p className="font-medium text-emerald-300 flex items-center space-x-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>Photos are NEVER deleted</span>
                    </p>
                    <p>
                      This action will remove the album label from all{" "}
                      <strong>
                        {deletingAlbum.count} photograph
                        {deletingAlbum.count === 1 ? "" : "s"}
                      </strong>. The photographs will remain completely intact in your library and will still be viewable in{" "}
                      <strong>All Photographs</strong>.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end space-x-2 pt-2 border-t border-surface-border">
                  <button
                    type="button"
                    disabled={isDeletingAlbum}
                    onClick={() => setDeletingAlbum(null)}
                    className="px-3 py-1.5 bg-surface-hover text-muted hover:text-foreground rounded text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingAlbum}
                    onClick={handleDeleteAlbum}
                    className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-medium rounded text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isDeletingAlbum ? "Deleting Album..." : "Delete Album"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Create Album Modal */}
          {isCreateAlbumOpen && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-surface border border-surface-border max-w-md w-full p-6 rounded-sm space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-surface-border pb-3">
                  <div className="flex items-center space-x-2">
                    <Plus className="w-4 h-4 text-accent" />
                    <h3 className="text-sm font-medium text-foreground">
                      Create New Album
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isCreatingAlbum) setIsCreateAlbumOpen(false);
                    }}
                    className="text-muted hover:text-foreground cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs text-muted block">
                      Album Name:
                    </label>
                    <input
                      type="text"
                      value={newAlbumName}
                      onChange={(e) => setNewAlbumName(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !isCreatingAlbum &&
                          newAlbumName.trim()
                        ) {
                          handleCreateAlbum();
                        }
                      }}
                      autoFocus
                      placeholder="e.g. Wildlife, Forests, Reflections..."
                      className="w-full px-3 py-2 bg-surface-hover border border-surface-border rounded text-xs text-foreground focus:outline-none focus:border-accent"
                    />
                  </div>
                  <p className="text-[11px] text-muted">
                    This creates an album in your catalog. You can then assign photographs to it when uploading or editing photographs.
                  </p>
                </div>

                <div className="flex justify-end space-x-2 pt-2 border-t border-surface-border">
                  <button
                    type="button"
                    disabled={isCreatingAlbum}
                    onClick={() => setIsCreateAlbumOpen(false)}
                    className="px-3 py-1.5 bg-surface-hover text-muted hover:text-foreground rounded text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isCreatingAlbum || !newAlbumName.trim()}
                    onClick={handleCreateAlbum}
                    className="px-4 py-1.5 bg-accent text-accent-contrast font-medium rounded text-xs hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {isCreatingAlbum ? "Creating..." : "Create Album"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SITE & THEME SETTINGS */}
      {activeTab === "settings" && (
        <div className="space-y-8">
          <form onSubmit={handleSaveSettings} className="space-y-8">
          {/* Theme Palette & Accent Colors */}
          <div className="space-y-4 bg-surface border border-surface-border p-6 rounded-sm">
            <div className="flex items-center justify-between border-b border-surface-border pb-3">
              <div className="flex items-center space-x-2 text-xs font-medium text-foreground uppercase tracking-wider">
                <Palette className="w-3.5 h-3.5 text-accent" />
                <span>Theme Accent Color</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-xs text-muted">Active:</span>
                <span
                  className="w-4 h-4 rounded-full border border-surface-border inline-block shadow-sm"
                  style={{ backgroundColor: settings.themeAccent }}
                />
                <code className="text-xs font-mono text-foreground">
                  {settings.themeAccent}
                </code>
              </div>
            </div>

            <p className="text-xs text-muted">
              Choose an accent palette for interactive highlights, map pins,
              buttons, and progress indicators across the entire site.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pt-1">
              {THEME_PRESETS.map((preset) => {
                const isSelected =
                  settings.themeAccent.toLowerCase() ===
                  preset.accent.toLowerCase();
                return (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => {
                      setSettings((prev) => ({
                        ...prev,
                        themeAccent: preset.accent,
                        themeAccentLight: preset.light,
                        themeAccentDark: preset.dark,
                      }));
                    }}
                    className={`flex items-center space-x-3 p-3 rounded border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-accent bg-accent/15 shadow-md ring-1 ring-accent text-foreground"
                        : "border-surface-border bg-surface hover:bg-surface-hover hover:border-accent/40 text-foreground"
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full flex-shrink-0 border border-surface-border shadow-sm"
                      style={{ backgroundColor: preset.accent }}
                    />
                    <div className="truncate">
                      <span className="block text-xs font-medium text-foreground truncate">
                        {preset.name}
                      </span>
                      <span className="block text-[10px] font-mono text-muted">
                        {preset.accent}
                        {preset.description ? ` · ${preset.description}` : ""}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Hex Color Picker */}
            <div className="pt-2 flex items-center space-x-3">
              <label className="text-xs text-muted">Custom Hex:</label>
              <input
                type="color"
                value={settings.themeAccent}
                onChange={(e) => {
                  const hex = e.target.value;
                  setSettings((prev) => ({
                    ...prev,
                    themeAccent: hex,
                    themeAccentLight: hex,
                    themeAccentDark: hex,
                  }));
                }}
                className="w-8 h-8 rounded border border-surface-border bg-surface cursor-pointer p-0"
              />
              <input
                type="text"
                value={settings.themeAccent}
                onChange={(e) => {
                  const hex = e.target.value;
                  setSettings((prev) => ({
                    ...prev,
                    themeAccent: hex,
                    themeAccentLight: hex,
                    themeAccentDark: hex,
                  }));
                }}
                placeholder="#f59e0b"
                className="w-28 bg-surface border border-surface-border rounded px-2.5 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* Theme Background & Gallery Atmosphere */}
          <div className="space-y-4 bg-surface border border-surface-border p-6 rounded-sm">
            <div className="flex items-center justify-between border-b border-surface-border pb-3">
              <div className="flex items-center space-x-2 text-xs font-medium text-foreground uppercase tracking-wider">
                <Sliders className="w-3.5 h-3.5 text-accent" />
                <span>Gallery Background & Atmosphere</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-xs text-muted">Active:</span>
                <span
                  className="w-4 h-4 rounded-full border border-surface-border inline-block shadow-sm"
                  style={{ backgroundColor: settings.themeBackground || "#000000" }}
                />
                <code className="text-xs font-mono text-foreground">
                  {settings.themeBackground || "#000000"}
                </code>
              </div>
            </div>

            <p className="text-xs text-muted">
              Select the backdrop tone for the gallery. Fine-art photography can be framed on OLED black, deep obsidian, or clean studio exhibition white and warm parchment.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
              {BACKGROUND_PRESETS.map((preset) => {
                const isSelected =
                  (settings.themeBackground || "#000000").toLowerCase() ===
                  preset.background.toLowerCase();
                return (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => {
                      setSettings((prev) => ({
                        ...prev,
                        themeBackground: preset.background,
                        themeSurface: preset.surface,
                        themeBorder: preset.border,
                      }));
                    }}
                    className={`flex items-center space-x-3 p-3 rounded border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-accent bg-accent/15 shadow-md ring-1 ring-accent text-foreground"
                        : "border-surface-border bg-surface hover:bg-surface-hover hover:border-accent/40 text-foreground"
                    }`}
                  >
                    <div className="flex items-center -space-x-1 flex-shrink-0">
                      <span
                        className="w-5 h-5 rounded-full border border-surface-border shadow-sm"
                        style={{ backgroundColor: preset.background }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-surface-border shadow-sm"
                        style={{ backgroundColor: preset.surface }}
                      />
                    </div>
                    <div className="truncate">
                      <span className="block text-xs font-medium text-foreground truncate">
                        {preset.name}
                      </span>
                      <span className="block text-[10px] font-mono text-muted">
                        {preset.background} {preset.isLight ? "· Light Theme" : "· Dark Theme"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Background Color Picker */}
            <div className="pt-2 flex items-center space-x-3">
              <label className="text-xs text-muted">Custom Background Hex:</label>
              <input
                type="color"
                value={settings.themeBackground || "#000000"}
                onChange={(e) => {
                  const hex = e.target.value;
                  const isLight = isLightBackground(hex);
                  setSettings((prev) => {
                    let surface = prev.themeSurface;
                    let border = prev.themeBorder;
                    if (isLight) {
                      if (!isLightBackground(surface)) surface = "#ffffff";
                      if (!isLightBackground(border)) border = "#cbd5e1";
                    } else {
                      if (isLightBackground(surface)) surface = "#111111";
                      if (isLightBackground(border)) border = "#262626";
                    }
                    return {
                      ...prev,
                      themeBackground: hex,
                      themeSurface: surface,
                      themeBorder: border,
                    };
                  });
                }}
                className="w-8 h-8 rounded border border-surface-border bg-surface cursor-pointer p-0"
              />
              <input
                type="text"
                value={settings.themeBackground || "#000000"}
                onChange={(e) => {
                  const hex = e.target.value;
                  const isLight = isLightBackground(hex);
                  setSettings((prev) => {
                    let surface = prev.themeSurface;
                    let border = prev.themeBorder;
                    if (isLight) {
                      if (!isLightBackground(surface)) surface = "#ffffff";
                      if (!isLightBackground(border)) border = "#cbd5e1";
                    } else {
                      if (isLightBackground(surface)) surface = "#111111";
                      if (isLightBackground(border)) border = "#262626";
                    }
                    return {
                      ...prev,
                      themeBackground: hex,
                      themeSurface: surface,
                      themeBorder: border,
                    };
                  });
                }}
                placeholder="#000000"
                className="w-28 bg-surface border border-surface-border rounded px-2.5 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-accent"
              />
            </div>

            {/* Text Contrast & Dynamic Mode */}
            <div className="pt-4 border-t border-surface-border space-y-3">
              <label className="block text-xs font-medium text-foreground uppercase tracking-wider">
                Text Contrast & Typography Tone
              </label>
              <p className="text-xs text-muted">
                Lumenist dynamically calculates contrast to guarantee readable typography based on your background. You can also manually force light or dark text.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: "auto",
                    label: "Automatic (Dynamic)",
                    desc: "Auto-detects contrast from background luminance",
                  },
                  {
                    id: "light",
                    label: "Dark Text (Light Mode)",
                    desc: "Forces deep charcoal typography",
                  },
                  {
                    id: "dark",
                    label: "Light Text (Dark Mode)",
                    desc: "Forces crisp white typography",
                  },
                ].map((mode) => {
                  const isSelected = (settings.themeTextMode || "auto") === mode.id;
                  return (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          themeTextMode: mode.id as any,
                        }))
                      }
                      className={`p-3 rounded border text-left transition-all cursor-pointer ${
                        isSelected
                          ? "border-accent bg-accent/15 shadow-md ring-1 ring-accent text-foreground"
                          : "border-surface-border bg-surface hover:bg-surface-hover hover:border-accent/40 text-foreground"
                      }`}
                    >
                      <span className="block text-xs font-medium text-foreground">
                        {mode.label}
                      </span>
                      <span className="block text-[10px] text-muted">
                        {mode.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Catalog Sort Order */}
          <div className="space-y-4 bg-surface border border-surface-border p-6 rounded-sm">
            <div className="flex items-center space-x-2 text-xs font-medium text-foreground uppercase tracking-wider border-b border-surface-border pb-3">
              <ArrowUpDown className="w-3.5 h-3.5 text-accent" />
              <span>Default Catalog & Gallery Sort Order</span>
            </div>

            <p className="text-xs text-muted">
              Controls the default ordering of photographs in Galleries, All
              Photographs, and adjacent previous/next photo links.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  id: "date-desc",
                  label: "Capture Date (Newest First)",
                  desc: "Chronological order based on camera exposure timestamp",
                },
                {
                  id: "date-asc",
                  label: "Capture Date (Oldest First)",
                  desc: "Historical progression starting from earliest film captures",
                },
                {
                  id: "created-desc",
                  label: "Recently Added (Newest Uploads First)",
                  desc: "Sort by upload time so newly published work appears first",
                },
                {
                  id: "title-asc",
                  label: "Alphabetical by Title (A to Z)",
                  desc: "Cataloged alphabetically by photograph title",
                },
              ].map((opt) => {
                const isSelected = settings.defaultSortOrder === opt.id;
                return (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        defaultSortOrder: opt.id as any,
                      }))
                    }
                    className={`p-4 rounded border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-accent bg-accent/15 shadow-md ring-1 ring-accent text-foreground"
                        : "border-surface-border bg-surface hover:bg-surface-hover hover:border-accent/40 text-foreground"
                    }`}
                  >
                    <span className="block text-xs font-medium text-foreground">
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-muted pt-1">
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Default Gallery & Album Presentation */}
          <div className="space-y-4 bg-surface border border-surface-border p-6 rounded-sm">
            <div className="flex items-center space-x-2 text-xs font-medium text-foreground uppercase tracking-wider border-b border-surface-border pb-3">
              <Columns2 className="w-3.5 h-3.5 text-accent" />
              <span>Default Album & Gallery Presentation</span>
            </div>
            <p className="text-xs text-muted">
              Choose the initial layout presented to visitors. Visitors can also toggle between views at any time using the gallery toolbar.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: "large",
                  label: "Exhibition View (Recommended)",
                  desc: "Large 2-column masonry layout with generous breathing room and editorial captions, modeled after fine-art landscape exhibitions.",
                },
                {
                  id: "compact",
                  label: "Grid / Index View",
                  desc: "Compact justified contact sheet with 3–5 photos per row for rapid catalog scanning.",
                },
              ].map((opt) => {
                const isSelected = (settings.defaultGalleryView || "large") === opt.id;
                return (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        defaultGalleryView: opt.id as any,
                      }))
                    }
                    className={`p-4 rounded border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-accent bg-accent/15 shadow-md ring-1 ring-accent text-foreground"
                        : "border-surface-border bg-surface hover:bg-surface-hover hover:border-accent/40 text-foreground"
                    }`}
                  >
                    <span className="block text-xs font-medium text-foreground">
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-muted pt-1">
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Image Upload & Display Size */}
          <div className="space-y-4 bg-surface border border-surface-border p-6 rounded-sm">
            <div className="flex items-center space-x-2 text-xs font-medium text-foreground uppercase tracking-wider border-b border-surface-border pb-3">
              <ImageIcon className="w-3.5 h-3.5 text-accent" />
              <span>Image Upload & Display Resolution</span>
            </div>
            <p className="text-xs text-muted">
              Maximum longest side (in pixels) for the web/desktop display copy stored when uploading full-size photographs. Larger uploads are automatically downsized to fit within this limit while their original master resolution is preserved for display in Technical Details.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { value: 1200, label: "1200 px" },
                { value: 1600, label: "1600 px (Default)" },
                { value: 2048, label: "2048 px" },
                { value: 2400, label: "2400 px" },
              ].map((preset) => {
                const isSelected = (settings.maxUploadDimension ?? 1600) === preset.value;
                return (
                  <button
                    type="button"
                    key={preset.value}
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        maxUploadDimension: preset.value,
                      }))
                    }
                    className={`px-3 py-1.5 rounded border text-xs transition-all cursor-pointer ${
                      isSelected
                        ? "border-accent bg-accent/15 text-foreground font-medium ring-1 ring-accent"
                        : "border-surface-border bg-surface hover:bg-surface-hover hover:border-accent/40 text-muted hover:text-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center space-x-3 pt-1">
              <label
                htmlFor="settings-max-upload-dim"
                className="text-xs text-muted"
              >
                Custom Max Side (px):
              </label>
              <input
                id="settings-max-upload-dim"
                type="number"
                min={400}
                max={10000}
                step={100}
                value={settings.maxUploadDimension ?? 1600}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setSettings((prev) => ({
                    ...prev,
                    maxUploadDimension: isNaN(val) ? 1600 : val,
                  }));
                }}
                className="w-28 bg-surface border border-surface-border rounded px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-accent"
              />
              <span className="text-[11px] text-muted">
                Applies to new uploads, image replacements, and bulk imports (400–10000 px)
              </span>
            </div>
          </div>

          {/* Slideshow & Studio Identity */}
          <div className="space-y-4 bg-surface border border-surface-border p-6 rounded-sm">
            <div className="flex items-center space-x-2 text-xs font-medium text-foreground uppercase tracking-wider border-b border-surface-border pb-3">
              <Clock className="w-3.5 h-3.5 text-accent" />
              <span>Slideshow & Studio Identity</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  Slideshow Interval (seconds)
                </label>
                <div className="flex items-center space-x-3">
                  <input
                    type="range"
                    min="5"
                    max="30"
                    step="1"
                    value={settings.slideshowInterval || 10}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        slideshowInterval: parseInt(e.target.value, 10),
                      }))
                    }
                    className="flex-1 accent-accent"
                  />
                  <span className="text-xs font-mono text-accent w-10">
                    {settings.slideshowInterval || 10}s
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  Artist Name
                </label>
                <input
                  type="text"
                  value={settings.artistName}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      artistName: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-xs font-medium text-foreground">
                  Site Title
                </label>
                <input
                  type="text"
                  value={settings.siteTitle}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      siteTitle: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-xs font-medium text-foreground">
                  Site Tagline / Description
                </label>
                <input
                  type="text"
                  value={settings.siteTagline}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      siteTagline: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  About Page Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. About the Artist or About Me"
                  value={settings.aboutTitle || ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      aboutTitle: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  About Subheading / Specialty
                </label>
                <input
                  type="text"
                  placeholder="e.g. Landscape and Nature Photography"
                  value={settings.aboutSubheading || ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      aboutSubheading: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-xs font-medium text-foreground">
                  Contact / Inquiry Email
                </label>
                <input
                  type="email"
                  placeholder="e.g. contact@example.com"
                  value={settings.contactEmail || ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      contactEmail: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <fieldset className="space-y-2.5 sm:col-span-2">
                <legend className="text-xs font-medium text-foreground">
                  Links &amp; Websites
                </legend>
                <p className="text-[11px] text-muted">
                  Add social profiles, portfolios, print shops, or other websites to display on the About page.
                </p>

                {socialLinks.length > 0 && (
                  <div className="space-y-2">
                    <div
                      className="hidden sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2 px-0.5 text-[11px] font-medium text-muted"
                      aria-hidden="true"
                    >
                      <span>Name</span>
                      <span>URL</span>
                      <span className="w-8" />
                    </div>

                    {socialLinks.map((link, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2 items-center"
                      >
                        <div>
                          <label
                            htmlFor={`social-link-name-${idx}`}
                            className="block text-[11px] text-muted mb-1 sm:sr-only"
                          >
                            Site name (row {idx + 1})
                          </label>
                          <input
                            id={`social-link-name-${idx}`}
                            name={`socialLinkName-${idx}`}
                            type="text"
                            placeholder="e.g. Instagram, 500px, Flickr"
                            value={link.name}
                            onChange={(e) =>
                              handleUpdateSocialLink(idx, "name", e.target.value)
                            }
                            className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`social-link-url-${idx}`}
                            className="block text-[11px] text-muted mb-1 sm:sr-only"
                          >
                            Site URL (row {idx + 1})
                          </label>
                          <input
                            id={`social-link-url-${idx}`}
                            name={`socialLinkUrl-${idx}`}
                            type="url"
                            inputMode="url"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            required={Boolean(link.name.trim())}
                            placeholder="https://example.com/username"
                            value={link.url}
                            onChange={(e) =>
                              handleUpdateSocialLink(idx, "url", e.target.value)
                            }
                            className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveSocialLink(idx)}
                          aria-label={`Remove link row ${idx + 1}`}
                          title="Remove link"
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-surface-border text-muted hover:text-red-400 hover:border-red-400/50 transition-colors cursor-pointer justify-self-end sm:justify-self-auto focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={handleAddSocialLink}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-accent bg-accent/10 hover:bg-accent/20 border border-accent/30 rounded transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Site</span>
                  </button>
                </div>
              </fieldset>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-xs font-medium text-foreground">
                  Custom Copyright Notice
                </label>
                <input
                  type="text"
                  placeholder="e.g. © 2003–{year} Artist Name. All rights reserved."
                  value={settings.copyrightText || ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      copyrightText: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
                <p className="text-[11px] text-muted">
                  Supports the <code className="text-accent">&#123;year&#125;</code> placeholder for current dynamic year.
                </p>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-xs font-medium text-foreground">
                  Google Analytics 4 Measurement ID
                </label>
                <input
                  type="text"
                  placeholder="G-XXXXXXXXXX"
                  value={settings.googleAnalyticsId || ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      googleAnalyticsId: e.target.value.trim(),
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent font-mono"
                />
                <p className="text-[11px] text-muted">
                  Your Google Analytics 4 Measurement ID (format: <code>G-XXXXXXXXXX</code>). Leave blank to disable tracking.
                </p>
              </div>

              {/* Photographic Copyright Overlay (On Images) */}
              <div className="space-y-3 sm:col-span-2 pt-4 border-t border-surface-border">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5 pr-4">
                    <label className="block text-xs font-medium text-foreground">
                      Display Copyright Overlay on Images
                    </label>
                    <p className="text-[11px] text-muted">
                      When enabled, an understated semi-transparent watermark badge appears in the bottom corner of photographs. When disabled, photos are displayed completely clean in fine-art gallery style. (Right-click and drag protection remain active regardless).
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={!!settings.showWatermarkOverlay}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          showWatermarkOverlay: e.target.checked,
                        }))
                      }
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-surface-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent"></div>
                  </label>
                </div>

                {settings.showWatermarkOverlay && (
                  <div className="space-y-1.5 pt-2">
                    <label className="block text-xs font-medium text-foreground">
                      Watermark Badge Text
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. © Your Name"
                      value={settings.copyrightOverlay || ""}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          copyrightOverlay: e.target.value,
                        }))
                      }
                      className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                    />
                    <p className="text-[11px] text-muted">
                      Text displayed in the corner watermark badge.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-xs font-medium text-foreground">
                  Artist Biography / Narrative
                </label>
                <textarea
                  rows={6}
                  placeholder="Enter your artist story and background. Blank lines separate paragraphs."
                  value={settings.artistBio || ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      artistBio: e.target.value,
                    }))
                  }
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent leading-relaxed"
                />
                <p className="text-[11px] text-muted">
                  Supports basic markup: <code className="text-foreground/80">*italic*</code>,{" "}
                  <code className="text-foreground/80">**bold**</code>,{" "}
                  <code className="text-foreground/80">[link](https://...)</code>,{" "}
                  <code className="text-foreground/80">&gt; quote</code>,{" "}
                  <code className="text-foreground/80">## heading</code>,{" "}
                  <code className="text-foreground/80">- list</code>, or simple tags like{" "}
                  <code className="text-foreground/80">&lt;i&gt;</code> /{" "}
                  <code className="text-foreground/80">&lt;b&gt;</code>. Blank lines separate paragraphs; single line breaks are preserved.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  Camera Bodies & Lenses
                </label>
                <textarea
                  rows={5}
                  placeholder="One equipment item per line..."
                  value={gearText}
                  onChange={(e) => setGearText(e.target.value)}
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent font-mono text-[11px]"
                />
                <p className="text-[11px] text-muted">
                  One body, lens, or optic per line.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  Tripods & Support Gear
                </label>
                <textarea
                  rows={5}
                  placeholder="One support equipment item per line..."
                  value={supportGearText}
                  onChange={(e) => setSupportGearText(e.target.value)}
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent font-mono text-[11px]"
                />
                <p className="text-[11px] text-muted">
                  One tripod, head, or support accessory per line.
                </p>
              </div>
            </div>
          </div>

          {/* Success Banner */}
          {settingsSuccess && (
            <div className="p-3 bg-emerald-950/20 border border-emerald-700/50 rounded text-emerald-400 text-xs flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>
                Settings successfully saved! Theme and sort order applied.
              </span>
            </div>
          )}

          {/* Save Button */}
          <div>
            <button
              type="submit"
              disabled={isSavingSettings}
              className="px-8 py-3.5 bg-accent text-accent-contrast font-semibold text-xs uppercase tracking-wider rounded hover:bg-accent-light transition-all shadow-lg flex items-center space-x-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSavingSettings ? "Saving Settings..." : "Save Settings"}
              </span>
            </button>
          </div>
        </form>

        {/* Security & Admin Passphrase Form */}
        <div className="space-y-4 bg-surface border border-surface-border p-6 rounded-sm mt-8">
          <div className="flex items-center space-x-2 text-xs font-medium text-foreground uppercase tracking-wider border-b border-surface-border pb-3">
            <Lock className="w-3.5 h-3.5 text-accent" />
            <span>Security & Admin Passphrase</span>
          </div>

          <p className="text-xs text-muted">
            Update your administrative passphrase used to sign in to this management dashboard.
          </p>

          <form onSubmit={handleChangePassword} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  Current Password
                </label>
                <input
                  type="password"
                  placeholder="Current passphrase"
                  value={currentPasswordChange}
                  onChange={(e) => setCurrentPasswordChange(e.target.value)}
                  required
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  New Password (min 6 chars)
                </label>
                <input
                  type="password"
                  placeholder="New passphrase"
                  value={newPasswordChange}
                  onChange={(e) => setNewPasswordChange(e.target.value)}
                  required
                  minLength={6}
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  placeholder="Repeat new passphrase"
                  value={confirmPasswordChange}
                  onChange={(e) => setConfirmPasswordChange(e.target.value)}
                  required
                  minLength={6}
                  className="w-full bg-surface border border-surface-border rounded px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {passwordChangeError && (
              <p className="text-xs text-red-400 font-medium">{passwordChangeError}</p>
            )}

            {passwordChangeSuccess && (
              <div className="p-3 bg-emerald-950/20 border border-emerald-700/50 rounded text-emerald-400 text-xs flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>{passwordChangeSuccess}</span>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="px-6 py-2.5 bg-surface hover:bg-surface-hover border border-surface-border hover:border-accent text-foreground font-medium text-xs uppercase tracking-wider rounded transition-colors flex items-center space-x-2 disabled:opacity-50 cursor-pointer shadow-sm"
              >
                <Lock className="w-3.5 h-3.5 text-accent" />
                <span>
                  {isUpdatingPassword ? "Updating..." : "Change Password"}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
      )}
    </div>
  );
}
