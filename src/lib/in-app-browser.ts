export type InAppKind = "line" | "facebook" | "instagram" | "wechat" | "google" | "webview";

/** Embedded browsers where Google blocks the OAuth popup. */
export function detectInAppBrowser(ua: string): InAppKind | null {
  const value = ua || "";
  if (/Line\//i.test(value)) return "line";
  if (/FBAN|FBAV|FB_IAB|MessengerForiOS|FB_Messenger/i.test(value)) return "facebook";
  if (/Instagram/i.test(value)) return "instagram";
  if (/MicroMessenger/i.test(value)) return "wechat";
  if (/GSA\/|Gmail\/|GoogleApp/i.test(value)) return "google";
  if (/; wv\)/.test(value)) return "webview";
  const ios = /iPhone|iPad|iPod/.test(value);
  const safari = /Safari\//.test(value);
  const branded = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(value);
  if (ios && !safari && !branded) return "webview";
  return null;
}

export const INAPP_BOOT = `(function(){try{var ua=navigator.userAgent||"";var kind=/Line\\//i.test(ua)?"line":/FBAN|FBAV|FB_IAB|MessengerForiOS|FB_Messenger/i.test(ua)?"facebook":/Instagram/i.test(ua)?"instagram":/MicroMessenger/i.test(ua)?"wechat":/GSA\\/|Gmail\\/|GoogleApp/i.test(ua)?"google":/; wv\\)/.test(ua)?"webview":(/iPhone|iPad|iPod/.test(ua)&&!/Safari\\//.test(ua)&&!/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua))?"webview":"";if(kind)document.documentElement.dataset.inapp=kind;}catch(e){}})();`;

export const HISTORY_BOOT = `(function(){window.addEventListener("popstate",function(event){if(event.state&&event.state.shelf){event.stopImmediatePropagation();window.dispatchEvent(new Event("shelf-pop"));}},true);})();`;
