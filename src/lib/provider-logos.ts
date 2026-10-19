/**
 * Bundled brand marks for providers and their models — LobeHub's dedicated
 * LLM-provider icon set, shipped as static SVGs (no third-party CDN, since
 * several brand marks like OpenAI/Together/AWS are missing from generic icon
 * CDNs). Shared by the model picker and the provider popup.
 */
import openaiLogo from "@lobehub/icons-static-svg/icons/openai.svg";
import anthropicLogo from "@lobehub/icons-static-svg/icons/anthropic.svg";
import geminiLogo from "@lobehub/icons-static-svg/icons/gemini-color.svg";
import mistralLogo from "@lobehub/icons-static-svg/icons/mistral-color.svg";
import openrouterLogo from "@lobehub/icons-static-svg/icons/openrouter-color.svg";
import deepseekLogo from "@lobehub/icons-static-svg/icons/deepseek-color.svg";
import togetherLogo from "@lobehub/icons-static-svg/icons/together-color.svg";
import groqLogo from "@lobehub/icons-static-svg/icons/groq.svg";
import bedrockLogo from "@lobehub/icons-static-svg/icons/bedrock-color.svg";

export const PROVIDER_LOGOS: Record<string, string> = {
  openai: openaiLogo,
  anthropic: anthropicLogo,
  google: geminiLogo,
  mistral: mistralLogo,
  groq: groqLogo,
  openrouter: openrouterLogo,
  deepseek: deepseekLogo,
  together: togetherLogo,
  bedrock: bedrockLogo,
};

/** The bundled brand mark for a provider id, if we ship one. */
export function providerLogo(provider: string): string | undefined {
  return PROVIDER_LOGOS[provider];
}
