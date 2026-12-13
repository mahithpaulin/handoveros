import "server-only";

// Importing this module registers every task handler for the worker process.
import "@/lib/transfer-engine/handlers/system";
import "@/lib/transfer-engine/handlers/vercel";
