/** Order the configured house providers for a game run. BYOK is handled separately. */
export function gameProviderChain(
  primary: string,
  candidates: string[],
  nvidiaModelId?: string,
): { modelId: string; chain: string[] } {
  const available = candidates.length ? candidates : [primary];
  const chain = nvidiaModelId
    ? [nvidiaModelId, ...available.filter((id) => id !== nvidiaModelId)]
    : [...available];
  return { modelId: chain[0], chain };
}
