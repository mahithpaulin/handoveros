import "server-only";

// Importing this module registers every task handler for the worker process.
import "@/lib/transfer-engine/handlers/domain";
import "@/lib/transfer-engine/handlers/github";
import "@/lib/transfer-engine/handlers/supabase";
import "@/lib/transfer-engine/handlers/system";
import "@/lib/transfer-engine/handlers/vercel";
