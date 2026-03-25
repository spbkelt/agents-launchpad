"use client";

import { useEffect } from "react";
import { isAuthenticated } from "@/lib/api";

export default function HomePage() {
  useEffect(() => {
    if (isAuthenticated()) {
      window.location.href = "/dashboard";
    } else {
      window.location.href = "/login";
    }
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-claw-500 border-t-transparent" />
    </div>
  );
}
