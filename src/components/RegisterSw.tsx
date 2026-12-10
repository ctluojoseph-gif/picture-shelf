"use client";

import { useEffect } from "react";
import { asset } from "@/lib/config";
import { getAccessToken, publishAccessToken } from "@/lib/google-auth";

export function RegisterSw() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker
      .register(asset("/sw.js"), { updateViaCache: "none" })
      .then(() => publishAccessToken(getAccessToken()))
      .catch(() => undefined);
    const onChange = () => publishAccessToken(getAccessToken());
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onChange);
  }, []);
  return null;
}
