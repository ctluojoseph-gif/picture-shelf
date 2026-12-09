"use client";

import { createContext, useContext, useEffect, useState } from "react";

const KidContext = createContext<{ kid: boolean; setKid: (value: boolean) => void }>({
  kid: false,
  setKid: () => undefined,
});

export function useKid() {
  return useContext(KidContext);
}

export function KidState({ children }: { children: React.ReactNode }) {
  const [kid, setKidState] = useState(false);
  useEffect(() => {
    const on = localStorage.getItem("shelf-kid") === "1";
    setKidState(on);
    document.documentElement.classList.toggle("kid", on);
  }, []);
  const setKid = (value: boolean) => {
    setKidState(value);
    localStorage.setItem("shelf-kid", value ? "1" : "0");
    document.documentElement.classList.toggle("kid", value);
  };
  return <KidContext.Provider value={{ kid, setKid }}>{children}</KidContext.Provider>;
}
