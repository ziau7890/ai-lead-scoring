import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getServerEnv } from "@/lib/env";

let client: Anthropic | undefined;

/** Lazily-created, server-only Anthropic client (one per server process). */
export function getAnthropicClient(): Anthropic {
  if (!client) {
    const { ANTHROPIC_API_KEY } = getServerEnv();
    client = new Anthropic({ apiKey: ANTHROPIC_API_KEY, maxRetries: 2, timeout: 60_000 });
  }
  return client;
}
