/**
 * Query embeddings for semantic search.
 *
 * The vectors stored in `content_chunks` were produced by the AI module's
 * indexer, so a query vector must come from the *same* model and dimension —
 * mismatched settings return plausible-looking but meaningless neighbours.
 * Defaults therefore mirror `packages/ai/src/lib/embeddings.ts`.
 */

import { GoogleGenAI } from '@google/genai'
import type { Config } from './config.ts'

type EmbeddingConfig = NonNullable<Config['embeddings']>

let client: GoogleGenAI | null = null

function getClient(cfg: EmbeddingConfig): GoogleGenAI {
  if (client) return client
  client = new GoogleGenAI({
    apiKey: cfg.apiKey,
    // Egress relay override, for hosts unreachable from some regions.
    ...(cfg.baseUrl
      ? {
          httpOptions: {
            baseUrl: cfg.baseUrl,
            ...(cfg.relayKey ? { headers: { 'x-relay-key': cfg.relayKey } } : {}),
          },
        }
      : {}),
  })
  return client
}

export async function embedQuery(text: string, cfg: EmbeddingConfig): Promise<number[]> {
  const result = await getClient(cfg).models.embedContent({
    model: cfg.model,
    contents: text,
    config: { outputDimensionality: cfg.dimension },
  })
  const values =
    result.embeddings?.[0]?.values ?? (result as any).embedding?.values ?? []
  if (!values.length) {
    throw new Error('Embedding provider returned an empty vector')
  }
  return values
}
