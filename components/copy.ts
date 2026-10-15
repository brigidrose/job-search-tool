import { toast } from "sonner";

/**
 * Copies text, falling back to the older selection-based copy when the
 * Clipboard API is blocked. Says so if both fail, so the user can copy by hand.
 */
export async function copyText(text: string, success = "Copied to clipboard") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (ok) toast.success(success);
    else toast.error("Couldn't copy automatically. Select the text and copy it by hand.");
    return ok;
  }
}
