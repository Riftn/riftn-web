// Native Auth SMS has no interactive challenge. Keep this unused route
// closed even if the native phone provider is inadvertently enabled.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { handleCorsPreflight, jsonResponse } from "../_shared/auth.ts";

serve((req) => handleCorsPreflight(req) ??
  jsonResponse({ error: "Use the protected phone sign-in flow." }, 403));
