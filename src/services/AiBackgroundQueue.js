import { toast } from "../utils/toast";
import { generateAiImage, getMyGeneratedImages, markImageAsViewed } from "./AiGenerationService";
import { composeImageWithBranding, extractMediaUrl } from "../components/autods/pages/aiStudioUtils";

class AiBackgroundQueueManager {
  constructor() {
    this.activeTask = null;
    this.listeners = new Set();
    this.unviewedCount = 0;
    this.init();
  }

  async init() {
    try {
      const res = await getMyGeneratedImages({ limit: 1 });
      if (res.data?.unviewed_count !== undefined) {
        this.unviewedCount = res.data.unviewed_count;
        this.notifyListeners();
      }
    } catch {
      // Ignored if not yet authenticated
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  notifyListeners() {
    const state = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(state);
      } catch (err) {
        console.error("AiBackgroundQueue listener error:", err);
      }
    });
  }

  getState() {
    return {
      isGenerating: Boolean(this.activeTask),
      activeTask: this.activeTask,
      unviewedCount: this.unviewedCount,
    };
  }

  setUnviewedCount(count) {
    this.unviewedCount = Math.max(0, count);
    this.notifyListeners();
  }

  decrementUnviewedCount() {
    this.unviewedCount = Math.max(0, this.unviewedCount - 1);
    this.notifyListeners();
  }

  /**
   * Start image generation in the background.
   */
  async startGeneration({
    template = {},
    prompts = [],
    inputImages = [],
    referenceImageIds = {},
    ratio = "1:1",
    outputWidth = 1024,
    outputHeight = 1024,
    outputFormat = "png",
    watermark = null,
    logo = null,
    navigateToMyImages = null,
  }) {
    if (this.activeTask) {
      toast.warn("Another AI generation is already running in the background. Please wait for it to finish.");
      return false;
    }

    if (!Array.isArray(prompts) || prompts.length === 0) {
      toast.warn("No prompts provided for generation.");
      return false;
    }

    const trimmedPrompts = prompts.map((p) => (typeof p === "string" ? p.trim() : ""));
    if (trimmedPrompts.some((p) => !p)) {
      toast.warn("Please ensure all prompts are filled out before generating.");
      return false;
    }
    if (!inputImages.length) {
      toast.warn("Upload at least one input image first.");
      return false;
    }

    const isTemplate = Boolean(template.id || template.title || template.name);
    const bundleId = isTemplate
      ? `bundle_${template.id || "tpl"}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      : null;
    const bundleName = template.title || template.name || "Template Bundle";
    const taskId = `ai-task-${Date.now()}`;
    this.activeTask = {
      id: taskId,
      templateTitle: template.title || template.name || "Custom Template",
      total: trimmedPrompts.length,
      current: 0,
      completedImages: new Array(trimmedPrompts.length).fill(null),
      failedCount: 0,
    };
    this.notifyListeners();

    toast.info(
      `🚀 Started generating ${trimmedPrompts.length} image${trimmedPrompts.length > 1 ? "s" : ""} in the background. You can continue browsing AutoDS freely!`,
      { autoClose: 5000 }
    );

    // Run async in background without blocking caller
    (async () => {
      const generatedImages = [];
      let failed = 0;

      for (let i = 0; i < trimmedPrompts.length; i++) {
        if (!this.activeTask) break; // cancelled
        this.activeTask.current = i + 1;
        this.notifyListeners();

        const promptText = trimmedPrompts[i];
        const chosenImage = referenceImageIds[i]
          ? inputImages.find((img) => img.id === referenceImageIds[i])
          : null;
        const templateSlot = template.prompts?.[i]?.reference_index;
        const primaryImage = chosenImage ?? (templateSlot != null ? inputImages[templateSlot] : null) ?? inputImages[0];
        const orderedRefs = primaryImage
          ? [primaryImage, ...inputImages.filter((img) => img !== primaryImage)]
          : [...inputImages];

        const formData = new FormData();
        formData.append("prompt", promptText);
        formData.append("ratio", ratio);
        formData.append("width", outputWidth);
        formData.append("height", outputHeight);
        formData.append("format", (outputFormat || "png").toLowerCase());
        if (template.id && !template.is_sample) {
          formData.append("template_id", template.id);
        }
        if (bundleId) {
          formData.append("bundle_id", bundleId);
          formData.append("bundle_name", bundleName);
        }

        // Send all attached reference images (both uploaded files and template-attached URLs) with every prompt
        orderedRefs.forEach((img) => {
          if (img?.file instanceof File || img?.file instanceof Blob) {
            formData.append("images[]", img.file);
          } else if (img?.url || img?.preview) {
            formData.append("image_urls[]", img.url || img.preview);
          }
        });

        // If template prompt references previous generated outputs (chained generation), include them
        const chainedSources = template.prompts?.[i]?.reference_sources || [];
        const chainedOutputUrls = [];
        chainedSources.forEach((src) => {
          if (typeof src === "string" && src.startsWith("output-")) {
            const k = parseInt(src.replace("output-", ""), 10);
            const prevImgUrl = generatedImages[k]?.image_url || this.activeTask?.completedImages?.[k]?.image_url;
            if (prevImgUrl && !chainedOutputUrls.includes(prevImgUrl)) {
              chainedOutputUrls.push(prevImgUrl);
            }
          }
        });
        chainedOutputUrls.forEach((url) => {
          formData.append("image_urls[]", url);
        });

        const firstRef = orderedRefs[0] ?? null;
        if (firstRef?.file instanceof File || firstRef?.file instanceof Blob) {
          formData.append("image", firstRef.file);
        } else if (firstRef?.url || firstRef?.preview) {
          formData.append("image_url", firstRef.url || firstRef.preview);
        }

        // Forward logo and branding to backend for reliable server-side GD rendering
        if (logo?.file instanceof File || logo?.file instanceof Blob) {
          formData.append("logo", logo.file);
        } else if (logo?.preview || logo?.url) {
          formData.append("logo_url", logo.url || logo.preview);
        }
        if (logo?.position) {
          formData.append("logo_position", logo.position);
        }
        if (logo?.sizePercent) {
          formData.append("logo_size_percent", logo.sizePercent);
        }
        if (watermark?.enabled && watermark?.text) {
          formData.append("watermark_text", watermark.text);
          if (watermark?.position) formData.append("watermark_position", watermark.position);
          if (watermark?.size) formData.append("watermark_size", watermark.size);
        }

        try {
          const res = await generateAiImage(formData);
          if (res.data?.credits_remaining !== undefined) {
            window.dispatchEvent(
              new CustomEvent("ai_credits_updated", {
                detail: { ai_credits: res.data.credits_remaining },
              })
            );
          }
          const rawUrl = extractMediaUrl(res.data);
          let finalUrl = rawUrl;
          const isServerBranded = Boolean(res.data?.branded || (rawUrl && rawUrl.includes("ai-branded")));

          // Optional client-side watermark / logo overlay if not already branded by backend
          if (!isServerBranded && rawUrl && (watermark || logo)) {
            try {
              finalUrl = await composeImageWithBranding({
                baseUrl: rawUrl,
                watermark: watermark?.enabled && watermark?.text
                  ? { text: watermark.text, sizePercent: watermark.size, position: watermark.position }
                  : null,
                logo: logo?.preview
                  ? { src: logo.preview, sizePercent: logo.sizePercent, position: logo.position }
                  : null,
              });
            } catch {
              finalUrl = rawUrl;
            }
          }

          const imageRecord = res.data?.image ?? {
            id: Date.now() + i,
            image_url: finalUrl,
            prompt: promptText,
            template_id: template.id || null,
            template_name: template.title || null,
            bundle_id: bundleId,
            bundle_name: bundleName,
            created_at: new Date().toISOString(),
            is_viewed: false,
          };
          if (!imageRecord.bundle_id && bundleId) {
            imageRecord.bundle_id = bundleId;
            imageRecord.bundle_name = bundleName;
          }

          if (finalUrl) {
            imageRecord.image_url = finalUrl;
          }

          generatedImages.push(imageRecord);
          this.unviewedCount += 1;
          const nextCompleted = [...(this.activeTask.completedImages || [])];
          nextCompleted[i] = imageRecord;
          this.activeTask.completedImages = nextCompleted;
          this.notifyListeners();
        } catch (err) {
          failed++;
          this.activeTask.failedCount = failed;
          const nextCompleted = [...(this.activeTask.completedImages || [])];
          nextCompleted[i] = { error: true, prompt: promptText, image_url: null };
          this.activeTask.completedImages = nextCompleted;
          this.notifyListeners();
          console.error("Background AI image generation prompt error:", err);
        }
      }

      const totalSuccess = generatedImages.length;
      this.activeTask = null;
      this.notifyListeners();

      if (totalSuccess > 0) {
        toast.success(
          `✨ Your ${totalSuccess} AI image${totalSuccess > 1 ? "s are" : " is"} ready! View ${totalSuccess > 1 ? "them" : "it"} in My Images.`,
          {
            autoClose: 8000,
            onClick: () => {
              if (typeof navigateToMyImages === "function") {
                navigateToMyImages();
              } else if (window.location.hash || window.location.pathname) {
                window.location.href = "#/ai-video-generation?tab=my-images";
              }
            },
          }
        );

        // Dispatch a global DOM event so any open gallery can refresh
        window.dispatchEvent(
          new CustomEvent("autods:ai-images-updated", {
            detail: { count: totalSuccess, images: generatedImages, bundleId, bundleName },
          })
        );
      } else if (failed > 0) {
        toast.error(`AI image generation failed for ${failed} prompt(s). Please check your AI credits.`);
      }
    })();

    return true;
  }
}

export const aiBackgroundQueue = new AiBackgroundQueueManager();
export default aiBackgroundQueue;
